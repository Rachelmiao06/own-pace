// Text, defaults and choices for sessions, kept as data so copy or timing changes do not touch logic.
import type { PaceMode, PaceSettings, Speed } from "../../shared/types";

/** Where every session lives in chrome.storage.local: one object keyed by session id. */
export const STORAGE_KEY = "unrushSessions";

/** Query parameters on the YouTube address that mark a video as part of a running session. */
export const SESSION_PARAM = "unrush";
export const POSITION_PARAM = "i";

/** Default rest between videos (BLUEPRINT: "default 30 s with a calm timer"). */
export const DEFAULT_REST = 30;
export const REST_CHOICES = [0, 15, 30, 60] as const;

export const DEFAULT_SETTINGS: PaceSettings = { mode: "wait", speed: 1, skippedStarts: [] };

export const MODE_LABELS: Record<PaceMode, string> = {
  wait: "Wait for me",
  flow: "Flow",
  play: "Just play",
};

export const speedLabel = (speed: Speed): string => `${speed}x`;
export const restLabel = (seconds: number): string => (seconds === 0 ? "No rest" : `Rest ${seconds} s`);

/** How long the page waits for YouTube's oEmbed reply before showing the video id instead. */
export const TITLE_TIMEOUT_MS = 5000;

export const sessionText = {
  untitled: "My session",
  notYouTube: "This is not a YouTube link.",
  noVideoId: "This YouTube link does not point to one video.",
  playlistOnly: "This is a playlist link. Paste the link of one video from it.",
  empty: "Paste at least one link first.",
  added: (n: number): string => (n === 1 ? "Added 1 video." : `Added ${n} videos.`),
  saved: "Saved.",
  removed: "Session deleted.",
  noItems: "Add a video before starting.",
  failed: "Could not reach the browser's storage. Try reloading this page.",
  popupBlocked: "Chrome blocked the new tab. Allow pop-ups for this page and press Start again.",
};
