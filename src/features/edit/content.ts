// Settings for "my version" of a video, kept as data so tuning does not touch logic.

export const editSettings = {
  /**
   * Speed per move: any value from `minSpeed` to `maxSpeed`, rounded to `speedStep`. A value outside is clamped to
   * the nearest end (never reset to 1); a value that is not a number becomes `defaultSpeed`.
   */
  minSpeed: 0.5,
  maxSpeed: 1.5,
  speedStep: 0.05,
  defaultSpeed: 1,
  /**
   * chrome.storage.local key for the options page's "speed for new videos" (a number in the speed range). It applies
   * only to videos without a saved preference; a preference's own speeds always win. Missing means 1.
   */
  newVideoSpeedKey: "ownPace.newVideoSpeed",
  /** The three speeds share codes of format 1 could hold (flags counted their place here). Read only. */
  oldShareSpeeds: [0.75, 1, 1.25],
  /**
   * A saved move and a move from the cutter are taken as the same move when both their start and their
   * end differ by no more than this many seconds. The cutter's times then win.
   */
  matchToleranceSeconds: 0.5,
  /**
   * chrome.storage.local key for one video's saved preference is this prefix plus the video id. Since 2026-12-03 a
   * version is written here only when the user presses "Save as preference" / "Save changes"; versions auto-saved
   * before that stay and are read as saved preferences (they were the user's own edits).
   */
  storageKeyPrefix: "ownPace.version.",
  /**
   * Bumped when the saved shape changes. 2: steps have ids and copies instead of a repeat count. Format 1 is still
   * read (a repeat of N becomes N copies in a row); anything saved with another number is ignored.
   */
  formatVersion: 2,
  /** Most rounds one row can play (the card's + stops there; saved data above is read as this). */
  maxRounds: 10,
  /** Highest copy count read from old format-1 data (its repeat count); anything above is read as this. */
  maxOldRepeat: 3,
  /** Sharing by link: the version goes in the YouTube link's fragment as `#<shareKey>=<code>`. */
  shareKey: "unrush",
  /** Watch page the share link opens; `?v=<video id>` is added. */
  shareWatchUrl: "https://www.youtube.com/watch",
  /**
   * Bumped when the share code's shape changes. 2: the flags hold the speed in hundredths (any speed in the range).
   * Format 1 (the speed's place in `oldShareSpeeds`) is still read; any other number is refused with a note.
   */
  shareFormat: 2,
  /** Longest share code made or read, in characters, so links stay pasteable. */
  maxShareLength: 1500,
  /** Most steps a share code may hold. */
  maxShareSteps: 200,
};
