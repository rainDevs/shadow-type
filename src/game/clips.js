export const JOINTS = ['legB', 'armB', 'cape', 'torso', 'legF', 'head', 'armF', 'weapon']

const k = (t, pose) => ({ t, pose })
const swing = (back, fwd, extra = {}) => [
  k(0, {}),
  k(0.3, { armF: back, weapon: back, torso: -0.15, ...extra.wind }),
  k(0.5, { armF: fwd, weapon: fwd, torso: 0.2, ...extra.hit }),
  k(1, {}),
]

export const CLIPS = {
  idle: { duration: 500, loop: true, keys: [k(0, { bodyY: 0 }), k(0.5, { bodyY: 3, cape: 0.08, head: 0.04 }), k(1, { bodyY: 0 })] },
  run: { duration: 430, loop: true, keys: [
    k(0, { legF: 0.6, legB: -0.6, armF: -0.5, armB: 0.5, torso: 0.15, cape: 0.3 }),
    k(0.5, { legF: -0.6, legB: 0.6, armF: 0.5, armB: -0.5, torso: 0.15, cape: 0.3, bodyY: 4 }),
    k(1, { legF: 0.6, legB: -0.6, armF: -0.5, armB: 0.5, torso: 0.15, cape: 0.3 })] },
  attack1: { duration: 333, loop: false, keys: swing(-2.2, 1.4, { wind: { bodyX: -6 }, hit: { bodyX: 18 } }) },
  attack2: { duration: 333, loop: false, keys: swing(-1.4, 1.0) },
  jumpAttack: { duration: 500, loop: false, keys: [
    k(0, {}),
    k(0.3, { armF: -2.2, weapon: -2.2, legF: -0.5, legB: 0.5, bodyY: 40 }),
    k(0.6, { armF: 1.4, weapon: 1.4, torso: 0.3, bodyY: 20 }),
    k(1, {})] },
  hurt: { duration: 285, loop: false, keys: [k(0, {}), k(0.3, { torso: -0.35, head: -0.2, cape: 0.3, bodyX: -8 }), k(1, {})] },
  death: { duration: 800, loop: false, keys: [k(0, {}), k(0.4, { torso: -0.8, head: -0.4, bodyY: -20 }), k(1, { torso: -1.5, head: -0.5, armF: 0.8, bodyY: -60 })] },
  win: { duration: 500, loop: true, keys: [
    k(0, { armF: -2.6, weapon: -2.6, bodyY: 0 }),
    k(0.5, { armF: -2.8, weapon: -2.8, bodyY: 6, cape: 0.1 }),
    k(1, { armF: -2.6, weapon: -2.6, bodyY: 0 })] },
}

const smooth = (x) => x * x * (3 - 2 * x)
const ZERO = Object.fromEntries([...JOINTS, 'bodyX', 'bodyY'].map((j) => [j, 0]))

export function sampleClip(clip, ms) {
  const { duration, loop, keys } = clip
  const p = (loop ? ms % duration : Math.min(ms, duration)) / duration
  let i = 0
  while (i < keys.length - 2 && p > keys[i + 1].t) i++
  const a = keys[i], b = keys[i + 1]
  const u = smooth(Math.min(1, Math.max(0, (p - a.t) / (b.t - a.t))))
  const out = { ...ZERO }
  for (const j in ZERO) {
    const x = a.pose[j] ?? 0
    out[j] = x + ((b.pose[j] ?? 0) - x) * u
  }
  return out
}
