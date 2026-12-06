// The soft state swap (motion pass, 2026-12-06; tip 7 of Emil Kowalski's "7 Practical Animation Tips"): when a
// control's words change, the new words come in through a 2 px blur instead of snapping. The look is `.is-swapping` in
// panel-v2.css (durations and blur from tokens.css); nothing happens when the user asks for less motion.

const calm = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Plays the swap on `node` (again, if it is already playing). */
export function swapIn(node: HTMLElement): void {
  if (calm()) return;
  node.classList.remove("is-swapping");
  // Reading the layout restarts the animation when the class comes straight back.
  void node.offsetWidth;
  node.classList.add("is-swapping");
  node.addEventListener("animationend", () => node.classList.remove("is-swapping"), { once: true });
}

/**
 * Writes `text` like setText (only when it changed) and plays the swap when words it already had change to new ones.
 * The first fill, and a control nobody can see, change without it.
 */
export function swapText(node: HTMLElement, text: string): void {
  const before = node.textContent ?? "";
  if (before === text) return;
  node.textContent = text;
  if (before !== "" && text !== "" && !node.hidden && node.getClientRects().length > 0) swapIn(node);
}
