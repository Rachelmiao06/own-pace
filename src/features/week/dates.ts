// Calendar days as "YYYY-MM-DD" in the user's own time zone (never UTC: 23:30 on Tuesday is still Tuesday). Pure.

/** "2026-12-03" for a local date. */
export function isoDay(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The local date at noon of a "YYYY-MM-DD" (noon, so a daylight-saving change never moves it to another day). */
export function fromIsoDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** The seven days (Monday first) of the week that holds `day`. */
export function weekOf(day: string): string[] {
  const d = fromIsoDay(day);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday);
    x.setDate(monday.getDate() + i);
    return isoDay(x);
  });
}

/** The same weekday `weeks` weeks later (or earlier, when negative). */
export function addWeeks(day: string, weeks: number): string {
  const d = fromIsoDay(day);
  d.setDate(d.getDate() + 7 * weeks);
  return isoDay(d);
}

/** One day in the Schedule date picker. */
export interface PickerDay {
  /** "YYYY-MM-DD". */
  day: string;
  /** "Sat". */
  weekday: string;
  /** "5". */
  date: string;
  isToday: boolean;
  /** Before today: shown, not pickable. */
  past: boolean;
}

/** The Schedule picker's week: `offset` weeks from the week of `today` (0 = this week), Monday first. */
export function pickerWeek(today: string, offset: number): { days: PickerDay[]; label: string } {
  const days = weekOf(addWeeks(today, offset)).map((day) => {
    const d = fromIsoDay(day);
    return {
      day,
      weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
      date: String(d.getDate()),
      isToday: day === today,
      past: day < today,
    };
  });
  const first = fromIsoDay(days[0].day);
  const last = fromIsoDay(days[6].day);
  const md = (d: Date): string => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return { days, label: `${md(first)} – ${md(last)}` };
}

/** "Sat, Dec 5": how the card confirms a scheduled day. */
export function shortDayLabel(day: string): string {
  return fromIsoDay(day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** `count` days from `day` on, `day` first: "the next 7 days" from today (Add to calendar from the week bar, eval F8). */
export function nextDays(day: string, count: number): string[] {
  const d = fromIsoDay(day);
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return isoDay(x);
  });
}
