// The Library (issue #93): every saved video, with imported playlists kept together as one item that opens to its
// videos. The old Unscheduled tray is folded in: a video stays in the Library when it is on a day or in a workout.
// "+ Add workout" on a day turns picked videos into one workout on that day. Pure.

import { addSources, createSession, isUsed, scheduleSession, scheduleVideoFacts, type AddResult } from "./model";
import { weekSettings } from "./content";
import type { ImportedPlaylist, Occurrence, SavedSession, Source, VideoFacts, WeekData } from "./types";

/** One Library item: an imported playlist (its videos in playlist order) or a single saved video. */
export type LibraryItem =
  | { kind: "playlist"; playlist: ImportedPlaylist; sources: Source[] }
  | { kind: "video"; source: Source };

/**
 * The Library, newest first: playlists, and every video that is in no playlist. Videos saved together (several links
 * pasted at once) share a time; among them the tray's order (the order pasted) decides, because chrome.storage gives
 * an object's keys back sorted, not in the order they were added.
 */
export function libraryItems(week: WeekData): LibraryItem[] {
  const inPlaylist = new Set(Object.values(week.playlists).flatMap((p) => p.videoIds));
  const trayPlace = new Map(week.unscheduled.map((id, i) => [id, i]));
  const place = (item: LibraryItem): number => (item.kind === "video" ? (trayPlace.get(item.source.videoId) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER);
  const items: { at: string; item: LibraryItem }[] = [];
  for (const playlist of Object.values(week.playlists)) {
    const sources = playlist.videoIds.map((id) => week.sources[id]).filter((s): s is Source => s !== undefined);
    if (sources.length) items.push({ at: playlist.addedAt, item: { kind: "playlist", playlist, sources } });
  }
  for (const source of Object.values(week.sources)) {
    if (!inPlaylist.has(source.videoId)) items.push({ at: source.addedAt, item: { kind: "video", source } });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at) || place(a.item) - place(b.item)).map((x) => x.item);
}

/** How many videos the Library holds. */
export const libraryCount = (week: WeekData): number => Object.keys(week.sources).length;

/**
 * Saves an imported playlist (or more of it): the videos become sources and the playlist keeps them in playlist
 * order. Importing the same playlist again adds its new videos; its title and first date stay. `order` is the whole
 * playlist as YouTube lists it: with it, videos picked now and earlier sit in YouTube's order whatever order they
 * were picked in (without it, new ones go at the end).
 */
export function addPlaylist(week: WeekData, listId: string, title: string, videos: VideoFacts[], now: Date, order: string[] = []): AddResult {
  const result = addSources(week, videos, now, false);
  const ids = videos.map((v) => v.videoId).filter((id) => id in result.week.sources);
  if (!listId || ids.length === 0) return result;
  const old = week.playlists[listId];
  const merged = [...(old?.videoIds ?? []), ...ids].filter((id, i, all) => all.indexOf(id) === i);
  const place = (id: string): number => (order.includes(id) ? order.indexOf(id) : order.length + merged.indexOf(id));
  const videoIds = order.length ? [...merged].sort((a, b) => place(a) - place(b)) : merged;
  const playlist: ImportedPlaylist = { id: listId, title: old?.title || title, videoIds, addedAt: old?.addedAt || now.toISOString() };
  return { ...result, week: { ...result.week, playlists: { ...result.week.playlists, [listId]: playlist } } };
}

/** A video can leave the Library only while no workout uses it (take it out of the workout first). */
export const canRemove = (week: WeekData, videoId: string): boolean => !isUsed(week, videoId);

/** Forgets one saved video, unless a workout uses it; it also leaves its playlist (an emptied playlist goes). */
export function removeFromLibrary(week: WeekData, videoId: string): WeekData {
  if (!(videoId in week.sources) || !canRemove(week, videoId)) return week;
  const sources = { ...week.sources };
  delete sources[videoId];
  const playlists: Record<string, ImportedPlaylist> = {};
  for (const p of Object.values(week.playlists)) {
    const videoIds = p.videoIds.filter((id) => id !== videoId);
    if (videoIds.length) playlists[p.id] = { ...p, videoIds };
  }
  return { ...week, sources, playlists, unscheduled: week.unscheduled.filter((id) => id !== videoId) };
}

