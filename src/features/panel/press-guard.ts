// A double press must not undo itself (eval F3, 2026-12-06): on the card's toggles (Skip the talking, Edit moves /
// Done, Schedule, a row's ⋯) the second click of a double-click or double tap used to close or switch off what the
// first one opened, and a double press on Duplicate made two copies. Pure, no DOM.

/** What the guard reads from a click: `detail` is the click count (0 for a keyboard Enter or Space). */
export interface PressLike {
  detail: number;
}

/**
 * One guard for one control (or for a group of controls that replace each other under the pointer, like a list's
 * rows). `accept(event)` says whether a click counts: the second click of a double (detail > 1) never does, nor does a
 * mouse or touch click within `gapMs` of the last one that counted (the control may have been redrawn in between, so
 * the browser started counting again). A keyboard press (detail 0) always counts.
 */
export function pressGuard(gapMs: number, now: () => number = () => performance.now()): (event: PressLike) => boolean {
  let last = Number.NEGATIVE_INFINITY;
  return (event) => {
    if (event.detail > 1) return false;
    if (event.detail === 0) return true;
    const t = now();
    if (t - last < gapMs) return false;
    last = t;
    return true;
  };
}
