// "Scheduled for Tue, Dec 8" on My Week only right after a schedule from the card (overnight eval F11, 2026-12-06).
// The card's My Week link opens the same address whether it just scheduled the video or the video was already there,
// so the schedule itself leaves a short-lived mark beside the week, and My Week uses it once.

import { weekSettings } from "./content";

/** The entry a schedule just made (or confirmed), and when (ms since 1970). */
export interface JustScheduled {
  entry: string;
  at: number;
}

/** True when the mark names this entry and is younger than `maxMs`. Pure. */
export function isJustScheduled(mark: unknown, entry: string | undefined, now: number, maxMs: number): boolean {
  if (!entry || !mark || typeof mark !== "object") return false;
  const m = mark as Partial<JustScheduled>;
  return m.entry === entry && typeof m.at === "number" && now - m.at >= 0 && now - m.at < maxMs;
}

/** Leaves the mark after a schedule from the card or popup. Never throws: a lost mark only drops the line. */
export async function markJustScheduled(entry: string, now: number = Date.now()): Promise<void> {
  try {
    await chrome.storage.local.set({ [weekSettings.justScheduledKey]: { entry, at: now } satisfies JustScheduled });
  } catch {
    // The schedule itself is saved; only the arrival line is lost.
  }
}

/** My Week on arrival: whether this entry was just scheduled. A matching mark is used up, so a second visit is quiet. */
export async function takeJustScheduled(entry: string | undefined, maxMs: number, now: number = Date.now()): Promise<boolean> {
  try {
    const stored = await chrome.storage.local.get(weekSettings.justScheduledKey);
    const yes = isJustScheduled(stored?.[weekSettings.justScheduledKey], entry, now, maxMs);
    if (yes) await chrome.storage.local.remove(weekSettings.justScheduledKey);
    return yes;
  } catch {
    return false;
  }
}
