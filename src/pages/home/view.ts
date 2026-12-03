// What the home page shows, worked out from the practice log. Pure (no DOM, no chrome.*), so it is unit tested.

import type { PracticeEntry } from "../../features/log";
import { homeSettings, homeText } from "./content";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight at the start of the day that holds `time`. */
export function startOfDay(time: number): number {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Local midnight at the start of the week that holds `now` (Monday by default, see content.ts). */
export function startOfWeek(now: number): number {
  const d = new Date(startOfDay(now));
  const back = (d.getDay() - homeSettings.weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - back);
  return d.getTime();
}

export interface WeekSummary {
  practices: number;
  minutes: number;
}

/** Practices and whole minutes since the start of this week. */
export function weekSummary(entries: PracticeEntry[], now: number): WeekSummary {
  const from = startOfWeek(now);
  const week = entries.filter((e) => e.startedAt >= from && e.startedAt <= now);
  return { practices: week.length, minutes: Math.round(week.reduce((sum, e) => sum + e.minutes, 0)) };
}

/** "Today", "Yesterday", or a short date such as "Mon 30 Nov" (with the year when it is not this year). */
export function dayLabel(startedAt: number, now: number): string {
  const today = startOfDay(now);
  const day = startOfDay(startedAt);
  if (day === today) return homeText.today;
  // Rounded, so a day with a clock change (23 or 25 hours) still counts as one day.
  if (Math.round((today - day) / DAY_MS) === 1) return homeText.yesterday;
  // Put together by hand, so every browser shows the same "Mon 30 Nov" whatever its date punctuation.
  const date = new Date(startedAt);
  const name = (options: Intl.DateTimeFormatOptions): string => date.toLocaleDateString(homeSettings.dateLocale, options);
  const year = date.getFullYear() === new Date(now).getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${name({ weekday: "short" })} ${date.getDate()} ${name({ month: "short" })}${year}`;
}

/** One row of the recent list, ready to put on screen. */
export interface PracticeRow {
  title: string;
  author: string;
  day: string;
  minutes: string;
  moves: string;
  cover: string;
  link: string;
}

export function toRow(entry: PracticeEntry, now: number): PracticeRow {
  return {
    title: entry.title,
    author: entry.author || homeText.noAuthor,
    day: dayLabel(entry.startedAt, now),
    minutes: homeText.minutes(Math.round(entry.minutes)),
    moves: homeText.moves(entry.movesDone, entry.movesTotal),
    cover: homeSettings.coverUrl(entry.videoId),
    link: homeSettings.watchUrl(entry.videoId),
  };
}

/** The rows for the recent list: newest first, at most recentCount. */
export function recentRows(entries: PracticeEntry[], now: number): PracticeRow[] {
  return [...entries]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, homeSettings.recentCount)
    .map((entry) => toRow(entry, now));
}
