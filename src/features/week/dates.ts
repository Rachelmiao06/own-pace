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
