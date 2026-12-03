// Settings for the practice log, kept as data so tuning does not touch logic.

export const logSettings = {
  /** chrome.storage.local key that holds the whole log (this computer only). */
  storageKey: "ownPace.practice",
  /** The log keeps at most this many practices; the oldest are dropped first. */
  maxEntries: 200,
  /** Bumped when the saved shape changes. Data saved with another number is ignored. */
  formatVersion: 1,
};
