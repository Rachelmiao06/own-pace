// Remembers each video's cut in chrome.storage.local, so a second visit shows the moves at once and a saved
// "my version" keeps lining up with the same moves. One small entry per video ("ownPace.cut.<videoId>").
import type { Move, MoveList, MoveSource } from "../../shared/types";
import { cacheSettings } from "./content";

/** What is remembered for one video: its moves and the card header, so nothing has to be fetched again. */
export interface CachedCut {
  list: MoveList;
  title: string;
  author?: string;
  duration: number;
  /** Which version of the cutting method made it (`cacheSettings.method`); missing means the first. */
  method?: number;
  /**
   * True for a Gemini cut where some 5-minute pieces failed and were filled from the quick cut (`GeminiCut.filled`).
   * Such a cut is not final: the next visit asks Gemini again, and only the missing pieces are asked
   * (the answered ones are kept in "ownPace.cutPieces.<id>", gemini-cut.ts).
   */
  partial?: boolean;
}

const sources: MoveSource[] = ["ai", "chapters", "captions-heuristic"];

const keyFor = (videoId: string): string => `${cacheSettings.keyPrefix}${videoId}`;

function readMove(value: unknown): Move | null {
  const m = value as Partial<Move> | null;
  if (!m || typeof m.name !== "string" || typeof m.start !== "number" || typeof m.end !== "number") return null;
  if (!Number.isFinite(m.start) || !Number.isFinite(m.end) || m.end < m.start) return null;
  return { name: m.name, start: m.start, end: m.end, ...(m.kind === "talk" ? { kind: "talk" as const } : {}) };
}

/** Checks a stored entry. null for anything unreadable, from another format, or with no moves. Pure. */
export function readCachedCut(value: unknown): CachedCut | null {
  const v = value as {
    format?: unknown;
    source?: unknown;
    moves?: unknown;
    title?: unknown;
    author?: unknown;
    duration?: unknown;
    method?: unknown;
    partial?: unknown;
  } | null;
  if (!v || v.format !== cacheSettings.format) return null;
  if (typeof v.source !== "string" || !sources.includes(v.source as MoveSource)) return null;
  if (!Array.isArray(v.moves) || typeof v.title !== "string" || typeof v.duration !== "number") return null;
  const moves = v.moves.map(readMove);
  if (moves.length === 0 || moves.some((m) => m === null)) return null;
  return {
    list: { moves: moves as Move[], source: v.source as MoveSource },
    title: v.title,
    ...(typeof v.author === "string" && v.author ? { author: v.author } : {}),
    duration: v.duration,
    ...(typeof v.method === "number" ? { method: v.method } : {}),
    ...(v.partial === true ? { partial: true } : {}),
  };
}

/** The remembered cut for a video, or null (nothing saved, unreadable, or storage unavailable). Never throws. */
export async function loadCut(videoId: string): Promise<CachedCut | null> {
  try {
    const stored = await chrome.storage.local.get(keyFor(videoId));
    return readCachedCut(stored?.[keyFor(videoId)]);
  } catch {
    return null;
  }
}

/** Remembers a video's cut. Best effort: a failed save only means the next visit cuts again. Never throws. */
export async function saveCut(videoId: string, cut: CachedCut): Promise<void> {
  try {
    await chrome.storage.local.set({
      [keyFor(videoId)]: {
        format: cacheSettings.format,
        source: cut.list.source,
        moves: cut.list.moves,
        title: cut.title,
        ...(cut.author ? { author: cut.author } : {}),
        duration: cut.duration,
        method: cut.method ?? cacheSettings.method,
        ...(cut.partial ? { partial: true } : {}),
      },
    });
  } catch {
    // Nothing to do: the card already shows the moves.
  }
}

// --- A better cut that waits for the user's yes -------------------------------------------------------------
// When the AI cut arrives for a video the user has already changed, it is not shown; it is kept here (so it is
// paid for once) and the card asks "Use the new cut?". "Keep mine" marks it declined, so the card does not ask again.

export interface PendingCut extends CachedCut {
  /** True once the user said "Keep mine". */
  declined?: boolean;
  /** Why it waits: the user's changes (missing) or a cut clearly coarser than the one shown ("coarser"). */
  reason?: "coarser";
}

const pendingKeyFor = (videoId: string): string => `${cacheSettings.pendingPrefix}${videoId}`;

/** The waiting cut for a video, or null. Never throws. */
export async function loadPendingCut(videoId: string): Promise<PendingCut | null> {
  try {
    const stored = await chrome.storage.local.get(pendingKeyFor(videoId));
    const value = stored?.[pendingKeyFor(videoId)];
    const cut = readCachedCut(value);
    const v = value as { declined?: unknown; reason?: unknown };
    return cut ? { ...cut, ...(v.declined === true ? { declined: true } : {}), ...(v.reason === "coarser" ? { reason: "coarser" as const } : {}) } : null;
  } catch {
    return null;
  }
}

/** Keeps a cut waiting for the user's answer. Best effort; never throws. */
export async function savePendingCut(videoId: string, cut: PendingCut): Promise<void> {
  try {
    await chrome.storage.local.set({
      [pendingKeyFor(videoId)]: {
        format: cacheSettings.format,
        source: cut.list.source,
        moves: cut.list.moves,
        title: cut.title,
        ...(cut.author ? { author: cut.author } : {}),
        duration: cut.duration,
        method: cut.method ?? cacheSettings.method,
        ...(cut.partial ? { partial: true } : {}),
        ...(cut.declined ? { declined: true } : {}),
        ...(cut.reason ? { reason: cut.reason } : {}),
      },
    });
  } catch {
    // Nothing to do: the cut is simply made again another time.
  }
}

/** Forgets the waiting cut (it was taken). Never throws. */
export async function clearPendingCut(videoId: string): Promise<void> {
  try {
    await chrome.storage.local.remove(pendingKeyFor(videoId));
  } catch {
    // Nothing to do.
  }
}
