// Attack phases in ms. Heavy hits (damage >= 10) get a longer hit-stop.
export function attackTimeline(damage, reducedMotion) {
  const heavy = damage >= 10
  const base = { dash: 380, hitStop: heavy ? 220 : 160, knockback: 260, recover: 340 }
  const step = reducedMotion ? 0.4 : 1
  const t = Object.fromEntries(Object.entries(base).map(([n, v]) => [n, Math.round(v * step)]))
  return { ...t, total: t.dash + t.hitStop + t.knockback + t.recover, heavy }
}
