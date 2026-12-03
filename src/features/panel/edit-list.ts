// The edit list on the card (docs/design/move-list.png, simplified by Rachel on 2026-12-03): one row per step of
// "my version": a six-dot handle (a hint only), the name, small tags, how long it plays (mono), a speed chip shown only
// when the speed is not 1× or the row is hovered or focused, and "⋯" (Duplicate, Remove). A click anywhere on the row
// plays that move; press and move more than a few pixels drags it (anywhere on the row, not only the handle).
// Keyboard: Tab to a row, Enter plays it, Alt+↑ / Alt+↓ moves it. Menus float over the list, so nothing in it shifts.
// A pure view: it draws EditListView and reports EditActions.
// Decisions (tags, states, click or drag, where a drag lands) are in edit-view.ts; words in content.ts.
import { editSettings } from "../edit";
import { editCardSettings, editContent } from "./content";
import { altArrowMove, autoScrollStep, clampShift, editSignature, isDrag, liftedIndex, menuAction, pressOutcome, rowMenu, slotOffsets, speedChip, type EditAction, type EditListView, type EditRowView } from "./edit-view";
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
  /** True while a row's menu or speed choice is open. */
  hasOpenRow(): boolean;
  /** The layer the menu and the speed choice float in; put it in the list's (positioned) container. */
  layer: HTMLDivElement;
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

