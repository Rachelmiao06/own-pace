// The edit list on the card: a clean vertical list, one row per step of "my version". Each row has a drag grip on
// the left, a stick figure, the name, small tags and the time; clicking the row opens its settings (a speed slider,
// "+" copy, remove or put back, play from here). A pure view: it draws EditListView and reports EditActions.
// Decisions (tags, states, where a drag lands) are in edit-view.ts; words in content.ts.
import { editSettings } from "../edit";
import { editCardSettings, editContent } from "./content";
import { dropIndex, editSignature, keyboardMove, type EditAction, type EditListView, type EditRowView } from "./edit-view";
import { createFigure, setPose } from "./figures";
import { speedAfterKey, speedFromSlider, speedSliderView } from "./speed-view";

export interface EditListHandle {
  /** The <ol>; put it on the card where the move list goes. */
  list: HTMLOListElement;
  /** The quiet note and the "Reset to original" button, under the list. */
  note: HTMLParagraphElement;
  reset: HTMLButtonElement;
  update(view: EditListView): void;
  /** The row of the part playing now, for scrolling it into view. */
  currentRow(): HTMLElement | null;
  /** True while a row's settings are open (the card then gives the list more room). */
  hasOpenRow(): boolean;
  destroy(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  // textContent only: move names come from the page.
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, label?: string): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  return b;
}

/** Six small dots: the drag grip. Decorative; the button carries the label. */
function gripDots(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 10 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const cx of [3, 7]) {
    for (const cy of [3, 8, 13]) {
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("cx", String(cx));
      dot.setAttribute("cy", String(cy));
      dot.setAttribute("r", "1.3");
      svg.append(dot);
    }
  }
  return svg;
}

/**
 * Builds the edit list. `onEdit` gets every change; `say` reads a short line out to screen readers.
 * `releaseFocus` gives focus back to the page after a mouse click (so Space keeps reaching the video).
 */
