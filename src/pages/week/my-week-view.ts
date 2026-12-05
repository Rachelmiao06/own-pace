// What My Week on the home page shows, from plain data. Pure, unit tested in my-week-view.test.ts.
import { fromIsoDay, isDefaultName, sessionLength, weekSettings, type SavedSession, type Source, type VideoFacts } from "../../features/week";
import { weekPageSettings, weekPageText as t } from "./my-week-content";

/** "21:04", "1:02:03"; "" when unknown. */
export function formatLength(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "10 h 53 min", "45 min": a length said in words, for a question. */
export function hoursMinutes(seconds: number): string {
  // Whole minutes down, so it matches the length shown on the row (10:53:49 is "10 h 53 min").
  const m = Math.floor(Math.max(0, seconds) / 60);
  return t.hoursMinutes(Math.floor(m / 60), m % 60);
}

/** Schedule on a playlist this long asks first; a short one stays one click (QA L03). */
export const asksBeforeScheduling = (seconds: number): boolean => seconds > weekPageSettings.longPlaylistSeconds;

/** The line after Schedule: "… is on Saturday.", or "… is already on Saturday." when it was there before (QA L11). */
export const scheduledLine = (name: string, weekday: string, already: boolean): string =>
  already ? t.alreadyOn(name, weekday) : t.scheduled(name, weekday);

export interface PickerRow {
  video: VideoFacts;
  length: string;
  /** Already in My Week: marked; still pickable, so it can go into a new session. */
  inWeek: boolean;
  /** Has a saved "my version" (edited moves). */
  hasVersion: boolean;
  /** Under a minute (a Short, a trailer): shown, marked, never pickable. */
  tooShort: boolean;
  checked: boolean;
  /** Its place in the new session (1, 2, 3…: the order it was ticked), or 0 when not picked. */
  order: number;
}

export interface PickerView {
  rows: PickerRow[];
  /** How many are picked, and the add button's words ("Add 2 videos to Library"). */
  picked: number;
  addLabel: string;
  /** Select all: checked when every pickable video is picked; mixed when some are. */
  selectAll: "on" | "off" | "mixed";
  anyPickable: boolean;
  /** Select all only for a list: one pasted video has nothing to select all of (QA L07). */
  showSelectAll: boolean;
}

/** A video too short to be a class (its length is known and under the minimum). */
const isTooShort = (v: VideoFacts): boolean => v.durationSeconds > 0 && v.durationSeconds < weekSettings.minVideoSeconds;

export function describePicker(
  videos: VideoFacts[],
  inWeek: ReadonlySet<string>,
  checked: ReadonlySet<string>,
  versions: ReadonlySet<string> = new Set(),
  known: Readonly<Record<string, number>> = {},
): PickerView {
  const order = pickedInOrder(videos, checked).map((v) => v.videoId);
  const rows = videos.map((video) => {
    const tooShort = isTooShort(video);
    return {
      video,
      // One length per video (QA L09): a video already in the Library keeps the length it shows there, since
      // YouTube's watch page and playlist page can round the same video differently (23:18 and 23:19).
      length: formatLength(known[video.videoId] || video.durationSeconds),
      inWeek: inWeek.has(video.videoId),
      hasVersion: versions.has(video.videoId),
      tooShort,
      checked: !tooShort && checked.has(video.videoId),
      order: order.indexOf(video.videoId) + 1,
    };
  });
  const pickable = rows.filter((r) => !r.tooShort).length;
  const picked = rows.filter((r) => r.checked).length;
  return {
    rows,
    picked,
    addLabel: t.addToLibraryN(picked),
    selectAll: picked === 0 ? "off" : picked === pickable ? "on" : "mixed",
    anyPickable: pickable > 0,
    showSelectAll: videos.length > 1,
  };
}

/** Select all flips: everything pickable when not all are picked, nothing when all are. */
export function toggleAll(videos: VideoFacts[], checked: ReadonlySet<string>): Set<string> {
  const pickable = videos.filter((v) => !isTooShort(v)).map((v) => v.videoId);
  const all = pickable.every((id) => checked.has(id));
  return all ? new Set() : new Set(pickable);
}

/**
 * The picked videos in the order they were ticked: the order a new session plays them, so ticking warm-up, then
 * the main class, then a cool-down builds that session. (`checked` keeps insertion order; Select all ticks in list
 * order.)
 */
export function pickedInOrder(videos: VideoFacts[], checked: ReadonlySet<string>): VideoFacts[] {
  const byId = new Map(videos.map((v) => [v.videoId, v]));
  return [...checked].map((id) => byId.get(id)).filter((v): v is VideoFacts => v !== undefined && !isTooShort(v));
}

/** The picked videos in the list's own order (a playlist's order on YouTube), whatever order they were ticked in. */
export function pickedInListOrder(videos: VideoFacts[], checked: ReadonlySet<string>): VideoFacts[] {
  return videos.filter((v) => checked.has(v.videoId) && !isTooShort(v));
}

const tidyTitle = (text: string): string => text.replace(/\s+/g, " ").trim();

/** One saved version as the Library's "My versions" lists it. */
export interface VersionRow {
  /** Enough to schedule it, also when it is not in the Library. */
  video: VideoFacts;
  /** How long it plays as saved, else the whole video; "" when unknown. */
  length: string;
  inLibrary: boolean;
}

/** A saved version's entry from the card's own list (title kept there, since a version has none). */
export interface VersionEntry {
  videoId: string;
  title: string;
  author: string;
  durationSeconds: number;
}

/**
 * "My versions": one row per video with an explicitly saved preference (`saved`), most recently saved first (the
 * order of `entries`), also videos never added to the Library. Titles come from the card's list, else the Library.
 * A preference saved before the card kept titles still shows, after the listed ones, under its Library title.
 */
export function myVersionRows(
  entries: VersionEntry[],
  saved: ReadonlySet<string>,
  sources: Record<string, Source>,
  versionSeconds: Record<string, number> = {},
): VersionRow[] {
  const listed = entries.filter((e) => saved.has(e.videoId));
  const ids = [...listed.map((e) => e.videoId), ...[...saved].filter((id) => !listed.some((e) => e.videoId === id))];
  return ids.map((videoId) => {
    const entry = listed.find((e) => e.videoId === videoId);
    const source = sources[videoId];
    const full = entry?.durationSeconds || source?.durationSeconds || 0;
    return {
      video: {
        videoId,
        // The card keeps YouTube's title as given ("Core  |  Yoga"): one line, single spaces, like the Library.
        title: tidyTitle(entry?.title || source?.title || "") || t.youtubeVideo,
        channel: tidyTitle(entry?.author || source?.channel || ""),
        durationSeconds: full,
        thumbnailUrl: source?.thumbnailUrl || weekSettings.thumbnail(videoId),
      },
      length: formatLength(versionSeconds[videoId] || full),
      inLibrary: source !== undefined,
    };
  });
}

/**
 * The Library's width after a drag or a key: never under its minimum, and never so wide that the calendar beside it
 * gets narrower than its own minimum (a very narrow window gives the Library its minimum and the calendar scrolls).
 */
export function clampLibraryWidth(wanted: number, total: number, limits: { min: number; minCalendar: number }): number {
  const max = Math.max(limits.min, total - limits.minCalendar);
  return Math.round(Math.min(max, Math.max(limits.min, Number.isFinite(wanted) ? wanted : limits.min)));
}

/**
 * The name a calendar card and the details show (issue 118): a one-video workout FlowQ named ("New workout 3") shows
 * its video's title; any name the user gave, and every workout of several videos, keeps its own name.
 */
export function cardTitle(session: SavedSession, sources: Record<string, Source>): string {
  const only = session.sourceIds.length === 1 ? sources[session.sourceIds[0]] : undefined;
  return only && isDefaultName(session.name) ? only.title : session.name;
}

/**
 * Whether a workout is listed under Workouts in the Library (issue 118): a one-video workout is just that video (it
 * is in the Library already, and on its days under its title), so it is listed only once the user has renamed it.
 * The saved record stays either way, so nothing scheduled is lost. In the same way, a workout that is exactly an
 * imported playlist (its name, its videos in its order: what Schedule on the playlist makes) is that playlist, already
 * in the Library: listing it again under Workouts was the "third thing" that appeared after one import and one Schedule.
 */
export function listedInWorkouts(
  session: SavedSession,
  sources: Record<string, Source>,
  playlists: Record<string, { title: string; videoIds: string[] }> = {},
): boolean {
  const order = session.sourceIds.join(",");
  if (Object.values(playlists).some((p) => p.title === session.name && p.videoIds.join(",") === order)) return false;
  if (session.sourceIds.length !== 1) return true;
  const title = sources[session.sourceIds[0]]?.title ?? "";
  return !isDefaultName(session.name) && session.name !== title;
}

/** The "N selected · Create workout" bar: from two ticks (one tick keeps using that row's Schedule), or while adding to a day. */
export const showsCreateBar = (picked: number, addingToDay: boolean): boolean => addingToDay || picked >= 2;

/** Which of the two panes are open: the week calendar (left) and the Library (right). Never both closed. */
export interface Panes {
  calendar: boolean;
  library: boolean;
}

/**
 * The panes as last left in this browser ("1" / "0" / null when never set). The Library opens the first time on a
 * wide window; the calendar is open the first time. Both closed (an old or edited value) opens the calendar.
 */
export function readPanes(calendar: string | null, library: string | null, wide: boolean): Panes {
  const out = { calendar: calendar !== "0", library: library === null ? wide : library === "1" };
  return out.calendar || out.library ? out : { calendar: true, library: false };
}

/**
 * A window too narrow for both panes side by side (the Library used to cover Saturday and Sunday at 1100 px) shows
 * one at a time: when both would be open, only `prefer` (the one just asked for) shows.
 */
export function fitPanes(panes: Panes, onePane: boolean, prefer: keyof Panes = "calendar"): Panes {
  if (!onePane || !(panes.calendar && panes.library)) return panes;
  return { calendar: prefer === "calendar", library: prefer === "library" };
}

/**
 * The header's My Week | Library buttons (Rachel, after trying both designs): two switches. A view that is off turns
 * on (both on = the two views side by side, with the divider to drag). A view that is on turns off while the other is
 * on too. The only view on stays on: a click never swaps it for the other one.
 */
export function dualToggle(panes: Panes, which: keyof Panes): Panes {
  const other: keyof Panes = which === "calendar" ? "library" : "calendar";
  if (!panes[which]) return { ...panes, [which]: true };
  if (panes[other]) return { ...panes, [which]: false };
  return panes;
}

/**
 * The header's Calendar / Library buttons (round 2): a click always shows that view, never hides it. Hidden: it opens
 * (beside the other one when there is room). Shown with the other: it takes the page alone. Shown alone: nothing.
 * (Toggling hid the pane she clicked, so "Library" brought up the Calendar and the other way round.)
 */
export function showPane(panes: Panes, which: keyof Panes): Panes {
  const other: keyof Panes = which === "calendar" ? "library" : "calendar";
  if (!panes[which]) return { ...panes, [which]: true };
  if (panes[other]) return { [which]: true, [other]: false } as unknown as Panes;
  return panes;
}

/** One pane's toggle: hiding the last open pane shows the other one instead of leaving the page empty. */
export function togglePane(panes: Panes, which: keyof Panes): Panes {
  const next = { ...panes, [which]: !panes[which] };
  if (!next.calendar && !next.library) next[which === "calendar" ? "library" : "calendar"] = true;
  return next;
}

/**
 * Where a divider drag ended: dropped within `snap` px of the row's left edge folds the calendar, within `snap` px of
 * its right edge folds the Library; anywhere else it only sets the Library's width. `x` is from the row's left edge.
 */
export function splitDrop(x: number, total: number, snap: number): "calendar" | "library" | null {
  if (x <= snap) return "calendar";
  if (x >= total - snap) return "library";
  return null;
}

/** The line after adding to Unscheduled: how many were added. */
export function addedLine(added: number, already: number): string {
  if (added === 0 && already > 0) return t.allInMyWeek;
  return t.added(added);
}

export interface SessionCard {
  id: string;
  name: string;
  meta: string;
  /** Its estimated length in seconds (saved versions applied). */
  seconds: number;
  videos: { source: Source; place: number; length: string; hasVersion: boolean }[];
}

/** "Tue" for a day. */
export const shortDay = (day: string): string => fromIsoDay(day).toLocaleDateString("en-GB", { weekday: "short" });
/** "Tuesday" for a day. */
export const weekdayName = (day: string): string => fromIsoDay(day).toLocaleDateString("en-GB", { weekday: "long" });
/** "Tuesday 1 December". */
export const longDay = (day: string): string =>
  fromIsoDay(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
/** "1 Dec". */
export const shortDate = (day: string): string => fromIsoDay(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/**
 * A session card: its videos in play order, its estimated length (each video as its saved version plays when one
 * exists, else its full length) and the days it is on.
 * `versionSeconds` maps a video id to how long its saved version plays; `days` are the session's days.
 */
export function describeSession(
  session: SavedSession,
  sources: Record<string, Source>,
  versions: ReadonlySet<string>,
  versionSeconds: Record<string, number> = {},
  days: string[] = [],
): SessionCard {
  const videos = session.sourceIds
    .map((id) => sources[id])
    .filter((s): s is Source => s !== undefined)
    .map((source, i) => ({ source, place: i + 1, length: formatLength(source.durationSeconds), hasVersion: versions.has(source.videoId) }));
  const total = sessionLength(session, sources, versionSeconds);
  const length = formatLength(total.seconds);
  return {
    id: session.id,
    name: session.name,
    seconds: total.seconds,
    meta: t.sessionMeta(videos.length, total.unknown && length ? t.atLeast(length) : length, t.onDays(days.map(shortDay))),
    videos,
  };
}

/** "08:00" → "8:00 AM": how a start time reads on cards, in details and in the calendar panel (2026-12-05). */
export function clockLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** "8:00–8:30 AM" (or "11:30 AM–12:15 PM") for a start time and a length in minutes. */
export function clockRange(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const start = new Date(2000, 0, 1, h, m);
  const end = new Date(start.getTime() + Math.max(1, Math.round(minutes)) * 60_000);
  const fmt = (d: Date): string => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const [a, b] = [fmt(start), fmt(end)];
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
}
