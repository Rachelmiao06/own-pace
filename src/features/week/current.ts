// The video open on this YouTube tab into My Week: the card's Save to Library and Schedule, and the popup's
// "Save to Library". Runs in the content script. The facts come from the video's own watch page (the
// same reader the panel uses); if that fails, the tab's title and the player's length still make a usable entry.

import { markJustScheduled } from "./arrival";
import { weekMessages, weekSettings } from "./content";
import { readVideo, pageFetcher, type Fetcher, type ListenChrome } from "./reader";
import { scheduleVideoFacts } from "./model";
import { newWeekId, saveToTray, saveWeekChange } from "./store";
import type { VideoFacts } from "./types";

export interface AddCurrentAnswer {
  ok: boolean;
  /** True when it was newly added; false when it was already in My Week. */
  added: boolean;
  title: string;
}

/** What the page knows without a request, used when the watch page cannot be read. */
export interface PageFacts {
  title: string;
  durationSeconds: number;
}

/** The open video's facts: from its watch page, else what the page shows. */
async function openVideoFacts(videoId: string, page: PageFacts, get: Fetcher): Promise<VideoFacts> {
  const read = await readVideo(videoId, get);
  return read.ok && read.kind === "video"
    ? read.video
    : { videoId, title: page.title, channel: "", durationSeconds: Math.round(page.durationSeconds) || 0, thumbnailUrl: weekSettings.thumbnail(videoId) };
}

/** Save to Library: the open video with no date (Library = the Unscheduled tray). */
export async function addVideoToWeek(videoId: string, page: PageFacts, get: Fetcher = pageFetcher): Promise<AddCurrentAnswer> {
  const facts = await openVideoFacts(videoId, page, get);
  try {
    const result = await saveToTray([facts]);
    return { ok: result.added.length + result.already.length > 0, added: result.added.length > 0, title: facts.title };
  } catch {
    return { ok: false, added: false, title: facts.title };
  }
}

/**
 * Answers the popup's "Save to Library" and, when the message carries a `date` ("YYYY-MM-DD"), its "Schedule".
 * `current` gives the open video, or null off a watch page.
 */
export function listenForAddCurrent(
  api: ListenChrome,
  current: () => { videoId: string; page: PageFacts } | null,
  get: Fetcher = pageFetcher,
): void {
  api.runtime.onMessage.addListener((message, _sender, reply) => {
    if ((message as { type?: unknown } | null)?.type !== weekMessages.addCurrent) return;
    const open = current();
    if (!open) {
      reply({ ok: false, added: false, title: "" });
      return;
    }
    const date = (message as { date?: unknown }).date;
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) void scheduleOpenVideo(open.videoId, open.page, date, get).then(reply);
    else void addVideoToWeek(open.videoId, open.page, get).then(reply);
    return true;
  });
}

export interface ScheduleAnswer {
  ok: boolean;
  /** "YYYY-MM-DD". */
  date: string;
  /** The new day entry, for "View in My Week" to scroll to. */
  occurrenceId: string;
  title: string;
}

/** Schedule: the open video on a day, as a one-video session (reused if it exists). Playback is not touched. */
export async function scheduleOpenVideo(videoId: string, page: PageFacts, date: string, get: Fetcher = pageFetcher): Promise<ScheduleAnswer> {
  const facts = await openVideoFacts(videoId, page, get);
  let occurrenceId = newWeekId("o");
  try {
    let made = false;
    await saveWeekChange((week) => {
      const result = scheduleVideoFacts(week, facts, date, { session: newWeekId("s"), occurrence: occurrenceId }, new Date());
      made = result.occurrence !== null;
      // Already on that day: the existing entry (for "View in My Week").
      if (result.occurrence) occurrenceId = result.occurrence.id;
      return result.week;
    });
    // My Week's "Scheduled for …" on arrival belongs to this schedule only (eval F11).
    if (made) await markJustScheduled(occurrenceId);
    return { ok: made, date, occurrenceId, title: facts.title };
  } catch {
    return { ok: false, date, occurrenceId, title: facts.title };
  }
}
