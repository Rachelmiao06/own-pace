// One small tooltip for the card's icon controls (issue: card features are hard to discover). A control opts in with
// `setTip(el, words)`: the words show after a short hover, or at once on keyboard focus, above the row the control
// sits in (below it when there is no room), so the row being acted on is never covered. The control's aria-label
// carries the same words, so the tooltip itself is hidden from screen readers.
// Placement is pure (`tipPosition`, unit tested); timings in content.ts; colours only from tokens (panel-v2.css).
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
): { left: number; top: number; side: "above" | "below" } {
  const above = avoid.top - gap - tip.height;
  const side = above >= 0 ? "above" : "below";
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
 * switch next to ⋯ stays in view), or the control itself.
 */
function avoidOf(control: HTMLElement): HTMLElement {
  return control.closest<HTMLElement>(".erow") ?? control.closest<HTMLElement>(".head") ?? control;
}

/**
 * Wires tooltips for every `[data-tip]` inside `card` (which must be positioned). Returns `hide` (for a redraw that
 * replaces the control) and `destroy`.
 */
export function attachTooltips(card: HTMLElement): { hide(): void; destroy(): void } {
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.setAttribute("aria-hidden", "true");
  tip.hidden = true;
  card.append(tip);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let shownFor: HTMLElement | null = null;
  /** Where the last press was: after a click the list redraws under the pointer, so no tooltip until it moves away. */
  let pressAt: { x: number; y: number } | null = null;

  const relBox = (node: HTMLElement, origin: DOMRect): Box => {
    const r = node.getBoundingClientRect();
    return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
  };
  function show(control: HTMLElement): void {
    clearTimeout(timer);
    const words = control.dataset.tip;
    if (!words || !control.isConnected || (control as HTMLButtonElement).disabled) return hide();
    shownFor = control;
    tip.textContent = words;
    tip.hidden = false;
    const origin = card.getBoundingClientRect();
    const at = tipPosition(relBox(control, origin), relBox(avoidOf(control), origin), { width: tip.offsetWidth, height: tip.offsetHeight }, origin.width);
    tip.style.left = `${at.left}px`;
    tip.style.top = `${at.top}px`;
    tip.dataset.side = at.side;
  }
  function hide(): void {
    clearTimeout(timer);
    shownFor = null;
    tip.hidden = true;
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
  card.addEventListener("focusin", focusIn);
  card.addEventListener("focusout", focusOut);
  card.addEventListener("keydown", key, true);
  return {
    hide,
    destroy: () => {
      hide();
      card.removeEventListener("pointerover", over);
      card.removeEventListener("pointerout", out);
      card.removeEventListener("pointerdown", press, true);
      card.removeEventListener("pointermove", moved);
      card.removeEventListener("scroll", hide, true);
      card.removeEventListener("focusin", focusIn);
      card.removeEventListener("focusout", focusOut);
      card.removeEventListener("keydown", key, true);
      tip.remove();
    },
  };
}
