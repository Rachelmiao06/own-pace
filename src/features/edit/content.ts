// Settings for "my version" of a video, kept as data so tuning does not touch logic.

export const editSettings = {
  /** How many times a move can be played in a row (×1, ×2, ×3). */
  repeatOptions: [1, 2, 3],
  /** Playback speeds a move can be set to. */
  speedSteps: [0.75, 1, 1.25],
  defaultRepeat: 1,
  defaultSpeed: 1,
  /**
   * A saved move and a move from the cutter are taken as the same move when both their start and their
   * end differ by no more than this many seconds. The cutter's times then win.
   */
  matchToleranceSeconds: 0.5,
  /** chrome.storage.local key for one video is this prefix plus the video id. */
  storageKeyPrefix: "ownPace.version.",
  /** Bumped when the saved shape changes; anything saved with another number is ignored. */
  formatVersion: 1,
};
