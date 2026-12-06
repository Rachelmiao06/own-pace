// The card's Schedule picker (eval F10, 2026-12-06): it opens on the next seven days starting today, so on a Sunday
// it no longer shows a week whose first six days are greyed. ‹ › step by seven days. Pure.
import { fromIsoDay, isoDay, type PickerDay } from "../week";

/** Seven days from `today` + 7 × `offset` (offset 0 starts today). None is in the past while offset ≥ 0. */
export function scheduleDays(today: string, offset: number): { days: PickerDay[]; label: string } {
  const start = fromIsoDay(today);
  start.setDate(start.getDate() + 7 * offset);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const day = isoDay(d);
    return {
      day,
      weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
      date: String(d.getDate()),
      isToday: day === today,
      past: day < today,
    };
  });
  const md = (day: string): string => fromIsoDay(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return { days, label: `${md(days[0].day)} – ${md(days[6].day)}` };
}
