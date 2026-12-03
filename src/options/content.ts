// Messages the options page shows, kept as data so copy changes do not touch logic.
export const optionsText = {
  noKey: "No key saved.",
  /** Only the last four characters are shown, so the key cannot be read off the screen. */
  hasKey: (lastFour: string): string => `A key is saved (ending in ${lastFour}).`,
  saved: "Saved.",
  removed: "Key removed.",
  empty: "Paste a key first.",
  failed: "Could not reach the browser's storage. Try reloading this page.",
  /** The speed for new videos (videos without a saved preference). */
  speed: {
    help: "Applies to videos you have not saved a preference for. A saved preference keeps its own speeds.",
    choices: [0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25],
    /** "0.9×" ("1× (normal)" for 1). */
    label: (speed: number): string => (speed === 1 ? "1× (normal)" : `${speed}×`),
    saved: (speed: number): string => `New videos will play at ${speed}×.`,
  },
  /** The Gemini section. */
  gemini: {
    noKey: "No Gemini key saved. Unrush is using chapters or the quick cut.",
    testing: "Asking Google…",
    nothingToTest: "Paste a key, or save one first.",
    /** What the "Test key" button reports, by result (src/lib/gemini.ts, `KeyCheck`). */
    test: {
      works: "The key works.",
      refused: "Google did not accept this key. Check that it was copied whole.",
      limit: "The key is right, but its limit is used up for now. Try again in a minute.",
      unreachable: "Could not reach Google. Check the connection and try again.",
    },
  },
};

/** What the page should show for a stored key (or none). Pure, so it can be tested without a browser. */
export function describeKey(key: string | null): string {
  return key ? optionsText.hasKey(key.slice(-4)) : optionsText.noKey;
}

/** The speeds the select offers: the usual ones, plus the saved one if it is not among them (in order). Pure. */
export function speedChoices(saved: number): number[] {
  const list: number[] = [...optionsText.speed.choices];
  if (!list.includes(saved)) list.push(saved);
  return list.sort((a, b) => a - b);
}
