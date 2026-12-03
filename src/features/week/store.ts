// Saving My Week in chrome.storage.local (this computer only, the existing "storage" permission). Everything sits
// under one key, so a read is one call and a website can later sync the same object. Reading never throws.

import { weekSettings } from "./content";
import { addSources, createSession, deleteSession, readWeek, removeFromTray, setCutStatuses, type AddResult, type SessionResult } from "./model";
import type { CutStatus, VideoFacts, WeekData } from "./types";

export async function loadWeek(): Promise<WeekData> {
  try {
    const stored = await chrome.storage.local.get(weekSettings.storageKey);
    return readWeek(stored?.[weekSettings.storageKey]);
  } catch {
    return readWeek(null);
  }
}

const saveWeek = (week: WeekData): Promise<void> => chrome.storage.local.set({ [weekSettings.storageKey]: week });

/**
 * Changes run one after another, so two quick adds (the card and the panel at once, or a double click) never read
 * the same old week and overwrite each other. Only within one page; two pages could still race, rarely.
 */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

/** Puts videos in the Unscheduled tray. Videos already in My Week are reported, not added twice. */
export const saveToTray = (videos: VideoFacts[], now: () => Date = () => new Date()): Promise<AddResult> =>
  serial(async () => {
    const result = addSources(await loadWeek(), videos, now());
    if (result.added.length || result.already.length) await saveWeek(result.week);
    return result;
  });

const defaultId = (): string => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Makes a new session from videos, in the given order, on no day yet. */
export const saveNewSession = (
  videos: VideoFacts[],
  name: string,
  options: { now?: () => Date; newId?: () => string } = {},
): Promise<SessionResult> =>
  serial(async () => {
    const result = createSession(await loadWeek(), videos, name, (options.newId ?? defaultId)(), (options.now ?? (() => new Date()))());
    await saveWeek(result.week);
    return result;
  });

export const saveDeleteSession = (id: string): Promise<WeekData> =>
  serial(async () => {
    const week = await loadWeek();
    const next = deleteSession(week, id);
    if (next !== week) await saveWeek(next);
    return next;
  });

export const saveRemoveFromTray = (videoId: string): Promise<WeekData> =>
  serial(async () => {
    const week = await loadWeek();
    const next = removeFromTray(week, videoId);
    if (next !== week) await saveWeek(next);
    return next;
  });

export const saveCutStatuses = (statuses: Record<string, CutStatus>): Promise<WeekData> =>
  serial(async () => {
    const week = await loadWeek();
    const next = setCutStatuses(week, statuses);
    if (next !== week) await saveWeek(next);
    return next;
  });

/** True when a storage change event touched My Week (for pages that redraw on change). */
export const isWeekChange = (changes: Record<string, unknown>): boolean => weekSettings.storageKey in changes;

/**
 * Applies one pure change (model.ts) to the saved week and saves it, after any change already running. Gives the
 * new week; nothing is written when the change gave the same week back.
 */
export const saveWeekChange = (apply: (week: WeekData) => WeekData): Promise<WeekData> =>
  serial(async () => {
    const week = await loadWeek();
    const next = apply(week);
    if (next !== week) await saveWeek(next);
    return next;
  });

/** A fresh id for a session or an occurrence. */
export const newWeekId = (prefix: "s" | "o"): string => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
