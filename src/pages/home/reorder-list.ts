// Reordering the videos of a session by drag (step 3, issue #80). The card's move list, reused, not copied: its
// threshold and timings (`editCardSettings`), and its pure maths for where a lifted row lands and how far the
// others slide (`liftedIndex`, `slotOffsets`, `clampShift` in src/features/panel/edit-view.ts). The row lifts,
// follows the pointer 1:1 (its `translate` only), the rows it passes slide aside, and on release it settles into
// its slot with the same short spring before the new order is saved. Escape puts it back.
import { editCardSettings } from "../../features/panel/content";
import { clampShift, isDrag, liftedIndex, slotOffsets } from "../../features/panel/edit-view";

/** Presses that start here are left to the control itself. */
const NOT_A_HANDLE = "input, textarea, select, button:not([data-drag-ok]), a";

export interface Reorderable {
  /** The rows, in order. */
  rows(): HTMLElement[];
  /** A row was dropped at another place (called after the settle). */
  onMove(from: number, to: number): void;
  /** A press that never became a drag. */
  onClick?(row: HTMLElement): void;
}

/** True while a row is being dragged (redraws wait). */
export let reorderInProgress = false;

export function reorderList(list: HTMLElement, spec: Reorderable): void {
  list.addEventListener("dragstart", (e) => e.preventDefault());
  list.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !(e.target instanceof Element) || e.target.closest(NOT_A_HANDLE)) return;
    const rows = spec.rows();
    const item = e.target.closest<HTMLElement>("[data-place]");
    if (!item || !rows.includes(item)) return;
    const from = rows.indexOf(item);
    const startY = e.clientY;
    const startX = e.clientX;
    let dragged = false;
    let to = from;
    let tops: number[] = [];
    let heights: number[] = [];
    let frame = 0;
    let lastY = startY;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const paint = (): void => {
      frame = 0;
      const first = tops[0];
      const lastBottom = tops[tops.length - 1] + heights[heights.length - 1];
      const shift = clampShift(lastY - startY, tops[from], heights[from], first, lastBottom);
      item.style.translate = `0 ${shift}px`;
      to = liftedIndex(tops, heights, from, shift);
      const offsets = slotOffsets(tops, heights, from, to);
      rows.forEach((row, i) => {
        if (i !== from) row.style.translate = offsets[i] ? `0 ${offsets[i]}px` : "";
      });
    };
    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      lastY = ev.clientY;
      if (!dragged) {
        if (!isDrag(ev.clientX - startX, lastY - startY, editCardSettings.dragThresholdPx)) return;
        dragged = true;
        reorderInProgress = true;
        // Measured once, when the drag starts (as on the card).
        tops = rows.map((r) => r.offsetTop);
        heights = rows.map((r) => r.offsetHeight);
        list.classList.add("is-reordering");
        if (calm) list.classList.add("is-calm");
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
    const finish = (cancelled: boolean): void => {
      cleanup();
      if (!dragged) {
        if (!cancelled) spec.onClick?.(item);
        return;
      }
      window.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
      const target = cancelled ? from : to;
      const offset = slotOffsets(tops, heights, from, target)[from];
      item.classList.remove("is-lifted");
      item.classList.add("is-settling");
      let ended = false;
      const end = (): void => {
        if (ended) return;
        ended = true;
        for (const row of rows) row.style.translate = "";
        item.classList.remove("is-settling");
        list.classList.remove("is-reordering", "is-calm");
        reorderInProgress = false;
        if (target !== from) spec.onMove(from, target);
      };
      requestAnimationFrame(() => {
        item.style.translate = `0 ${offset}px`;
        if (calm) end();
      });
      item.addEventListener("transitionend", (t) => t.propertyName === "translate" && end(), { once: true });
      setTimeout(end, editCardSettings.drag.settleMs + 60);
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
  });
}
