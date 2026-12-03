// Dragging a session, an Unscheduled video or a day's session onto a day of the week strip. The feel is the card's
// move list (src/features/panel/edit-list.ts), reused, not copied: the same threshold (`isDrag`,
// `editCardSettings.dragThresholdPx`) and the same timings (`editCardSettings.drag`): the item lifts (scale, the
// shared `--op-shadow-lift` shadow), follows the pointer 1:1 through its `translate` only, the day under it opens
// up, and on release it settles with the same short spring, into the day or back home.
import { editCardSettings } from "../../features/panel/content";
import { isDrag } from "../../features/panel/edit-view";

export interface DragToDay {
  /** The day ("YYYY-MM-DD") it was dropped on. Called after the settle animation. */
  onDrop(day: string): void;
  /** A press that never became a drag (a click). */
  onClick?(): void;
}

/** Days are any element with `data-day`; while a drag is over one it gets `is-drop`. */
const DAY_SELECTOR = "[data-day]";
/** Presses that start here are left to the control itself (typing a name, a time, a button). */
const NOT_A_HANDLE = "input, textarea, select, button:not([data-drag-ok]), a, [contenteditable]";

const feel = editCardSettings.drag;
const calm = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The CSS variables the lift and settle read (the move list sets the same ones on its list). */
export function setDragFeel(root: HTMLElement): void {
  root.style.setProperty("--lift-ms", `${feel.liftMs}ms`);
  root.style.setProperty("--lift-scale", String(feel.liftScale));
  root.style.setProperty("--settle-ms", `${feel.settleMs}ms`);
  root.style.setProperty("--settle-ease", feel.settleEase);
  root.style.setProperty("--slide-ms", `${feel.slideMs}ms`);
  root.style.setProperty("--slide-ease", feel.slideEase);
}

/** True while any item is being dragged: redraws wait for the drop, so the lifted item is not replaced. */
export let dragInProgress = false;

/** Makes `item` draggable onto days. Returns a function that removes the listeners. */
export function dragToDay(item: HTMLElement, handlers: DragToDay): () => void {
  const down = (e: PointerEvent): void => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest(NOT_A_HANDLE))) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let dragged = false;
    let over: HTMLElement | null = null;
    let frame = 0;
    let lastX = startX;
    let lastY = startY;

    const dayAt = (x: number, y: number): HTMLElement | null => {
      const hit = document.elementFromPoint(x, y);
      return hit instanceof Element ? (hit.closest(DAY_SELECTOR) as HTMLElement | null) : null;
    };
    const paint = (): void => {
      frame = 0;
      item.style.translate = `${lastX - startX}px ${lastY - startY}px`;
      const day = dayAt(lastX, lastY);
      if (day !== over) {
        over?.classList.remove("is-drop");
        day?.classList.add("is-drop");
        over = day;
      }
    };
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      lastX = ev.clientX;
      lastY = ev.clientY;
      if (!dragged) {
        if (!isDrag(lastX - startX, lastY - startY, editCardSettings.dragThresholdPx)) return;
        dragged = true;
        dragInProgress = true;
        document.body.classList.add("is-dragging-to-day");
        if (calm()) document.body.classList.add("is-calm");
        item.classList.add("is-lifted");
      }
      ev.preventDefault();
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const cleanup = (): void => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("keydown", key, true);
      if (frame) cancelAnimationFrame(frame);
    };
    /** The lifted item glides to (dx, dy) (into the day, or home), the shadow fades, then `done` runs. */
    const settle = (dx: number, dy: number, done: () => void): void => {
      over?.classList.remove("is-drop");
      item.classList.remove("is-lifted");
      item.classList.add("is-settling");
      let ended = false;
      const end = (): void => {
        if (ended) return;
        ended = true;
        item.classList.remove("is-settling");
        item.style.translate = "";
        document.body.classList.remove("is-dragging-to-day", "is-calm");
        dragInProgress = false;
        done();
      };
      requestAnimationFrame(() => {
        item.style.translate = `${dx}px ${dy}px`;
        if (calm()) end();
      });
      item.addEventListener("transitionend", (t) => t.propertyName === "translate" && end());
      setTimeout(end, feel.settleMs + 60);
    };
    const finish = (cancelled: boolean): void => {
      cleanup();
      if (!dragged) {
        if (!cancelled) handlers.onClick?.();
        return;
      }
      // A drag must never also click: the click that follows the release is swallowed once.
      window.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
      const day = cancelled ? null : dayAt(lastX, lastY);
      const date = day?.dataset.day;
      if (!day || !date) return settle(0, 0, () => {});
      // Into the day: the item shrinks towards its middle as it lands.
      const target = day.getBoundingClientRect();
      const home = item.getBoundingClientRect();
      const current = item.style.translate.split(" ").map((v) => parseFloat(v) || 0);
      const dx = (current[0] ?? 0) + target.left + target.width / 2 - (home.left + home.width / 2);
      const dy = (current[1] ?? 0) + target.top + target.height / 2 - (home.top + home.height / 2);
      item.classList.add("is-landing");
      settle(dx, dy, () => {
        item.classList.remove("is-landing");
        handlers.onDrop(date);
      });
    };
    const up = (ev: PointerEvent): void => {
      if (ev.pointerId === e.pointerId) finish(false);
    };
    const cancel = (ev: PointerEvent): void => {
      if (ev.pointerId === e.pointerId) finish(true);
    };
    const key = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape" && dragged) {
        ev.preventDefault();
        finish(true);
      }
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("keydown", key, true);
  };
  item.addEventListener("pointerdown", down);
  // Nothing may start the browser's own drag (images, links): it would take the pointer and cancel ours.
  const native = (ev: DragEvent): void => ev.preventDefault();
  item.addEventListener("dragstart", native);
  return () => {
    item.removeEventListener("pointerdown", down);
    item.removeEventListener("dragstart", native);
  };
}
