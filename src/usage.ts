// VTI's /usage answer as magpie's usage card.
import type { UsageResult, UsageWindow } from "./magpie"
import type { VtiUsage } from "./vti"

const DAY_SECONDS = 86_400
// One allowance shared by every model: the card cycles and the key limit.
const POOL = "VTC"

export function usageCard({ unit, key, models, plans }: VtiUsage): UsageResult {
  const cycles = plans.flatMap((p) =>
    (
      [
        ["Weekly", p.week],
        ["Monthly", p.month],
      ] as const
    ).flatMap(([cycle, c]) =>
      c === undefined ? [] : [{ name: plans.length > 1 ? `${p.name} ${cycle}` : cycle, ...c }],
    ),
  )
  const windows: UsageWindow[] = cycles.map((c) => ({
    name: c.name,
    // spent, reserved holds included: what the card granted less what is still available
    amount: c.granted - c.available,
    limit: c.granted,
    unit,
    resetsAt: c.next_restore_at,
    span: c.window_days * DAY_SECONDS,
    pool: POOL,
  }))
  const bounds = cycles.map((c) => c.available)
  if (key.limit_vtc !== null && key.remaining_vtc !== null) {
    windows.push({
      name: "Key limit",
      amount: key.limit_vtc - key.remaining_vtc,
      limit: key.limit_vtc,
      unit,
      pool: POOL,
    })
    bounds.push(key.remaining_vtc)
  }
  // Each model's own figure is what routing weighs it by: it already holds
  // the cards, reservations and key limit that bound the model. A model with
  // no less than the tightest of those joins the pool, which the card shows
  // in place of its row (magpie folds only a pool's windows with a model or
  // family); one held below it (not on the card, or limited on its own)
  // keeps its row.
  const shared = Math.min(...bounds)
  for (const m of models) {
    windows.push({
      name: m.id,
      models: [m.id],
      balance: m.available_vtc,
      unit,
      ...(m.available_vtc >= shared ? { pool: POOL, family: m.id } : {}),
    })
  }
  return { ...(plans.length > 0 ? { plan: plans.map((p) => p.name).join(" + ") } : {}), windows }
}