export function createEditList(
  onEdit: (action: EditAction) => void,
  say: (text: string) => void,
  releaseFocus: (event: MouseEvent) => void,
  onLayout: () => void,
): EditListHandle {
  const list = el("ol", "list elist");
  list.setAttribute("aria-label", editContent.listLabel);
  const note = el("p", "edit-note");
  note.setAttribute("role", "status");
  const reset = button("link reset-btn", editContent.reset, editContent.resetLabel);

  let rows: EditRowView[] = [];
  let items: HTMLLIElement[] = [];
  let signature = "";
  let openId: string | null = null;
  /** The step whose grip should get focus back after the list is rebuilt (a keyboard move). */
  let refocus: { id: string; part: string } | null = null;

  function rowItem(row: EditRowView): HTMLLIElement {
    const item = el("li", "erow");
    item.dataset.id = row.id;
    item.dataset.state = row.state;
    const line = el("div", "erow-line");
    const grip = button("grip", "", editContent.gripLabel(row.name, row.index + 1, rows.length));
    grip.dataset.part = "grip";
    grip.append(gripDots());

    const main = button("row erow-main", "", editContent.rowLabel(row.name, row.time, row.removed));
    main.dataset.part = "main";
    main.dataset.state = row.state === "removed" ? "todo" : row.state;
    main.setAttribute("aria-expanded", String(openId === row.id));
    const fig = createFigure("row-figure");
    setPose(fig, row.pose);
    const tags = el("span", "tags");
    for (const tag of row.tags) {
      const t = el("span", "tag", tag);
      if (tag === editContent.talkTag) t.title = editContent.talkTagLabel;
      tags.append(t);
    }
    const check = el("span", "row-check", "✓");
    check.setAttribute("aria-hidden", "true");
    main.append(fig, el("span", "row-name", row.name), tags, el("span", "row-time", row.time), check);
    line.append(grip, main);

    // The row's settings, shown when it is open.
    const panel = el("div", "erow-panel");
    panel.hidden = openId !== row.id;
    const speeds = speedControl(row);
    const actions = el("div", "erow-actions");
    const copy = button("link", editContent.copy, editContent.copyLabel(row.name));
    copy.dataset.part = "copy";
    copy.addEventListener("click", (event) => {
      releaseFocus(event);
      onEdit({ type: "copy", id: row.id });
    });
    const [removeText, removeLabel, removeType] = row.removed
      ? [editContent.putBack, editContent.putBackLabel(row.name), "restore" as const]
      : row.isCopy
        ? [editContent.deleteCopy, editContent.deleteCopyLabel(row.name), "deleteCopy" as const]
        : [editContent.remove, editContent.removeLabel(row.name), "remove" as const];
    const remove = button("link", removeText, removeLabel);
    remove.dataset.part = "remove";
    remove.addEventListener("click", (event) => {
      releaseFocus(event);
      if (removeType === "deleteCopy") openId = null;
      onEdit({ type: removeType, id: row.id });
    });
    actions.append(copy, remove);
    if (!row.removed) {
      const play = button("link", editContent.playFrom, editContent.playFromLabel(row.name));
      play.dataset.part = "play";
      play.addEventListener("click", (event) => {
        releaseFocus(event);
        onEdit({ type: "play", id: row.id });
      });
      actions.append(play);
    }
    panel.append(speeds, actions);
    item.append(line, panel);

    main.addEventListener("click", (event) => {
      releaseFocus(event);
      openId = openId === row.id ? null : row.id;
      for (const other of items) {
        const isOpen = other.dataset.id === openId;
        other.classList.toggle("is-open", isOpen);
        other.querySelector(".erow-main")?.setAttribute("aria-expanded", String(isOpen));
        const p = other.querySelector<HTMLElement>(".erow-panel");
        if (p) p.hidden = !isOpen;
      }
      onLayout();
    });
    grip.addEventListener("keydown", (event) => {
      const delta = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      if (delta === 0) return;
      // Arrow keys on the grip are ours: YouTube must not also change the volume or seek.
      event.preventDefault();
      event.stopPropagation();
      const to = keyboardMove(row.index, delta, rows.length);
      if (to === null) return;
      refocus = { id: row.id, part: "grip" };
      say(editContent.movedTo(row.name, to + 1, rows.length));
      onEdit({ type: "move", id: row.id, to });
    });
    grip.addEventListener("pointerdown", (event) => startDrag(event, row, item));
    item.classList.toggle("is-open", openId === row.id);
    return item;
  }

  /**
   * The speed slider for one row: the slider, the value ("0.85×") and a small "Reset to 1×" link when it is not 1×.
   * While dragging only the value text changes (a rebuild would drop the thumb under the pointer); the speed is
   * reported when the drag ends. Arrow keys, Home and End are reported at once.
   */
  function speedControl(row: EditRowView): HTMLDivElement {
    const box = el("div", "erow-speed");
    const shown = speedSliderView(row.speed);
    const range = el("input", "speed-range");
    range.type = "range";
    range.min = String(editSettings.minSpeed);
    range.max = String(editSettings.maxSpeed);
    range.step = String(editCardSettings.speedSliderStep);
    range.value = String(shown.speed);
    range.dataset.part = "speed";
    range.setAttribute("aria-label", editContent.speedLabel);
    range.setAttribute("aria-valuetext", shown.text);
    const value = el("span", "speed-value", shown.text);
    value.setAttribute("aria-hidden", "true");
    const reset = button("link speed-reset", editContent.speedReset, editContent.speedResetLabel(row.name));
    reset.dataset.part = "speed-reset";
    reset.hidden = !shown.showReset;

    // What the slider shows now; keys step from here, so fast presses do not wait for the list to redraw.
    let current = shown.speed;
    const paint = (speed: number): void => {
      const view = speedSliderView(speed);
      current = view.speed;
      range.value = String(view.speed);
      range.setAttribute("aria-valuetext", view.text);
      value.textContent = view.text;
      reset.hidden = !view.showReset;
    };
    /** Reports a new speed; `focusPart` gets focus back after the list redraws (keyboard use), null for none. */
    let reported = shown.speed;
    const report = (speed: number, focusPart: string | null): void => {
      if (speed === reported) return;
      reported = speed;
      if (focusPart !== null) refocus = { id: row.id, part: focusPart };
      onEdit({ type: "speed", id: row.id, speed });
    };

    let byPointer = false;
    range.addEventListener("pointerdown", () => {
      byPointer = true;
    });
    range.addEventListener("input", () => paint(speedFromSlider(Number(range.value))));
    range.addEventListener("change", () => {
      const speed = speedFromSlider(Number(range.value));
      paint(speed);
      if (byPointer) {
        // A mouse drag gives focus back to the page, so Space keeps reaching the video.
        byPointer = false;
        range.blur();
        report(speed, null);
        return;
      }
      report(speed, "speed");
    });
    range.addEventListener("keydown", (event) => {
      const speed = speedAfterKey(current, event.key);
      if (speed === null) return;
      // These keys are ours: YouTube must not also seek or change the volume, and the slider moves one speed step.
      event.preventDefault();
      event.stopPropagation();
      const changed = speed !== current;
      paint(speed);
      if (changed) say(editContent.speedSet(row.name, speedSliderView(speed).text));
      report(speed, "speed");
    });
    reset.addEventListener("click", (event) => {
      releaseFocus(event);
      paint(editSettings.defaultSpeed);
      if (event.detail === 0) say(editContent.speedSet(row.name, speedSliderView(editSettings.defaultSpeed).text));
      // With the link gone after the reset, a keyboard user's focus goes to the slider.
      report(editSettings.defaultSpeed, event.detail === 0 ? "speed" : null);
    });

    box.append(range, value, reset);
    return box;
  }

  /** Pointer drag by the grip: the row follows the pointer, a pink line shows where it lands. */
  function startDrag(event: PointerEvent, row: EditRowView, item: HTMLLIElement): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const grip = event.currentTarget as HTMLElement;
    grip.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startScroll = list.scrollTop;
    let to = row.index;
    item.classList.add("is-dragging");

    const middles = (): number[] =>
      items.map((it) => {
        const box = it.getBoundingClientRect();
        // The dragged row is shifted by its transform; use where it sits in the list.
        const shift = it === item ? Number(it.dataset.shift ?? 0) : 0;
        return box.top - shift + box.height / 2;
      });

    const move = (e: PointerEvent): void => {
      const box = list.getBoundingClientRect();
      if (e.clientY < box.top + editCardSettings.dragScrollEdgePx) list.scrollTop -= editCardSettings.dragScrollStepPx;
      else if (e.clientY > box.bottom - editCardSettings.dragScrollEdgePx) list.scrollTop += editCardSettings.dragScrollStepPx;
      const shift = e.clientY - startY + (list.scrollTop - startScroll);
      item.dataset.shift = String(shift);
      item.style.transform = `translateY(${shift}px)`;
      to = dropIndex(middles(), e.clientY, row.index);
      // The line goes above the row it lands before (or below the last).
      const others = items.filter((it) => it !== item);
      others.forEach((it, i) => {
        it.classList.toggle("drop-before", i === to);
        it.classList.toggle("drop-after", to === others.length && i === others.length - 1);
      });
    };
    const drop = (): void => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", drop);
      grip.removeEventListener("pointercancel", cancel);
      item.classList.remove("is-dragging");
      item.style.transform = "";
      delete item.dataset.shift;
      for (const it of items) it.classList.remove("drop-before", "drop-after");
      grip.blur();
      if (to !== row.index) {
        say(editContent.movedTo(row.name, to + 1, rows.length));
        onEdit({ type: "move", id: row.id, to });
      }
    };
    const cancel = (): void => {
      to = row.index;
      drop();
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", cancel);
  }

  function rebuild(): void {
    // Keep the list's scroll and the focused control across the rebuild.
    const scroll = list.scrollTop;
    const active = (list.getRootNode() as ShadowRoot | Document).activeElement as HTMLElement | null;
    const focusedItem = active?.closest<HTMLElement>("li.erow");
    const keep = refocus ?? (focusedItem && active?.dataset.part ? { id: focusedItem.dataset.id ?? "", part: active.dataset.part } : null);
    refocus = null;
    if (openId !== null && !rows.some((row) => row.id === openId)) openId = null;
    items = rows.map(rowItem);
    list.replaceChildren(...items);
    list.scrollTop = scroll;
    if (keep) {
      const item = items.find((it) => it.dataset.id === keep.id);
      const target = item?.querySelector<HTMLElement>(`[data-part="${keep.part}"]`) ?? item?.querySelector<HTMLElement>(".grip");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    }
  }

  function update(view: EditListView): void {
    rows = view.rows;
    list.classList.toggle("no-figures", !view.figures);
    const next = editSignature(rows) + `\n${rows.length}`;
    if (next !== signature) {
      signature = next;
      rebuild();
    } else {
      // Only the done / current state changed (the tick): update in place, never rebuild.
      rows.forEach((row, i) => {
        const item = items[i];
        if (!item || item.dataset.state === row.state) return;
        item.dataset.state = row.state;
        const main = item.querySelector<HTMLElement>(".erow-main");
        if (main) {
          main.dataset.state = row.state === "removed" ? "todo" : row.state;
          if (row.state === "current") main.setAttribute("aria-current", "true");
          else main.removeAttribute("aria-current");
        }
      });
    }
    note.textContent = view.note;
    note.hidden = view.note === "";
    reset.disabled = !view.changed;
  }

  // "Reset to original" acts at once; the card then offers Undo for a few seconds instead of asking first.
  reset.addEventListener("click", (event) => {
    releaseFocus(event);
    openId = null;
    onEdit({ type: "reset" });
  });

  return {
    list,
    note,
    reset,
    update,
    currentRow: () => items.find((it) => it.dataset.state === "current") ?? null,
    hasOpenRow: () => openId !== null,
    destroy: () => {},
  };
}
