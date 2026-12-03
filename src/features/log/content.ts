// Settings for the practice log, kept as data so tuning does not touch logic.

export const logSettings = {
  /** chrome.storage.local key that holds the whole log (this computer only). */
  storageKey: "ownPace.practice",
  /** The log keeps at most this many practices; the oldest are dropped first. */
  maxEntries: 200,
  /**
   * Practising the same video again within this many minutes of the last entry's end is the same sitting: the two
   * become one entry. Switching Unrush off and on again, or reloading the page, used to leave two ("1 min", "2 min").
   */
  sameSittingMinutes: 10,
  /** Bumped when the saved shape changes. Data saved with another number is ignored. */
  formatVersion: 1,
};
