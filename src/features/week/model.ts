// My Week changes, pure: each returns a new WeekData and never touches the one it was given.

import { weekSettings } from "./content";
import type { CutStatus, Occurrence, SavedSession, Source, VideoFacts, WeekData } from "./types";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function emptyWeek(): WeekData {
  return { format: weekSettings.formatVersion, sources: {}, unscheduled: [], sessions: {}, occurrences: [] };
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
