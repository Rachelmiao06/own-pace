// Settings and words for classes, kept as data so tuning does not touch logic.

export const classSettings = {
  /** chrome.storage.local key holding every class, as an object keyed by class id. */
  storageKey: "ownPace.classes",
  /** chrome.storage.local key holding the class that is playing right now, so it can resume. */
  runStorageKey: "ownPace.classRun",
  /**
   * How long that saved run counts (ms). It is only a fallback for YouTube dropping the address fragment while the
   * next video opens, which takes seconds; an older one is ignored, so a session left halfway does not quietly come
   * back the next time its first video is opened (My Week QA, 2026-12-03).
   */
  runMaxAgeMs: 10 * 60 * 1000,
  /** Bumped when the saved shape changes; classes saved with another number are ignored. */
  formatVersion: 1,
  /** Seconds of rest between two videos of a new class. 0 means straight on. */
  defaultRestSeconds: 30,
  /** Longest rest a class may have, in seconds. */
  maxRestSeconds: 600,
  /** Longest class name kept, in characters. */
  maxNameLength: 80,
  /** Most videos one class may hold. */
  maxItems: 50,
  /** Watch page a class video opens on; `?v=<video id>` is added. */
  watchUrl: "https://www.youtube.com/watch",
  /** Fragment key for the class id: `#unrush-class=<id>&i=<n>`. YouTube never sees what follows `#`. */
  classKey: "unrush-class",
  /** Fragment key for the 0-based place of the video in the class. */
  indexKey: "i",
};

export const classText = {
  defaultName: "My class",
  notYouTube: "That is not a YouTube video link. Paste a link like youtube.com/watch?v=… or youtu.be/…",
  noVideoId: "That YouTube link has no video in it.",
  playlistOnly: "That is a playlist link. Open one video and copy its link instead.",
  empty: "Paste a YouTube video link first.",
  classMissing: "That class is not saved any more.",
  full: `A class can hold at most ${classSettings.maxItems} videos.`,
  /** "Next video in 0:30: Hip opener" */
  nextVideo: (clock: string, title: string): string => `Next video in ${clock}: ${title}`,
};
