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
};
