import test from 'node:test'; import assert from 'node:assert/strict';
import { CLIPS, JOINTS, sampleClip } from '../src/game/clips.js';
test('every clip has keys at t=0 and t=1 and valid joints', () => {
  for (const [name, c] of Object.entries(CLIPS)) {
    assert.equal(c.keys[0].t, 0, name); assert.equal(c.keys.at(-1).t, 1, name);
    for (const k of c.keys) for (const j of Object.keys(k.pose))
      assert.ok(JOINTS.includes(j) || j === 'bodyX' || j === 'bodyY', `${name}.${j}`);
  }
});
test('durations match old sprite clips', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(CLIPS).map(([n, c]) => [n, [c.duration, c.loop]])), {
    idle: [500, true], run: [430, true], attack1: [333, false], attack2: [333, false],
    jumpAttack: [500, false], hurt: [285, false], death: [800, false], win: [500, true] });
});
test('sampler: start equals first key, loop wraps, non-loop clamps', () => {
  const c = { duration: 100, loop: true, keys: [{ t: 0, pose: { head: 0 } }, { t: 1, pose: { head: 1 } }] };
  assert.equal(sampleClip(c, 0).head, 0);
  assert.equal(sampleClip(c, 50).head, 0.5);            // smoothstep(0.5) = 0.5
  assert.equal(sampleClip(c, 150).head, 0.5);           // wraps
  assert.equal(sampleClip({ ...c, loop: false }, 999).head, 1);
  assert.equal(sampleClip(c, 0).torso, 0);              // missing joint -> 0
});
