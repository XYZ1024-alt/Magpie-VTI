// VTI's /usage answer as magpie's usage card.
import type { UsageResult, UsageWindow } from "./magpie"
import type { VtiUsage } from "./vti"

const DAY_SECONDS = 86_400

export function usageCard({ unit, key, models, plans }: VtiUsage): UsageResult {
  const windows: UsageWindow[] = plans.flatMap((p) =>
    (
      [
        ["Weekly", p.week],
        ["Monthly", p.month],
      ] as const
    ).flatMap(([cycle, c]) =>
      c === undefined
        ? []
        : [
            {
              name: plans.length > 1 ? `${p.name} ${cycle}` : cycle,
              // spent, reserved holds included: what the card granted less what is still available
              amount: c.granted - c.available,
              limit: c.granted,
              unit,
              resetsAt: c.next_restore_at,
              span: c.window_days * DAY_SECONDS,
            },
          ],
    ),
  )
  if (key.limit_vtc !== null && key.remaining_vtc !== null) {
    windows.push({ name: "Key limit", amount: key.limit_vtc - key.remaining_vtc, limit: key.limit_vtc, unit })
  }
  // Each model's own figure is what routing weighs it by: it already holds
  // the cards, reservations and key limit that bound the model.
  for (const m of models) windows.push({ name: m.id, models: [m.id], balance: m.available_vtc, unit })
  return { ...(plans.length > 0 ? { plan: plans.map((p) => p.name).join(" + ") } : {}), windows }
}