/** Six small dots: the drag grip. Decorative; the button carries the label. Also used by My Week on the home page. */
export function gripDots(): SVGSVGElement {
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
  /** The step whose grip should get focus back after the list is rebuilt (a keyboard move). */
  let refocus: { id: string; part: string } | null = null;

  function rowItem(row: EditRowView): HTMLLIElement {
    const item = el("li", "erow");
    item.dataset.id = row.id;
    item.dataset.state = row.state;
    const line = el("div", "erow-line");
    // The six dots only say "this can be dragged"; the whole row drags, so the handle is not a control of its own.
    const grip = el("span", "grip");
    grip.setAttribute("aria-hidden", "true");
    grip.append(gripDots());

    // Name, tags and length: one button. A click (or Enter) plays this move now; a removed move cannot be played.
    const main = button("row erow-main", "", editContent.playLabel(row.name, row.time, row.removed, row.index + 1, rows.length));
    main.dataset.part = "main";
    main.dataset.state = row.state === "removed" ? "todo" : row.state;
    main.setAttribute("aria-description", editContent.rowHint);
    // Stays focusable when removed (aria-disabled, not disabled), so it can still be moved with Alt+arrows.
    if (row.removed) main.setAttribute("aria-disabled", "true");
    if (row.state === "current") main.setAttribute("aria-current", "true");
    const tags = el("span", "tags");
    for (const tag of row.tags) {
      // The speed has its own chip; the other tags (talk, copy) stay.
      if (tag === editContent.speed(row.speed)) continue;
      const t = el("span", "tag", tag);
      if (tag === editContent.talkTag) t.title = editContent.talkTagLabel;
      tags.append(t);
    }
    main.append(el("span", "row-name", row.name), tags, el("span", "row-time", row.time));
    main.addEventListener("keydown", (event) => {
      const to = altArrowMove(event, row.index, rows.length);
      if (to === null) {
        // Alt+arrow at the top or bottom: still ours, so YouTube does not also act on it.
        if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      refocus = { id: row.id, part: "main" };
      say(editContent.movedTo(row.name, to + 1, rows.length));
      onEdit({ type: "move", id: row.id, to });
    });

    const chipText = speedChip(row.speed);
    const chip = button("speed-chip", chipText, editContent.speedChipLabel(row.name, chipText));
    chip.dataset.part = "speed-chip";
    chip.dataset.changed = String(row.speed !== editSettings.defaultSpeed);
    chip.disabled = row.removed;
    chip.setAttribute("aria-haspopup", "dialog");
    chip.setAttribute("aria-expanded", String(open?.id === row.id && open.kind === "speed"));
    chip.addEventListener("click", (event) => {
      releaseFocus(event);
      toggle({ id: row.id, kind: "speed" }, event.detail === 0);
    });

    const more = button("row-more", editContent.menuButton, editContent.menuLabel(row.name));
    more.dataset.part = "menu";
    more.setAttribute("aria-haspopup", "menu");
    more.setAttribute("aria-expanded", String(open?.id === row.id && open.kind === "menu"));
    more.addEventListener("click", (event) => {
      releaseFocus(event);
      toggle({ id: row.id, kind: "menu" }, event.detail === 0);
    });

    line.append(grip, main, chip, more);
    item.append(line);
    // A press anywhere on the row but the chip and ⋯: a click plays it, a drag moves it (decided on release).
    item.addEventListener("pointerdown", (event) => startPress(event, row, item));
    // Enter or Space on the row's button (a keyboard click: detail 0). Mouse clicks are handled on release.
    main.addEventListener("click", (event) => {
      if (event.detail !== 0) return;
      if (!row.removed) onEdit({ type: "play", id: row.id });
    });
    item.classList.toggle("is-open", open?.id === row.id);
    return item;
  }

  // --- The ⋯ menu and the speed choice: one of each, floating in `layer`, anchored to their row's button. ---
  const layer = el("div", "elist-layer");
  const menu = el("div", "row-menu");
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  const pop = el("div", "speed-pop");
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", editContent.speedLabel);
  pop.hidden = true;
  layer.append(menu, pop);
  /** Which row's menu or speed choice is open. */
  let open: { id: string; kind: "menu" | "speed" } | null = null;

  function rowOf(id: string): EditRowView | undefined {
    return rows.find((r) => r.id === id);
  }
  function anchorOf(id: string, kind: "menu" | "speed"): HTMLElement | null {
    const item = items.find((it) => it.dataset.id === id);
    return item?.querySelector<HTMLElement>(kind === "menu" ? ".row-more" : ".speed-chip") ?? null;
  }
  /** Places `box` under its button, right edges lined up, or above it when there is no room under. */
  function place(box: HTMLElement, anchor: HTMLElement): void {
    const host = layer.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const height = box.offsetHeight;
    const below = at.bottom - host.top + editCardSettings.popGapPx;
    // Room under the button inside the list's box (the card clips anything past it).
    const room = host.bottom - at.bottom;
    const top = room < height + editCardSettings.popGapPx && at.top - host.top > height ? at.top - host.top - height - editCardSettings.popGapPx : below;
    box.style.top = `${Math.round(top)}px`;
    box.style.right = `${Math.round(host.right - at.right)}px`;
  }
  function close(focusBack = false): void {
    const was = open;
    open = null;
    menu.hidden = true;
    pop.hidden = true;
    for (const it of items) {
      it.classList.remove("is-open");
      it.querySelector(".row-more")?.setAttribute("aria-expanded", "false");
      it.querySelector(".speed-chip")?.setAttribute("aria-expanded", "false");
    }
    if (focusBack && was) anchorOf(was.id, was.kind)?.focus({ preventScroll: true });
    onLayout();
  }
  function toggle(next: { id: string; kind: "menu" | "speed" }, byKeyboard: boolean): void {
    if (open && open.id === next.id && open.kind === next.kind) return close(byKeyboard);
    open = next;
    draw(byKeyboard);
  }
  /** Draws what is open (after a click, or after the list was rebuilt under it). */
  function draw(focusFirst: boolean): void {
    if (!open) return;
    const row = rowOf(open.id);
    const anchor = anchorOf(open.id, open.kind);
    if (!row || !anchor || (open.kind === "speed" && row.removed)) return close();
    for (const it of items) it.classList.toggle("is-open", it.dataset.id === open.id);
    anchor.setAttribute("aria-expanded", "true");
    if (open.kind === "menu") {
      pop.hidden = true;
      menu.replaceChildren(
        ...rowMenu(row).map((entry) => {
          const b = button("menu-item", entry.label);
          b.setAttribute("role", "menuitem");
          b.dataset.kind = entry.kind;
          b.disabled = entry.disabled;
          return b;
        }),
      );
      menu.hidden = false;
      place(menu, anchor);
      if (focusFirst) menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    } else {
      menu.hidden = true;
      fillSpeed(row);
      pop.hidden = false;
      place(pop, anchor);
      if (focusFirst) pop.querySelector<HTMLElement>(".speed-range")?.focus({ preventScroll: true });
    }
    onLayout();
  }

  menu.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.menu-item") : null;
    if (!b || b.disabled || !open) return;
    releaseFocus(event);
    const row = rowOf(open.id);
    if (!row) return close();
    const kind = b.dataset.kind as Parameters<typeof menuAction>[0];
    close(event.detail === 0);
    onEdit(menuAction(kind, row.id));
  });

  // The speed choice: three quick values, a slider in the speed step, and the value while adjusting.
  const presets = el("div", "speed-presets");
  const presetBtns = editContent.speedPresets.map((speed) => {
    const b = button("speed-preset", editContent.speed(speed));
    b.dataset.speed = String(speed);
    return b;
  });
  presets.append(...presetBtns);
  const range = el("input", "speed-range");
  range.type = "range";
  range.min = String(editSettings.minSpeed);
  range.max = String(editSettings.maxSpeed);
  range.step = String(editSettings.speedStep);
  range.dataset.part = "speed";
  range.setAttribute("aria-label", editContent.speedLabel);
  const value = el("span", "speed-value");
  value.setAttribute("aria-hidden", "true");
  const sliderRow = el("div", "speed-slider-row");
  sliderRow.append(range, value);
  pop.append(presets, sliderRow);
  /** The speed shown in the choice now (keys step from here, so fast presses do not wait for a redraw). */
  let shownSpeed = 1;
  function paint(speed: number): void {
    const view = speedSliderView(speed);
    shownSpeed = view.speed;
    range.value = String(view.speed);
    range.setAttribute("aria-valuetext", view.text);
    value.textContent = view.text;
    for (const b of presetBtns) b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === view.speed));
  }
  function fillSpeed(row: EditRowView): void {
    paint(row.speed);
  }
  function setSpeedTo(speed: number): void {
    const row = open ? rowOf(open.id) : undefined;
    if (!row || speed === row.speed) return;
    say(editContent.speedSet(row.name, speedSliderView(speed).text));
    onEdit({ type: "speed", id: row.id, speed });
  }
  presets.addEventListener("click", (event) => {
    const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.speed-preset") : null;
    if (!b) return;
    releaseFocus(event);
    paint(Number(b.dataset.speed));
    setSpeedTo(shownSpeed);
  });
  range.addEventListener("input", () => paint(speedFromSlider(Number(range.value))));
  range.addEventListener("change", () => {
    paint(speedFromSlider(Number(range.value)));
    setSpeedTo(shownSpeed);
  });
  range.addEventListener("keydown", (event) => {
    const speed = speedAfterKey(shownSpeed, event.key);
    if (speed === null) return;
    // These keys are ours: YouTube must not also seek or change the volume.
    event.preventDefault();
    event.stopPropagation();
    paint(speed);
    setSpeedTo(speed);
  });

  // Escape closes, and focus goes back to the button that opened it. Keys inside never reach YouTube.
  for (const box of [menu, pop]) {
    box.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(true);
        return;
      }
      if (box === menu && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        event.stopPropagation();
        const all = [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
        const at = all.indexOf(event.target as HTMLButtonElement);
        all[(at + (event.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
      }
    });
  }
  // A press anywhere else closes it; so does scrolling the list (it would leave the menu behind).
  const outside = (event: Event): void => {
    if (!open) return;
    const path = event.composedPath();
    if (path.includes(menu) || path.includes(pop)) return;
    if (path.some((n) => n instanceof HTMLElement && (n.classList.contains("row-more") || n.classList.contains("speed-chip")))) return;
    close();
  };
  document.addEventListener("pointerdown", outside, true);
  list.addEventListener("scroll", () => {
    if (open) close();
  });

  // --- Press, click or drag. Listeners sit on the window in the capture phase: the card's host stops pointerup
  // from bubbling out of the card (so YouTube does not see it), and a capture listener on the window runs before that.
  /** The press in progress, if any. */
  let press: { cleanup: () => void } | null = null;
  /** True while a row is being dragged: list rebuilds wait until the drop, so the dragged row is not replaced. */
  let dragging = false;
  let pendingView: EditListView | null = null;

  const feel = editCardSettings.drag;
  list.style.setProperty("--lift-ms", `${feel.liftMs}ms`);
  list.style.setProperty("--lift-scale", String(feel.liftScale));
  list.style.setProperty("--lift-tilt", `${feel.liftTiltDeg}deg`);
  list.style.setProperty("--slide-ms", `${feel.slideMs}ms`);
  list.style.setProperty("--slide-ease", feel.slideEase);
  list.style.setProperty("--settle-ms", `${feel.settleMs}ms`);
  list.style.setProperty("--settle-ease", feel.settleEase);
  const reducedMotion = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const setY = (it: HTMLElement, y: number): void => {
    if (y === 0) it.style.removeProperty("translate");
    else it.style.setProperty("translate", `0 ${y}px`);
  };

  /**
   * A press on a row. Moving more than a few pixels lifts it: from then on the row follows the pointer 1:1 (only its
   * `translate` changes, once per frame), the rows it passes slide out of the way, and on release it settles into its
   * slot with a short spring before the new order is saved. Positions are measured once, when the drag starts, so no
   * frame reads layout. Without movement the press is a click and plays the move.
   */
  function startPress(event: PointerEvent, row: EditRowView, item: HTMLLIElement): void {
    if (event.button !== 0 || !event.isPrimary || press) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(".speed-chip, .row-more")) return;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const from = row.index;
    let lastY = startY;
    let dragged = false;
    let settling = false;
    let to = from;
    let frame = 0;
    // Measured once when the drag starts (content coordinates: scroll included).
    let tops: number[] = [];
    let heights: number[] = [];
    let listTop = 0;
    let listBottom = 0;
    let startScroll = 0;
    let shown: number[] = [];

    /** One frame: auto-scroll near an edge, move the lifted row, slide the others. Writes only transforms. */
    const tick = (): void => {
      frame = 0;
      if (!dragged || settling) return;
      const step = autoScrollStep(lastY, listTop, listBottom, editCardSettings.dragScrollEdgePx, editCardSettings.dragScrollStepPx);
      if (step !== 0) list.scrollTop += step;
      const delta = lastY - startY + (list.scrollTop - startScroll);
      const shift = clampShift(delta, tops[from], heights[from], tops[0], tops[tops.length - 1] + heights[heights.length - 1]);
      setY(item, shift);
      to = liftedIndex(tops, heights, from, shift);
      const offsets = slotOffsets(tops, heights, from, to);
      items.forEach((it, i) => {
        if (i === from || shown[i] === offsets[i]) return;
        shown[i] = offsets[i];
        setY(it, offsets[i]);
      });
      frame = requestAnimationFrame(tick);
    };
    const begin = (): void => {
      dragged = true;
      dragging = true;
      if (open) close();
      const box = list.getBoundingClientRect();
      listTop = box.top;
      listBottom = box.bottom;
      startScroll = list.scrollTop;
      const rects = items.map((it) => it.getBoundingClientRect());
      tops = rects.map((r) => r.top - box.top + startScroll);
      heights = rects.map((r) => r.height);
      shown = items.map(() => 0);
      list.classList.add("is-dragging");
      list.classList.toggle("is-calm", reducedMotion());
      item.classList.add("is-dragging");
      // From here the row keeps the pointer even outside the card or the window.
      try {
        item.setPointerCapture(pointerId);
      } catch {
        // The pointer is already gone (released between events): the up listener ends the press.
      }
      frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== pointerId) return;
      lastY = e.clientY;
      if (!dragged) {
        if (!isDrag(e.clientX - startX, e.clientY - startY, editCardSettings.dragThresholdPx)) return;
        begin();
      }
      e.preventDefault();
      if (!frame && !settling) frame = requestAnimationFrame(tick);
    };
    /** The lifted row glides to `offset` (its slot, or home), the shadow fades, then `done` runs. */
    const settle = (offset: number, done: () => void): void => {
      settling = true;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      const calm = reducedMotion();
      item.classList.add("is-settling");
      item.classList.remove("is-dragging");
      setY(item, offset);
      if (calm) return done();
      let finished = false;
      const end = (): void => {
        if (finished) return;
        finished = true;
        done();
      };
      item.addEventListener("transitionend", (e) => {
        if (e.target === item && e.propertyName === "translate") end();
      });
      // The spring's own end, in case no transition runs (the row was already in its slot).
      setTimeout(end, feel.settleMs + 60);
    };
    const finish = (cancelled: boolean, e?: Event): void => {
      if (settling) return;
      const outcome = pressOutcome({ dragged, cancelled, from, to, removed: row.removed });
      const commit = (): void => {
        cleanup();
        // A view that came in during the drag is drawn first; the edit below then draws the newer one over it.
        if (pendingView) {
          const view = pendingView;
          pendingView = null;
          update(view);
        }
        // A mouse press never leaves focus on the row (Space must keep reaching the video).
        if (e instanceof MouseEvent) releaseFocus(e);
        else if (dragged) item.querySelector<HTMLElement>(".erow-main")?.blur();
        if (outcome.kind === "play") {
          onEdit({ type: "play", id: row.id });
        } else if (outcome.kind === "move") {
          say(editContent.movedTo(row.name, outcome.to + 1, rows.length));
          onEdit({ type: "move", id: row.id, to: outcome.to });
        }
      };
      if (!dragged) return commit();
      stopListening();
      if (outcome.kind === "move") return settle(slotOffsets(tops, heights, from, outcome.to)[from], commit);
      // Put back: every row slides home.
      items.forEach((it, i) => {
        if (i !== from) setY(it, 0);
      });
      settle(0, commit);
    };
    const up = (e: PointerEvent): void => {
      if (e.pointerId === pointerId) finish(false, e);
    };
    // The browser took the pointer (a system gesture, a native drag): put the row back.
    const cancel = (e: PointerEvent): void => {
      if (e.pointerId === pointerId) finish(true);
    };
    const lost = (): void => {
      // Capture lost without a release (the row left the page): treat as cancelled.
      if (press && dragged) finish(true);
    };
    const escape = (e: KeyboardEvent): void => {
      if (e.key !== "Escape" || !dragged) return;
      e.preventDefault();
      e.stopPropagation();
      finish(true);
    };
    // A drag must never also click: the click after a drag's release is swallowed once.
    const swallowClick = (e: MouseEvent): void => {
      e.preventDefault();
      e.stopPropagation();
    };
    let listening = true;
    const stopListening = (): void => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("keydown", escape, true);
      item.removeEventListener("lostpointercapture", lost);
      if (dragged) {
        window.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallowClick, true), 0);
      }
    };
    const cleanup = (): void => {
      stopListening();
      press = null;
      dragging = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      list.classList.remove("is-dragging", "is-calm");
      item.classList.remove("is-dragging", "is-settling");
      for (const it of items) it.style.removeProperty("translate");
    };
    press = { cleanup };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("keydown", escape, true);
    item.addEventListener("lostpointercapture", lost);
  }
  // Nothing on the list may start the browser's own drag (it would take the pointer and cancel ours).
  list.addEventListener("dragstart", (event) => event.preventDefault());

  function rebuild(): void {
    // Keep the list's scroll and the focused control across the rebuild.
    const scroll = list.scrollTop;
    const active = (list.getRootNode() as ShadowRoot | Document).activeElement as HTMLElement | null;
    const focusedItem = active?.closest<HTMLElement>("li.erow");
    const keep = refocus ?? (focusedItem && active?.dataset.part ? { id: focusedItem.dataset.id ?? "", part: active.dataset.part } : null);
    refocus = null;
    items = rows.map(rowItem);
    list.replaceChildren(...items);
    list.scrollTop = scroll;
    if (keep) {
      const item = items.find((it) => it.dataset.id === keep.id);
      const target = item?.querySelector<HTMLElement>(`[data-part="${keep.part}"]`) ?? item?.querySelector<HTMLElement>(".erow-main");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    }
    // The menu or speed choice stays open over the rebuilt row (a speed change redraws the row).
    if (open) draw(false);
  }

  function update(view: EditListView): void {
    // Mid-drag the rows are not replaced (the dragged one would vanish); the newest view is drawn at the drop.
    if (dragging) {
      pendingView = view;
      return;
    }
    rows = view.rows;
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
    close();
    onEdit({ type: "reset" });
  });

  return {
    list,
    note,
    reset,
    update,
    currentRow: () => items.find((it) => it.dataset.state === "current") ?? null,
    hasOpenRow: () => open !== null,
    layer,
    destroy: () => {
      press?.cleanup();
      document.removeEventListener("pointerdown", outside, true);
    },
  };
}
