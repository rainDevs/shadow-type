import test from 'node:test'; import assert from 'node:assert/strict';
import { attackTimeline } from '../src/game/timeline.js';
test('light, heavy, reduced motion', () => {
  assert.deepEqual(attackTimeline(9, false), { dash: 380, hitStop: 160, knockback: 260, recover: 340, total: 1140, heavy: false });
  assert.deepEqual(attackTimeline(10, false), { dash: 380, hitStop: 220, knockback: 260, recover: 340, total: 1200, heavy: true });
  assert.deepEqual(attackTimeline(10, true), { dash: 152, hitStop: 88, knockback: 104, recover: 136, total: 480, heavy: true });
});
