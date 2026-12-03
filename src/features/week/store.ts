// Saving My Week in chrome.storage.local (this computer only, the existing "storage" permission). Everything sits
// under one key, so a read is one call and a website can later sync the same object. Reading never throws.

import { weekSettings } from "./content";
import { addSources, readWeek, removeFromTray, setCutStatuses, type AddResult } from "./model";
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
