import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { JOINTS } from '../src/game/clips.js'
import { RigFighter } from '../src/game/RigFighter.js'

const mkTextures = () => Object.fromEntries(JOINTS.map((j) => [j, new THREE.Texture()]))
const mk = (side = 'player', textures = mkTextures()) => new RigFighter({ side, heroId: 'x', textures })

test('attack picks clip by damage', () => {
  const f = mk()
  f.playAttack(12)
  assert.equal(f.clip, 'attack1')
  f.playAttack(5)
  assert.equal(f.clip, 'attack2')
})

test('one-shots return to idle, death holds', () => {
  const f = mk()
  f.playHit()
  f.update(400, false)
  assert.equal(f.clip, 'idle')
  f.playDefeat()
  f.update(5000, false)
  assert.equal(f.clip, 'death')
})

test('victory pose chains jumpAttack into win', () => {
  const f = mk()
  f.playVictoryPose()
  f.update(600, false)
  assert.equal(f.clip, 'win')
})

test('paused update leaves pose unchanged', () => {
  const f = mk()
  f.playAttack(12)
  f.update(150, false)
  const before = JOINTS.map((j) => f.rig.joints[j].rotation.z)
  f.update(100, true)
  assert.deepEqual(JOINTS.map((j) => f.rig.joints[j].rotation.z), before)
})

test('flash does not leak between fighters sharing textures', () => {
  const t = mkTextures()
  const a = mk('player', t)
  const b = mk('cpu', t)
  a.showFlash(1)
  assert.ok(a.rig.meshes.torso.material.color.r > 1)
  assert.equal(b.rig.meshes.torso.material.color.r, 1)
})

test('cpu faces left; hit point height', () => {
  assert.equal(mk('cpu').root.scale.x, -1)
  const { y } = mk().hitPoint()
  assert.ok(y >= 167 && y <= 197)
})
