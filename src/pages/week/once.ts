// One press is one press on My Week (overnight eval F3, 2026-12-06): a double click or double tap ran a toggle twice
// (the ⋯ menu opened and closed), and its second click landed on whatever had just opened under the pointer (a
// calendar dialog's backdrop closed it; "Apple Calendar" got picked when Outlook was wanted). Keyboard presses
// (`detail` 0) always count.

import { weekPageSettings } from "./my-week-content";

/**
 * A gate for one button's clicks: lets the first click through and refuses the 2nd and 3rd of a double or triple
 * click (`detail` > 1), and any pointer click within `repeatMs` of the last one let through. Pure, for tests.
 */
export function clickGate(repeatMs: number): (detail: number, now: number) => boolean {
  let last = Number.NEGATIVE_INFINITY;
  return (detail, now) => {
    if (detail > 1) return false;
    if (detail === 0) return true;
    if (now - last < repeatMs) return false;
    last = now;
    return true;
  };
}

/** Runs `run` on a click of `target`, once per press (see `clickGate`). */
export function onPress(target: EventTarget, run: (e: MouseEvent) => void, repeatMs: number = weekPageSettings.doubleClickMs): void {
  const pass = clickGate(repeatMs);
  target.addEventListener("click", (e) => {
    const m = e as MouseEvent;
    if (pass(m.detail, m.timeStamp)) run(m);
  });
}

/** When a panel last opened or changed under the pointer (a menu, a dialog, the calendar window's next screen). */
let openedAt = Number.NEGATIVE_INFINITY;

/** Call when something new opens under the pointer: its choices ignore the rest of the press that opened it. */
export function markOpened(now: number = performance.now()): void {
  openedAt = now;
}

/** True for a pointer click that belongs to the press that just opened a panel: the 2nd click of a double, or soon after. */
export function isEcho(detail: number, now: number, since: number = openedAt, settleMs: number = weekPageSettings.settleMs): boolean {
  if (detail === 0) return false;
  return detail > 1 || now - since < settleMs;
}

/** Runs `run` on a click of a choice inside a panel, unless that click is the echo of the press that opened it. */
export function onChoice(target: EventTarget, run: (e: MouseEvent) => void): void {
  target.addEventListener("click", (e) => {
    const m = e as MouseEvent;
    if (!isEcho(m.detail, m.timeStamp)) run(m);
  });
}

/** A dialog closes on a click on its dimmed backdrop, but not on the echo of the press that opened it. */
export function closeOnBackdrop(dialog: HTMLDialogElement): void {
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog && !isEcho(e.detail, e.timeStamp)) dialog.close();
  });
}
