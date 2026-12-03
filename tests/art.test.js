import test from 'node:test'
import assert from 'node:assert/strict'
import { HERO_IDS, HERO_THEME } from '../src/data/heroes.js'
import { JOINTS } from '../src/game/clips.js'
import { RIG_LAYOUT, STAGE_LAYERS, partUrl, stageUrl } from '../src/game/rigLayout.js'
import { partSvg, portraitSvg, stageSvg } from '../scripts/generate-arena-art.mjs'

test('every hero part is an svg in the hero primary colour at 2x size', () => {
  for (const id of HERO_IDS) {
    for (const j of JOINTS) {
      const svg = partSvg(id, j)
      assert.ok(svg.startsWith('<svg'), `${id}/${j}`)
      assert.ok(svg.toLowerCase().includes(HERO_THEME[id].primary.toLowerCase()), `${id}/${j} primary`)
      assert.ok(svg.includes(`width="${2 * RIG_LAYOUT[j].size[0]}"`), `${id}/${j} width`)
    }
    assert.ok(portraitSvg(id).startsWith('<svg'))
  }
})

test('rig parents form a shallow tree', () => {
  for (const j of JOINTS) {
    let cur = j
    let steps = 0
    while (cur !== null) {
      assert.ok(cur in RIG_LAYOUT, `unknown joint ${cur}`)
      cur = RIG_LAYOUT[cur].parent
      assert.ok(++steps <= 3, `cycle or deep chain at ${j}`)
    }
  }
})

test('heroes differ on head and weapon', () => {
  for (const j of ['head', 'weapon']) assert.notEqual(partSvg('hero-1', j), partSvg('hero-2', j))
})

test('stage layers and urls', () => {
  for (const l of STAGE_LAYERS) {
    assert.ok(stageSvg(l).startsWith('<svg'))
    assert.equal(stageUrl(l), `/stage/${l}.svg`)
  }
  assert.equal(partUrl('hero-1', 'head'), '/parts/hero-1/head.svg')
})

test('rig covers exactly the joints and art is deterministic', () => {
  assert.deepEqual(Object.keys(RIG_LAYOUT).sort(), [...JOINTS].sort())
  assert.equal(partSvg('hero-1', 'torso'), partSvg('hero-1', 'torso'))
  assert.equal(stageSvg('sky'), stageSvg('sky'))
})
