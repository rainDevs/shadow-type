// Attack phases in ms. Heavy hits (damage >= 10) get a longer hit-stop.
export function attackTimeline(damage, reducedMotion) {
  const heavy = damage >= 10
  const t = reducedMotion
    ? { dash: 120, hitStop: 120, knockback: 120, recover: 120 }
    : { dash: 380, hitStop: heavy ? 220 : 160, knockback: 260, recover: 340 }
  return { ...t, total: t.dash + t.hitStop + t.knockback + t.recover, heavy }
}
