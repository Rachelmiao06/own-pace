// Messages the options page shows, kept as data so copy changes do not touch logic.
export const optionsText = {
  noKey: "No key saved. Own Pace is using chapters or a rough guess.",
  /** Only the last four characters are shown, so the key cannot be read off the screen. */
  hasKey: (lastFour: string): string => `A key is saved (ending in ${lastFour}).`,
  saved: "Saved.",
  removed: "Key removed.",
  empty: "Paste a key first.",
  failed: "Could not reach the browser's storage. Try reloading this page.",
};

/** What the page should show for a stored key (or none). Pure, so it can be tested without a browser. */
export function describeKey(key: string | null): string {
  return key ? optionsText.hasKey(key.slice(-4)) : optionsText.noKey;
}
