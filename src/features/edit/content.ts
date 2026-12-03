// Settings for "my version" of a video, kept as data so tuning does not touch logic.

export const editSettings = {
  /** Playback speeds a move can be set to. */
  speedSteps: [0.75, 1, 1.25],
  defaultSpeed: 1,
  /**
   * A saved move and a move from the cutter are taken as the same move when both their start and their
   * end differ by no more than this many seconds. The cutter's times then win.
   */
  matchToleranceSeconds: 0.5,
  /** chrome.storage.local key for one video is this prefix plus the video id. */
  storageKeyPrefix: "ownPace.version.",
  /**
   * Bumped when the saved shape changes. 2: steps have ids and copies instead of a repeat count. Format 1 is still
   * read (a repeat of N becomes N copies in a row); anything saved with another number is ignored.
   */
  formatVersion: 2,
  /** Highest copy count read from old format-1 data (its repeat count); anything above is read as this. */
  maxOldRepeat: 3,
};
