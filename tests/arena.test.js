import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { JOINTS } from '../src/game/clips.js'
import { ArenaGame } from '../src/game/ArenaGame.js'
import { Fx } from '../src/game/Fx.js'

const stubText = () => new THREE.Texture()
const mkTextures = () => Object.fromEntries(JOINTS.map((j) => [j, new THREE.Texture()]))

function mkGame(opts) {
  const game = new ArenaGame(opts)
  game.buildScene({ playerTextures: mkTextures(), cpuTextures: mkTextures() })
  game.fx.textFactory = stubText
  return game
}

async function run(game, ms) {
  for (let t = 0; t < ms; t += 16) {
    game.step(16)
    await new Promise(setImmediate)
  }
}

const PENDING = Symbol('pending')
const settled = async (p) => (await Promise.race([p, PENDING])) !== PENDING
const xs = (g) => [g.player.root.position.x, g.cpu.root.position.x]

test('heavy player attack takes ~1200ms and ends with both fighters home', async () => {
  const game = mkGame()
  const p = game.playerAttack({ damage: 12 })
  await run(game, 1200 - 16)
  assert.equal(await settled(p), false)
  await run(game, 64)
  assert.equal(await settled(p), true)
  assert.deepEqual(xs(game), [300, 980])
})

test('attack while another runs returns at once; both end home', async () => {
  const game = mkGame()
  const p1 = game.playerAttack({ damage: 5 })
  await run(game, 100)
  const p2 = game.cpuAttack({ damage: 12 })
  assert.equal(await settled(p2), true)
  await run(game, 1300)
  assert.equal(await settled(p1), true)
  assert.deepEqual(xs(game), [300, 980])
})

test('reset mid-dash resolves the attack, clears tweens, homes fighters', async () => {
  const game = mkGame()
  const p = game.playerAttack({ damage: 12 })
  await run(game, 160)
  assert.notEqual(game.player.root.position.x, 300)
  game.reset()
  await new Promise(setImmediate)
  assert.equal(await settled(p), true)
  assert.equal(game.tweens.length, 0)
  assert.deepEqual(xs(game), [300, 980])
  assert.equal(game.busy, false)
})

test('paused game freezes the attack; unpausing finishes it', async () => {
  const game = mkGame()
  const p = game.playerAttack({ damage: 12 })
  await run(game, 200)
  game.setPaused(true)
  const before = xs(game)
  await run(game, 5000)
  assert.equal(await settled(p), false)
  assert.deepEqual(xs(game), before)
  game.setPaused(false)
  await run(game, 1200)
  assert.equal(await settled(p), true)
  assert.deepEqual(xs(game), [300, 980])
})

test('particle count never exceeds maxParticles', () => {
  const fx = new Fx({ maxParticles: 400, textFactory: stubText })
  for (let i = 0; i < 50; i++) {
    fx.burst(100, 100, { color: 0xffffff, count: 60, speed: 300, size: 4 })
    assert.ok(fx.count <= 400, `count ${fx.count}`)
    fx.update(16)
  }
  assert.equal(fx.count, 400)
})

test('slash and damage text resolve and remove their meshes', async () => {
  const fx = new Fx({ maxParticles: 50, textFactory: stubText })
  const base = fx.root.children.length
  const s = fx.slash(0, 0, 0xff00ff, true, 1)
  const t = fx.damageText(0, 0, '-12', 0xffffff)
  assert.equal(fx.root.children.length, base + 2)
  for (let i = 0; i < 70; i++) fx.update(16)
  await Promise.all([s, t])
  assert.equal(fx.root.children.length, base)
})

test('reduced motion skips shake and shortens the attack', async () => {
  const game = mkGame({ reducedMotion: true })
  const p = game.playerAttack({ damage: 12 })
  await run(game, 520)
  assert.equal(await settled(p), true)
  assert.deepEqual(game.camera.position.toArray(), game.cameraBase.toArray())
})
