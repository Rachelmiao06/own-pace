// What the home page shows, worked out from the practice log. Pure (no DOM, no chrome.*), so it is unit tested.

import type { PracticeEntry } from "../../features/log";
import { homeSettings, homeText, libraryText } from "./content";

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

// --- My versions and Classes (issue #27) -------------------------------------------------------

/** One saved version, ready to put on screen. */
export interface VersionRow {
  videoId: string;
  title: string;
  author: string;
  changed: string;
  cover: string;
  link: string;
}

/** The fields of a "My versions" entry the home page reads (the card writes them; see panel/my-versions.ts). */
export interface VersionInfo {
  videoId: string;
  title: string;
  author: string;
  changed: number;
  seconds: number;
  updatedAt: number;
}

/** The rows for "My versions": most recently saved first. A video with no title yet shows its id. */
export function versionRows(entries: VersionInfo[]): VersionRow[] {
  return [...entries]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((e) => ({
      videoId: e.videoId,
      title: e.title.trim() || e.videoId,
      author: e.author || homeText.noAuthor,
      changed: libraryText.changed(e.changed),
      cover: homeSettings.coverUrl(e.videoId),
      link: homeSettings.watchUrl(e.videoId),
    }));
}

/** The parts of a class the home page reads (see features/classes/types.ts). */
export interface ClassInfo {
  id: string;
  name: string;
  restSeconds: number;
  items: { videoId: string; title: string; creator: string; durationSeconds: number }[];
}

/** One video in a class, ready to put on screen. */
export interface ClassItemRow {
  title: string;
  creator: string;
  length: string;
  cover: string;
}

export interface ClassRow {
  id: string;
  name: string;
  /** "2 videos · 34 min". */
  meta: string;
  rest: string;
  items: ClassItemRow[];
  canStart: boolean;
}

/**
 * How long a class takes: each video as my version when one is saved (its seconds), else the whole video, plus the
 * rests between videos (not after the last). `incomplete` when a video's length is not known yet. Same rules as
 * the classes feature's classLength, fed with the seconds the card saved instead of whole versions.
 */
export function classTotal(cls: ClassInfo, versionSeconds: Record<string, number>): { seconds: number; incomplete: boolean } {
  let incomplete = false;
  const videos = cls.items.reduce((sum, item) => {
    const seconds = versionSeconds[item.videoId] || item.durationSeconds;
    if (!(seconds > 0)) incomplete = true;
    return sum + (seconds > 0 ? seconds : 0);
  }, 0);
  return { seconds: videos + cls.restSeconds * Math.max(0, cls.items.length - 1), incomplete };
}

export function classRow(cls: ClassInfo, versionSeconds: Record<string, number>): ClassRow {
  const total = classTotal(cls, versionSeconds);
  const parts = [libraryText.videos(cls.items.length)];
  if (cls.items.length > 0) parts.push(libraryText.length(Math.round(total.seconds / 60), total.incomplete));
  return {
    id: cls.id,
    name: cls.name,
    meta: parts.join(" · "),
    rest: libraryText.rest(cls.restSeconds),
    canStart: cls.items.length > 0,
    items: cls.items.map((item) => {
      const mine = versionSeconds[item.videoId] > 0;
      const length = libraryText.itemLength(mine ? versionSeconds[item.videoId] : item.durationSeconds);
      return {
        title: item.title.trim() || item.videoId,
        creator: item.creator,
        length: mine && length ? `${length}, ${libraryText.asVersion}` : length,
        cover: homeSettings.coverUrl(item.videoId),
      };
    }),
  };
}
