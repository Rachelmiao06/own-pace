// One small tooltip for the card's icon controls (issue: card features are hard to discover). A control opts in with
// `setTip(el, words)`: the words show after a short hover, or at once on keyboard focus, above the row the control
// sits in (below it when there is no room), so the row being acted on is never covered. The control's aria-label
// carries the same words, so the tooltip itself is hidden from screen readers.
// Placement is pure (`tipPosition`, unit tested); timings in content.ts; colours only from tokens (panel-v2.css).
// issue 128: the timeline's parts (each named after its move) use it too, instead of the native `title`, which stayed over
// the big current-move title with the previous move's name. Their tooltip goes below the timeline (the title is right
// above it), and every tooltip goes away on scroll, on leaving the card, and on any redraw that moves to another move
// or replaces or renames the control (`refresh`, called on each render).
import { tooltipSettings } from "./content";

/** A box in the card's own coordinates (px). */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where the tooltip goes, in the card's coordinates. It sits `gap` above `avoid` (the row, or the control itself), or
 * below it when it would rise past the card's top; horizontally it is centred on the control and kept `edge` inside the
 * card's sides. Pure.
 */
export function tipPosition(
  control: Box,
  avoid: Box,
  tip: { width: number; height: number },
  cardWidth: number,
  gap = tooltipSettings.gapPx,
  edge = tooltipSettings.edgePx,
  prefer: "above" | "below" = "above",
): { left: number; top: number; side: "above" | "below" } {
  const above = avoid.top - gap - tip.height;
  const side = prefer === "below" || above < 0 ? "below" : "above";
  const top = side === "above" ? above : avoid.bottom + gap;
  const centre = (control.left + control.right) / 2;
  const max = Math.max(edge, cardWidth - edge - tip.width);
  const left = Math.min(max, Math.max(edge, centre - tip.width / 2));
  return { left: Math.round(left), top: Math.round(top), side };
}

/** Gives a control its tooltip words. An empty `title` keeps the header's own tooltip from showing as well. */
export function setTip(control: HTMLElement, words: string): void {
  if (control.dataset.tip !== words) control.dataset.tip = words;
  if (control.getAttribute("title") !== "") control.setAttribute("title", "");
}

/**
 * What a tooltip must not cover: the edit-list row the control sits in, the header for ⋯ and the switch (so the
 * switch next to ⋯ stays in view), the whole timeline for its parts (the tooltip then goes below it, never over the
 * current move's title above), or the control itself.
 */
function avoidOf(control: HTMLElement): { node: HTMLElement; prefer: "above" | "below" } {
  const timeline = control.closest<HTMLElement>(".timeline");
  if (timeline) return { node: timeline, prefer: "below" };
  return { node: control.closest<HTMLElement>(".erow") ?? control.closest<HTMLElement>(".head") ?? control, prefer: "above" };
}

/**
 * Whether a shown tooltip has gone stale and must be put away: its control left the page or is hidden, its words
 * changed, or the card moved on to another move since it showed. Pure.
 */
export function tipIsStale(
  shown: { connected: boolean; visible: boolean; words: string; moveIndex: number },
  now: { words: string; moveIndex: number },
): boolean {
  return !shown.connected || !shown.visible || shown.words !== now.words || shown.moveIndex !== now.moveIndex;
}

/**
 * Wires tooltips for every `[data-tip]` inside `card` (which must be positioned). Returns `hide`, `refresh` (call it on
 * every render with the current move's index: a stale tooltip goes away) and `destroy`.
 */
