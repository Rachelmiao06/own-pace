// My Week changes, pure: each returns a new WeekData and never touches the one it was given.

import { weekSettings } from "./content";
import type { CutStatus, Occurrence, SavedSession, Source, VideoFacts, WeekData } from "./types";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function emptyWeek(): WeekData {
  return { format: weekSettings.formatVersion, sources: {}, unscheduled: [], sessions: {}, occurrences: [], goals: {}, playlists: {} };
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);

function readSource(v: unknown): Source | null {
  if (!isObj(v) || !VIDEO_ID.test(str(v.videoId))) return null;
  return {
    videoId: str(v.videoId),
    title: str(v.title),
    channel: str(v.channel),
    durationSeconds: num(v.durationSeconds),
    thumbnailUrl: str(v.thumbnailUrl) || weekSettings.thumbnail(str(v.videoId)),
    cutStatus: v.cutStatus === "cut" ? "cut" : "not-cut",
    addedAt: str(v.addedAt),
  };
}

function readSession(v: unknown, sources: Record<string, Source>): SavedSession | null {
  if (!isObj(v) || !str(v.id)) return null;
  const ids = Array.isArray(v.sourceIds) ? v.sourceIds.filter((id): id is string => typeof id === "string" && id in sources) : [];
  return { id: str(v.id), name: str(v.name), sourceIds: ids, updatedAt: str(v.updatedAt) };
}

function readOccurrence(v: unknown): Occurrence | null {
  if (!isObj(v) || !str(v.id) || !str(v.sessionId) || !DATE.test(str(v.date))) return null;
  const o: Occurrence = { id: str(v.id), sessionId: str(v.sessionId), date: str(v.date) };
  if (TIME.test(str(v.startTime))) o.startTime = str(v.startTime);
  return o;
}

/**
 * Saved data read back. Anything unreadable is dropped, never thrown: a broken source is skipped, a tray entry
 * with no source is dropped, a date that is not a date is dropped. Another format gives an empty week.
 */
export function readWeek(raw: unknown): WeekData {
  const week = emptyWeek();
  if (!isObj(raw) || raw.format !== weekSettings.formatVersion) return week;
  if (isObj(raw.sources)) {
    for (const v of Object.values(raw.sources)) {
      const s = readSource(v);
      if (s) week.sources[s.videoId] = s;
    }
  }
  if (Array.isArray(raw.unscheduled)) {
    const seen = new Set<string>();
    for (const id of raw.unscheduled) {
      if (typeof id === "string" && id in week.sources && !seen.has(id)) {
        seen.add(id);
        week.unscheduled.push(id);
      }
    }
  }
  if (isObj(raw.sessions)) {
    for (const v of Object.values(raw.sessions)) {
      const s = readSession(v, week.sources);
      if (s) week.sessions[s.id] = s;
    }
  }
  if (Array.isArray(raw.occurrences)) {
    week.occurrences = raw.occurrences
      .map(readOccurrence)
      .filter((o): o is Occurrence => o !== null && o.sessionId in week.sessions);
  }
  if (isObj(raw.playlists)) {
    for (const v of Object.values(raw.playlists)) {
      if (!isObj(v) || !str(v.id)) continue;
      const ids = Array.isArray(v.videoIds) ? v.videoIds.filter((id, i, all): id is string => typeof id === "string" && id in week.sources && all.indexOf(id) === i) : [];
      if (ids.length) week.playlists[str(v.id)] = { id: str(v.id), title: str(v.title), videoIds: ids, addedAt: str(v.addedAt) };
    }
  }
  if (isObj(raw.goals)) {
    for (const [date, goal] of Object.entries(raw.goals)) {
      const text = str(goal).trim().slice(0, weekSettings.maxGoal);
      if (DATE.test(date) && text) week.goals[date] = text;
    }
  }
  return week;
}

/** What adding gave: the new week, the ids newly added, and the ids that were already in My Week. */
export interface AddResult {
  week: WeekData;
  added: string[];
  already: string[];
}

