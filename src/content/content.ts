// Settings for the entry point, kept as data so tuning them does not touch logic.
export const contentSettings = {
  /** YouTube's main player video; the plain "video" is the backup if YouTube renames its player. */
  videoSelectors: ["#movie_player video", "video"],
  /** How often to look for the video element while the page is still building. */
  videoPollMs: 250,
  /** Give up looking after this long and show the error state. */
  videoWaitMs: 20_000,
  /** YouTube is a single-page app; it fires this on document after every page change. */
  navigationEvent: "yt-navigate-finish",
  /** "Use the new cut?" needs the card's version to be running; if it is not yet, look again this often, this many times. */
  offerRetryMs: 500,
  offerRetries: 20,
  /** A workout video that could not start: how often, and how many times, to look for YouTube's "can't play" mark. */
  stuckWatchMs: 500,
  stuckWatchTries: 16,
};
