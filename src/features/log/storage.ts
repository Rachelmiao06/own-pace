// The practice log in chrome.storage.local (this computer only, no network): newest first, capped.
// Reading never throws on bad data: unreadable entries are skipped, an unreadable log reads as empty.

import { logSettings } from "./content";
import type { PracticeEntry, SavedLog } from "./types";

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** A clean copy of one entry, or null if it cannot be used. Counts are made whole; moves done never exceed the total. */
export function cleanEntry(value: unknown): PracticeEntry | null {
  if (!isObject(value)) return null;
  const { videoId, title, author, startedAt, minutes, movesDone, movesTotal } = value;
  if (typeof videoId !== "string" || videoId === "" || typeof title !== "string") return null;
  if (!isCount(startedAt) || !isCount(minutes) || !isCount(movesDone) || !isCount(movesTotal)) return null;
  const total = Math.round(movesTotal);
  return {
    videoId,
    title,
    author: typeof author === "string" ? author : "",
    startedAt,
    minutes,
    movesDone: Math.min(Math.round(movesDone), total),
    movesTotal: total,
  };
}

/** Newest first, at most maxEntries. Pure, so it can be tested without storage. */
export function sortAndCap(entries: PracticeEntry[]): PracticeEntry[] {
  return [...entries].sort((a, b) => b.startedAt - a.startedAt).slice(0, logSettings.maxEntries);
}

/** The saved log, cleaned. A log of the wrong shape reads as empty; a storage failure throws. */
async function loadStrict(): Promise<PracticeEntry[]> {
  const stored = (await chrome.storage.local.get(logSettings.storageKey))[logSettings.storageKey];
  if (!isObject(stored) || stored.format !== logSettings.formatVersion || !Array.isArray(stored.entries)) return [];
  return sortAndCap(stored.entries.map(cleanEntry).filter((entry): entry is PracticeEntry => entry !== null));
}

/**
 * `entry` joined onto `last` when both are one sitting: the same video, and `entry` started no later than
 * `sameSittingMinutes` after `last` ended (and not before `last` began). The sitting keeps its first start, adds the
 * minutes, and keeps the furthest the moves got against the newer total. null when they are separate practices. Pure.
 */
export function sameSitting(last: PracticeEntry, entry: PracticeEntry): PracticeEntry | null {
  if (last.videoId !== entry.videoId || entry.startedAt < last.startedAt) return null;
  const lastEnd = last.startedAt + last.minutes * 60000;
  if (entry.startedAt - lastEnd > logSettings.sameSittingMinutes * 60000) return null;
  return {
    ...entry,
    startedAt: last.startedAt,
    minutes: last.minutes + entry.minutes,
    movesDone: Math.min(Math.max(last.movesDone, entry.movesDone), entry.movesTotal),
  };
}

// Writes go one after another, so two practices recorded at once do not overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

/**
 * Adds one practice to the log and returns the log as saved (newest first). A practice of the same video right
 * after the newest entry is the same sitting and is joined onto that entry instead of added (`sameSitting`).
 * Throws if the entry cannot be used (for example an empty video id) or storage fails, so the caller can tell.
 */
export function recordPractice(entry: PracticeEntry): Promise<PracticeEntry[]> {
  return inTurn(async () => {
    const clean = cleanEntry(entry);
    if (!clean) throw new Error("recordPractice: this practice is missing a video id, a title or a count");
    // If reading fails this throws before writing, so a hiccup never wipes the log.
    const before = await loadStrict();
    const joined = before.length > 0 ? sameSitting(before[0], clean) : null;
    const entries = sortAndCap(joined ? [joined, ...before.slice(1)] : [clean, ...before]);
    const saved: SavedLog = { format: logSettings.formatVersion, entries };
    await chrome.storage.local.set({ [logSettings.storageKey]: saved });
    return entries;
  });
}

/** The whole log, newest first. Empty when nothing is saved or the saved log cannot be read. */
export function readPractice(): Promise<PracticeEntry[]> {
  return inTurn(() => loadStrict().catch(() => []));
}

/** Forgets every practice. */
export function clearPractice(): Promise<void> {
  return inTurn(() => chrome.storage.local.remove(logSettings.storageKey));
}