/**
 * Adds videos to the Unscheduled tray, newest at the top, in the order given (or only as sources, `toTray` false).
 * A video already in My Week is not added again (it is reported in `already`); its title, channel and length are
 * filled in if they were missing.
 */
export function addSources(week: WeekData, videos: VideoFacts[], now: Date, toTray = true): AddResult {
  const next: WeekData = { ...week, sources: { ...week.sources }, unscheduled: [...week.unscheduled] };
  const added: string[] = [];
  const already: string[] = [];
  for (const v of videos) {
    if (!VIDEO_ID.test(v.videoId) || added.includes(v.videoId)) continue;
    const old = next.sources[v.videoId];
    if (old) {
      already.push(v.videoId);
      next.sources[v.videoId] = {
        ...old,
        title: old.title || v.title,
        channel: old.channel || v.channel,
        durationSeconds: old.durationSeconds || v.durationSeconds,
      };
      continue;
    }
    if (Object.keys(next.sources).length >= weekSettings.maxSources) break;
    next.sources[v.videoId] = {
      videoId: v.videoId,
      title: v.title,
      channel: v.channel,
      durationSeconds: v.durationSeconds,
      thumbnailUrl: v.thumbnailUrl || weekSettings.thumbnail(v.videoId),
      cutStatus: "not-cut",
      addedAt: now.toISOString(),
    };
    added.push(v.videoId);
  }
  if (toTray) next.unscheduled = [...added, ...next.unscheduled];
  return { week: next, added, already };
}

/** True when a session uses this source. */
export function isUsed(week: WeekData, videoId: string): boolean {
  return Object.values(week.sessions).some((s) => s.sourceIds.includes(videoId));
}

/** Takes a video out of the tray. The source itself is forgotten too, unless a session still uses it. */
export function removeFromTray(week: WeekData, videoId: string): WeekData {
  if (!week.unscheduled.includes(videoId)) return week;
  const next: WeekData = { ...week, unscheduled: week.unscheduled.filter((id) => id !== videoId) };
  if (!isUsed(week, videoId)) {
    next.sources = { ...week.sources };
    delete next.sources[videoId];
  }
  return next;
}

/** Marks sources cut or not cut. Unknown ids and unchanged ones are left alone; nothing changed gives `week`. */
export function setCutStatuses(week: WeekData, statuses: Record<string, CutStatus>): WeekData {
  let next: WeekData | null = null;
  for (const [id, status] of Object.entries(statuses)) {
    const s = week.sources[id];
    if (!s || s.cutStatus === status) continue;
    next ??= { ...week, sources: { ...week.sources } };
    next.sources[id] = { ...s, cutStatus: status };
  }
  return next ?? week;
}

/** The tray's sources, in tray order. */
export function traySources(week: WeekData): Source[] {
  return week.unscheduled.map((id) => week.sources[id]).filter((s): s is Source => s !== undefined);
}

