// Adding the video open on this YouTube tab to My Week: from the card's "Add to My Week" and the popup's
// "Add this video to My Week". Runs in the content script. The facts come from the video's own watch page (the
// same reader the panel uses); if that fails, the tab's title and the player's length still make a usable entry.

import { weekMessages, weekSettings } from "./content";
import { readVideo, pageFetcher, type Fetcher, type ListenChrome } from "./reader";
import { saveToTray } from "./store";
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

export async function addVideoToWeek(videoId: string, page: PageFacts, get: Fetcher = pageFetcher): Promise<AddCurrentAnswer> {
  const read = await readVideo(videoId, get);
  const facts: VideoFacts =
    read.ok && read.kind === "video"
      ? read.video
      : { videoId, title: page.title, channel: "", durationSeconds: Math.round(page.durationSeconds) || 0, thumbnailUrl: weekSettings.thumbnail(videoId) };
  try {
    const result = await saveToTray([facts]);
    return { ok: result.added.length + result.already.length > 0, added: result.added.length > 0, title: facts.title };
  } catch {
    return { ok: false, added: false, title: facts.title };
  }
}

/** Answers the popup's "Add this video to My Week". `current` gives the open video, or null off a watch page. */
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
    void addVideoToWeek(open.videoId, open.page, get).then(reply);
    return true;
  });
}
