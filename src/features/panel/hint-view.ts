// The one-time tip line at the top of the move list ("Tip: + adds a copy · drag to reorder · ⋯ has Mirror and more").
// It shows the first time a cut finishes on this browser, and never again: the first showing is remembered at once,
// and × only puts it away. Storage is passed in, so the once-only rule is unit tested in node without chrome.*.

/** Where "seen" is kept (chrome.storage.local in the card, a stand-in in tests). */
export interface HintStore {
  /** True once the tip was shown on this browser; anything else counts as not yet. */
  get(): Promise<unknown>;
  set(seen: true): Promise<void>;
}

/**
 * True when this card should show the tip: there are moves to edit and the tip was never shown on this browser.
 * Claiming it remembers it straight away, so a reload, another tab or the next video never shows it again.
 */
export async function claimHint(store: HintStore, moveCount: number): Promise<boolean> {
  if (moveCount <= 0) return false;
  let seen: unknown;
  try {
    seen = await store.get();
  } catch {
    // Storage could not be read: stay quiet rather than risk showing the tip every time.
    return false;
  }
  if (seen === true) return false;
  try {
    await store.set(true);
  } catch {
    // Could not remember it: still show it this once.
  }
  return true;
}