/** "New session", or "New session 2" when that name is taken. A given name is trimmed; empty means "New session". */
export function sessionName(week: WeekData, wanted: string): string {
  const base = wanted.trim().slice(0, weekSettings.maxSessionName) || weekSettings.defaultSessionName;
  const taken = new Set(Object.values(week.sessions).map((s) => s.name));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

/** True for a name FlowQ gave, not the user: "New routine", "New routine 3", or an older "New workout 3" (issue 118). */
export function isDefaultName(name: string): boolean {
  return [weekSettings.defaultSessionName, ...weekSettings.oldDefaultSessionNames].some(
    (base) => name === base || new RegExp(`^${base} \\d+$`).test(name),
  );
}

/** What making a session gave: the new week, the session, and which videos were new to My Week. */
export interface SessionResult {
  week: WeekData;
  session: SavedSession;
  added: string[];
}

/**
 * Makes a new session from videos, in the order given, not on any day yet. New videos become sources (not tray
 * items: they are in a session now); videos already in My Week are used as they are, and leave the tray.
 */
export function createSession(week: WeekData, videos: VideoFacts[], name: string, id: string, now: Date): SessionResult {
  const { week: withSources, added } = addSources(week, videos, now, false);
  const ids = videos.map((v) => v.videoId).filter((v, i, all) => v in withSources.sources && all.indexOf(v) === i);
  const session: SavedSession = { id, name: sessionName(week, name), sourceIds: ids, updatedAt: now.toISOString() };
  return {
    week: {
      ...withSources,
      unscheduled: withSources.unscheduled.filter((v) => !ids.includes(v)),
      sessions: { ...withSources.sessions, [id]: session },
    },
    session,
    added,
  };
}

/**
 * Deletes a session and its days. Its videos go back to the tray (they are not lost); edits to them are not
 * touched (they belong to the video, not the session).
 */
export function deleteSession(week: WeekData, id: string): WeekData {
  const session = week.sessions[id];
  if (!session) return week;
  const sessions = { ...week.sessions };
  delete sessions[id];
  const stillUsed = new Set(Object.values(sessions).flatMap((s) => s.sourceIds));
  const back = session.sourceIds.filter((v, i, all) => all.indexOf(v) === i && !stillUsed.has(v) && !week.unscheduled.includes(v));
  return {
    ...week,
    sessions,
    unscheduled: [...back, ...week.unscheduled],
    occurrences: week.occurrences.filter((o) => o.sessionId !== id),
  };
}

/** Sessions, the most recently changed first. */
export function listSessions(week: WeekData): SavedSession[] {
  return Object.values(week.sessions).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// --- Step 2: the week and scheduling ------------------------------------------------------------

const isDate = (date: string): boolean => DATE.test(date);

/** Changes a session's name (trimmed; empty keeps the old one). Another session's name gets a number added. */
export function renameSession(week: WeekData, id: string, name: string, now: Date): WeekData {
  const session = week.sessions[id];
  const wanted = name.trim().slice(0, weekSettings.maxSessionName);
  if (!session || !wanted || wanted === session.name) return week;
  const others: WeekData = { ...week, sessions: { ...week.sessions } };
  delete others.sessions[id];
  const renamed = { ...session, name: sessionName(others, wanted), updatedAt: now.toISOString() };
  return { ...week, sessions: { ...week.sessions, [id]: renamed } };
}

/**
 * Puts a saved session on a day. A day can hold several sessions, and the same session can be on several days:
 * each occurrence only points at the session, so every day plays the same session (and each video its one saved
 * version). Nothing changes for a missing session or a date that is not "YYYY-MM-DD".
 */
export function scheduleSession(week: WeekData, sessionId: string, date: string, id: string): { week: WeekData; occurrence: Occurrence | null } {
  if (!(sessionId in week.sessions) || !isDate(date)) return { week, occurrence: null };
  // Already on that day: no second identical entry; the existing one is given back.
  const there = week.occurrences.find((o) => o.sessionId === sessionId && o.date === date);
  if (there) return { week, occurrence: there };
  const occurrence: Occurrence = { id, sessionId, date };
  return { week: { ...week, occurrences: [...week.occurrences, occurrence] }, occurrence };
}

/**
 * Puts one video on a day: it becomes a one-video session (named after the video) and leaves the Unscheduled tray.
 */
export function scheduleVideo(
  week: WeekData,
  videoId: string,
  date: string,
  ids: { session: string; occurrence: string },
  now: Date,
): { week: WeekData; occurrence: Occurrence | null } {
  const source = week.sources[videoId];
  if (!source || !isDate(date)) return { week, occurrence: null };
  const { week: withSession } = createSession(week, [source], source.title || weekSettings.defaultSessionName, ids.session, now);
  return scheduleSession(withSession, ids.session, date, ids.occurrence);
}

/** Moves one occurrence to another day. The saved session and its other days are untouched. */
export function moveOccurrence(week: WeekData, id: string, date: string): WeekData {
  const at = week.occurrences.findIndex((o) => o.id === id);
  if (at < 0 || !isDate(date) || week.occurrences[at].date === date) return week;
  const occurrences = [...week.occurrences];
  occurrences[at] = { ...occurrences[at], date };
  return { ...week, occurrences };
}

/** Takes one occurrence off its day (the session stays saved). Gives back what was removed, for Undo. */
export function removeOccurrence(week: WeekData, id: string): { week: WeekData; removed: Occurrence | null; index: number } {
  const index = week.occurrences.findIndex((o) => o.id === id);
  if (index < 0) return { week, removed: null, index: -1 };
  return { week: { ...week, occurrences: week.occurrences.filter((o) => o.id !== id) }, removed: week.occurrences[index], index };
}

/** Undo of `removeOccurrence`: puts it back where it was, if its session still exists. */
export function restoreOccurrence(week: WeekData, occurrence: Occurrence, index: number): WeekData {
  if (!(occurrence.sessionId in week.sessions) || week.occurrences.some((o) => o.id === occurrence.id)) return week;
  const occurrences = [...week.occurrences];
  occurrences.splice(Math.max(0, Math.min(index, occurrences.length)), 0, occurrence);
  return { ...week, occurrences };
}

/** Sets an occurrence's start time ("HH:MM", 24 h); "" clears it. Anything else changes nothing. */
export function setStartTime(week: WeekData, id: string, time: string): WeekData {
  const at = week.occurrences.findIndex((o) => o.id === id);
  if (at < 0 || (time !== "" && !TIME.test(time))) return week;
  const old = week.occurrences[at];
  if ((old.startTime ?? "") === time) return week;
  const next: Occurrence = { id: old.id, sessionId: old.sessionId, date: old.date };
  if (time) next.startTime = time;
  const occurrences = [...week.occurrences];
  occurrences[at] = next;
  return { ...week, occurrences };
}

/** Sets a day's goal (trimmed, at most `maxGoal` characters); "" removes it. */
export function setGoal(week: WeekData, date: string, goal: string): WeekData {
  if (!isDate(date)) return week;
  const text = goal.trim().slice(0, weekSettings.maxGoal);
  if ((week.goals[date] ?? "") === text) return week;
  const goals = { ...week.goals };
  if (text) goals[date] = text;
  else delete goals[date];
  return { ...week, goals };
}

/** A day's occurrences: the ones with a start time first, by time, then the rest in the order they were added. */
export function occurrencesOn(week: WeekData, date: string): Occurrence[] {
  const day = week.occurrences.filter((o) => o.date === date);
  return day
    .map((o, i) => ({ o, i }))
    .sort((a, b) => {
      const ta = a.o.startTime ?? "~";
      const tb = b.o.startTime ?? "~";
      return ta === tb ? a.i - b.i : ta < tb ? -1 : 1;
    })
    .map((x) => x.o);
}

/** Deleting a session also takes it off every day (already in `deleteSession`); this counts its days first. */
export function daysOf(week: WeekData, sessionId: string): string[] {
  return [...new Set(week.occurrences.filter((o) => o.sessionId === sessionId).map((o) => o.date))].sort();
}

/** How long a session plays, and how much of that is known from saved versions. */
export interface SessionLength {
  seconds: number;
  /** Videos counted from a saved version (removed parts out, copies in, speed applied). */
  fromVersion: number;
  /** Videos whose length is not known at all (counted as 0). */
  unknown: number;
}

/**
 * A session's estimated length: each video as its saved version plays when there is one (`versionSeconds`, given by
 * the caller), else its full length. Pure.
 */
export function sessionLength(session: SavedSession, sources: Record<string, Source>, versionSeconds: Record<string, number>): SessionLength {
  let seconds = 0;
  let fromVersion = 0;
  let unknown = 0;
  for (const id of session.sourceIds) {
    if (!sources[id]) continue;
    const version = versionSeconds[id];
    if (typeof version === "number" && version > 0) {
      seconds += version;
      fromVersion += 1;
    } else if ((sources[id]?.durationSeconds ?? 0) > 0) seconds += sources[id].durationSeconds;
    else unknown += 1;
  }
  return { seconds, fromVersion, unknown };
}

// --- Step 3: a session's videos in order -------------------------------------------------------------

const touch = (session: SavedSession, sourceIds: string[], now: Date): SavedSession => ({ ...session, sourceIds, updatedAt: now.toISOString() });

/** Moves the video at place `from` to place `to`. A bad place changes nothing. */
export function moveSessionVideo(week: WeekData, sessionId: string, from: number, to: number, now: Date): WeekData {
  const session = week.sessions[sessionId];
  const n = session?.sourceIds.length ?? 0;
  if (!session || from === to || from < 0 || to < 0 || from >= n || to >= n) return week;
  const ids = [...session.sourceIds];
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved);
  return { ...week, sessions: { ...week.sessions, [sessionId]: touch(session, ids, now) } };
}

/**
 * Adds a video at the end of a session (or at `at`). A video new to My Week becomes a source; one from Unscheduled
 * leaves the tray (it is in a session now). The same video may be in a session twice.
 */
export function addSessionVideo(week: WeekData, sessionId: string, video: VideoFacts, now: Date, at?: number): WeekData {
  const session = week.sessions[sessionId];
  if (!session || !VIDEO_ID.test(video.videoId)) return week;
  const { week: withSource } = addSources(week, [video], now, false);
  const ids = [...session.sourceIds];
  ids.splice(at === undefined ? ids.length : Math.max(0, Math.min(at, ids.length)), 0, video.videoId);
  return {
    ...withSource,
    unscheduled: withSource.unscheduled.filter((id) => id !== video.videoId),
    sessions: { ...withSource.sessions, [sessionId]: touch(session, ids, now) },
  };
}

/** Takes the video at `index` out of a session. It goes back to Unscheduled unless another session still uses it. */
export function removeSessionVideo(week: WeekData, sessionId: string, index: number, now: Date): WeekData {
  const session = week.sessions[sessionId];
  if (!session || index < 0 || index >= session.sourceIds.length) return week;
  const videoId = session.sourceIds[index];
  const ids = session.sourceIds.filter((_, i) => i !== index);
  const next: WeekData = { ...week, sessions: { ...week.sessions, [sessionId]: touch(session, ids, now) } };
  if (!isUsed(next, videoId) && !next.unscheduled.includes(videoId)) next.unscheduled = [videoId, ...next.unscheduled];
  return next;
}

/**
 * Schedules one video on a day straight from YouTube (the card's Schedule). It becomes a one-video session; if one
 * already exists for this video it is reused (no duplicates on a second Schedule), and if that session is already on
 * the day its entry is given back instead of a second one. A video in the Library leaves it:
 * it is on a day now. Gives the occurrence, or null for a bad date.
 */
export function scheduleVideoFacts(
  week: WeekData,
  video: VideoFacts,
  date: string,
  ids: { session: string; occurrence: string },
  now: Date,
): { week: WeekData; occurrence: Occurrence | null } {
  if (!VIDEO_ID.test(video.videoId) || !DATE.test(date)) return { week, occurrence: null };
  // Reused only when it is plainly this video's own workout (its title, or a name FlowQ gave): a one-video workout
  // the user named stays theirs, and the day gets a card named after the video (issue 118).
  const single = Object.values(week.sessions).find(
    (s) => s.sourceIds.length === 1 && s.sourceIds[0] === video.videoId && (s.name === video.title || isDefaultName(s.name)),
  );
  if (single) {
    const { week: filled } = addSources(week, [video], now, false);
    const cleared = { ...filled, unscheduled: filled.unscheduled.filter((id) => id !== video.videoId) };
    // Already on that day: no second identical entry; the existing one is confirmed again.
    const there = cleared.occurrences.find((o) => o.sessionId === single.id && o.date === date);
    if (there) return { week: cleared, occurrence: there };
    return scheduleSession(cleared, single.id, date, ids.occurrence);
  }
  const { week: withSession } = createSession(week, [video], video.title || weekSettings.defaultSessionName, ids.session, now);
  return scheduleSession(withSession, ids.session, date, ids.occurrence);
}