/**
 * Forgets a playlist. Its videos that a workout or another playlist still uses stay saved, as single videos, and so
 * does a video that was saved on its own before the playlist was imported (the import only grouped it).
 */
export function removePlaylist(week: WeekData, listId: string): WeekData {
  const playlist = week.playlists[listId];
  if (!playlist) return week;
  const playlists = { ...week.playlists };
  delete playlists[listId];
  const elsewhere = new Set(Object.values(playlists).flatMap((p) => p.videoIds));
  const savedBefore = (id: string): boolean => (week.sources[id]?.addedAt ?? "") < playlist.addedAt;
  const sources = { ...week.sources };
  for (const id of playlist.videoIds) if (!elsewhere.has(id) && !isUsed(week, id) && !savedBefore(id)) delete sources[id];
  return { ...week, sources, playlists, unscheduled: week.unscheduled.filter((id) => id in sources) };
}

/**
 * The name a new workout starts with (editable before saving; issue 118): one video keeps its title; videos that all
 * come from one playlist take the playlist's name; hand-picked videos take the first one's title + " + 2 more".
 */
export function workoutName(week: WeekData, videoIds: string[]): string {
  const titles = videoIds.map((id) => week.sources[id]?.title ?? "").filter(Boolean);
  if (titles.length === 0) return "";
  if (videoIds.length === 1) return titles[0];
  const lists = Object.values(week.playlists).filter((p) => videoIds.every((id) => p.videoIds.includes(id)));
  if (lists.length === 1 && lists[0].title) return lists[0].title;
  return weekSettings.moreName(titles[0], videoIds.length - 1);
}

/** Ticked videos with a playlist's "Use all": every one of its videos, in playlist order, after the ones ticked. */
export function useAll(picked: string[], playlist: ImportedPlaylist): string[] {
  const all = playlist.videoIds.every((id) => picked.includes(id));
  // All of it already ticked: "Use all" takes them out again.
  if (all) return picked.filter((id) => !playlist.videoIds.includes(id));
  return [...picked, ...playlist.videoIds.filter((id) => !picked.includes(id))];
}

/**
 * "+ Add workout" on a day: the picked videos, in order, become one workout on that day. One video reuses its
 * one-video workout (as the card's Schedule does); several make a new workout named after their playlist (if they
 * all come from one). Gives the workout and its day entry, or null for nothing picked or a bad date.
 */
export function addWorkoutOnDay(
  week: WeekData,
  videoIds: string[],
  date: string,
  ids: { session: string; occurrence: string },
  now: Date,
): { week: WeekData; occurrence: Occurrence | null; session: SavedSession | null } {
  const sources = videoIds.filter((id, i, all) => all.indexOf(id) === i).map((id) => week.sources[id]).filter((s): s is Source => s !== undefined);
  if (sources.length === 0) return { week, occurrence: null, session: null };
  if (sources.length === 1) {
    const result = scheduleVideoFacts(week, sources[0], date, ids, now);
    return { ...result, session: result.occurrence ? (result.week.sessions[result.occurrence.sessionId] ?? null) : null };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { week, occurrence: null, session: null };
  // The same videos in the same order already on that day: give that entry back, no second identical workout.
  const order = sources.map((s) => s.videoId).join(",");
  const there = week.occurrences.find((o) => o.date === date && week.sessions[o.sessionId]?.sourceIds.join(",") === order);
  if (there) return { week, occurrence: there, session: week.sessions[there.sessionId] };
  // The same videos in the same order already make a workout (a playlist scheduled before, on another day): that
  // workout gets one more day. Scheduling Morning Yoga on Sunday too must not make "Morning Yoga 2".
  const name = workoutName(week, sources.map((s) => s.videoId));
  const same = Object.values(week.sessions).filter((x) => x.sourceIds.join(",") === order);
  const reuse = same.find((x) => x.name === name) ?? same[0];
  if (reuse) return { ...scheduleSession(week, reuse.id, date, ids.occurrence), session: reuse };
  const made = createSession(week, sources, name, ids.session, now);
  const placed = scheduleSession(made.week, made.session.id, date, ids.occurrence);
  return { ...placed, session: made.session };
}