export function attachTooltips(card: HTMLElement): { hide(): void; refresh(moveIndex: number): void; destroy(): void } {
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.setAttribute("aria-hidden", "true");
  tip.hidden = true;
  card.append(tip);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shownFor: HTMLElement | null = null;
  /** The current move when the tooltip showed: a move change puts it away. */
  let moveIndex = -1;
  let shownAtMove = -1;
  /** Where the last press was: after a click the list redraws under the pointer, so no tooltip until it moves away. */
  let pressAt: { x: number; y: number } | null = null;
  /** When a tooltip was last on show: shortly after, the next one is "warm" and shows at once, with no fade. */
  let warmUntil = 0;

  const relBox = (node: HTMLElement, origin: DOMRect): Box => {
    const r = node.getBoundingClientRect();
    return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
  };
  function show(control: HTMLElement, instant = false): void {
    clearTimeout(timer);
    const words = control.dataset.tip;
    if (!words || !control.isConnected || (control as HTMLButtonElement).disabled) return hide();
    shownFor = control;
    shownAtMove = moveIndex;
    tip.textContent = words;
    if (instant) tip.dataset.instant = "";
    else delete tip.dataset.instant;
    tip.hidden = false;
    const origin = card.getBoundingClientRect();
    const avoid = avoidOf(control);
    const size = { width: tip.offsetWidth, height: tip.offsetHeight };
    const at = tipPosition(relBox(control, origin), relBox(avoid.node, origin), size, origin.width, undefined, undefined, avoid.prefer);
    tip.style.left = `${at.left}px`;
    tip.style.top = `${at.top}px`;
    tip.dataset.side = at.side;
  }
  function hide(): void {
    clearTimeout(timer);
    if (shownFor) warmUntil = Date.now() + tooltipSettings.warmMs;
    shownFor = null;
    if (!tip.hidden) tip.hidden = true;
  }
  function refresh(index: number): void {
    moveIndex = index;
    if (!shownFor) return;
    const visible = shownFor.isConnected && shownFor.getClientRects().length > 0;
    const shown = { connected: shownFor.isConnected, visible, words: tip.textContent ?? "", moveIndex: shownAtMove };
    if (tipIsStale(shown, { words: shownFor.dataset.tip ?? "", moveIndex })) hide();
  }
  const controlOf = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;

  const over = (event: PointerEvent): void => {
    if (event.pointerType === "touch") return;
    const control = controlOf(event.target);
    if (!control || control === shownFor) return;
    hide();
    // pointerover comes before pointermove, so the distance from the press is checked here too.
    moved(event);
    if (pressAt) return;
    if (Date.now() < warmUntil) return show(control, true);
    timer = setTimeout(() => show(control), tooltipSettings.delayMs);
  };
  const out = (event: PointerEvent): void => {
    const control = controlOf(event.target);
    if (!control) return;
    // Still inside the same control (moving between its own parts): keep it.
    if (event.relatedTarget instanceof Node && control.contains(event.relatedTarget)) return;
    hide();
  };
  const focusIn = (event: FocusEvent): void => {
    const control = controlOf(event.target);
    // Only keyboard focus shows it at once; a mouse click gives focus too and has its own hover delay.
    if (control && control.matches(":focus-visible")) show(control);
  };
  const focusOut = (): void => hide();
  const press = (event: PointerEvent): void => {
    hide();
    pressAt = { x: event.clientX, y: event.clientY };
  };
  const moved = (event: PointerEvent): void => {
    if (pressAt && Math.hypot(event.clientX - pressAt.x, event.clientY - pressAt.y) > tooltipSettings.quietPx) pressAt = null;
  };
  const key = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && shownFor) hide();
  };
  card.addEventListener("pointerover", over);
  card.addEventListener("pointerout", out);
  // A press (a click, the start of a drag) or a scroll puts it away.
  card.addEventListener("pointerdown", press, true);
  card.addEventListener("pointermove", moved);
  card.addEventListener("scroll", hide, true);
  // The page scrolling (the card stays put, the video moves) or the pointer leaving the card puts it away too.
  window.addEventListener("scroll", hide, true);
  card.addEventListener("pointerleave", hide);
  card.addEventListener("focusin", focusIn);
  card.addEventListener("focusout", focusOut);
  card.addEventListener("keydown", key, true);
  return {
    hide,
    refresh,
    destroy: () => {
      hide();
      card.removeEventListener("pointerover", over);
      card.removeEventListener("pointerout", out);
      card.removeEventListener("pointerdown", press, true);
      card.removeEventListener("pointermove", moved);
      card.removeEventListener("scroll", hide, true);
      window.removeEventListener("scroll", hide, true);
      card.removeEventListener("pointerleave", hide);
      card.removeEventListener("focusin", focusIn);
      card.removeEventListener("focusout", focusOut);
      card.removeEventListener("keydown", key, true);
      tip.remove();
    },
  };
}
