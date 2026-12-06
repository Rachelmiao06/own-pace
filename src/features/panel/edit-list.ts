// The edit list on the card (docs/design/move-list.png; direct row controls, Rachel 2026-12-03, #96): one row per
// step of "my version" (docs/design/move-rows.png): a six-dot handle (a hint only), the name, a quiet "Copy" tag, how
// long it plays (mono), the speed chip (always shown, 1× too), + (a copy below) and − (skip; Restore on a skipped
// row, a copy is taken out). A click on the name
// plays that move; press and move more than a few pixels drags it (anywhere on the row but its controls). The controls
// never play or seek. Keyboard: Tab to a row, Enter plays it, Alt+↑ / Alt+↓ moves it; Tab on to each control. The
// speed choice floats over the list, so nothing in it shifts.
// A pure view: it draws EditListView and reports EditActions.
// Decisions (tags, states, click or drag, where a drag lands) are in edit-view.ts; words in content.ts.
import { editSettings } from "../edit";
import { cardSettings, editCardSettings, editContent, editMotion, tooltipContent } from "./content";
import { pressGuard } from "./press-guard";
import { shownTags, altArrowMove, autoScrollStep, scrollEdgeBand, clampShift, editSignature, grabLever, isDrag, liftedIndex, liftPose, pressOutcome, rowButtons, rowFeedback, slotOffsets, speedChip, type EditAction, type EditListView, type EditRowView, type PendingFeedback, type RowFeedbackKind } from "./edit-view";
import { setTip } from "./tooltip";
import { speedAfterKey, speedFromSlider, speedSliderView } from "./speed-view";
import { atRest, springEasing, stepSpring, type SpringState } from "./spring";

export interface EditListHandle {
  /** The <ol>; put it on the card where the move list goes. */
  list: HTMLOListElement;
  /** The quiet note and the "Reset to original" button, under the list. */
  note: HTMLParagraphElement;
  reset: HTMLButtonElement;
  update(view: EditListView): void;
  /** The row of the part playing now, for scrolling it into view. */
  currentRow(): HTMLElement | null;
  /** True while a row's speed choice is open. */
  hasOpenRow(): boolean;
  /** The layer the speed choice floats in; put it in the list's (positioned) container. */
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
/** The copy icon on a row (two stacked squares): "Duplicate move". Drawn in the text colour. */
function copyIcon(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("copy-icon");
  for (const [x, y] of [[5.5, 5.5], [2.5, 2.5]]) {
    const r = document.createElementNS(ns, "rect");
    r.setAttribute("x", String(x));
    r.setAttribute("y", String(y));
    r.setAttribute("width", "8");
    r.setAttribute("height", "8");
    r.setAttribute("rx", "1.6");
    svg.append(r);
  }
  return svg;
}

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
  /** What the user just did on a row (+, −, a drop), shown on that row at the next redraw (rowFeedback). */
  let pending: PendingFeedback | null = null;
  // A guard per row and button, kept here (eval F3): the rows are redrawn after each change, so a double press on
  // Duplicate or Skip would otherwise reach the redrawn button and make two copies, or skip and restore.
  const guards = new Map<string, (event: MouseEvent) => boolean>();
  const acceptPress = (key: string, event: MouseEvent): boolean => {
    let accept = guards.get(key);
    if (!accept) guards.set(key, (accept = pressGuard(cardSettings.repeatPressMs)));
    return accept(event);
  };

  function rowItem(row: EditRowView): HTMLLIElement {
    const item = el("li", "erow");
    item.dataset.id = row.id;
    item.dataset.state = row.state;
    // Entering Edit moves, each row's grip and ⋯ come in a moment after the one above (panel-v2.css).
    item.style.setProperty("--i", String(Math.min(row.index, editMotion.staggerRows)));
    const line = el("div", "erow-line");
    // The six dots only say "this can be dragged"; the whole row drags, so the handle is not a control of its own.
    const grip = el("span", "grip");
    grip.setAttribute("aria-hidden", "true");
    grip.append(gripDots());
    setTip(grip, tooltipContent.grip);

    // Name, tags and length: one button. A click (or Enter) plays this move now; a removed move cannot be played.
    const main = button("row erow-main", "", editContent.playLabel(row.name, row.time, row.removed, row.index + 1, rows.length));
    main.dataset.part = "main";
    main.dataset.state = row.state === "removed" ? "todo" : row.state;
    main.setAttribute("aria-description", editContent.rowHint);
    // Stays focusable when removed (aria-disabled, not disabled), so it can still be moved with Alt+arrows.
    if (row.removed) main.setAttribute("aria-disabled", "true");
    if (row.state === "current") main.setAttribute("aria-current", "true");
    const tags = el("span", "tags");
    for (const tag of shownTags(row.name, row.tags)) {
      // A changed speed shows as a tag on the row ("1.5×"); the chip that changes it sits behind ⋯.
      const t = el("span", "tag", tag);
      const label = editContent.talkTagLabels[tag];
      if (label) t.title = label;
      tags.append(t);
    }
    // A long name ends in an ellipsis; the whole name shows on hover (and is in the button's label for focus).
    const name = el("span", "row-name", row.name);
    name.title = row.name;
    main.append(name, tags, el("span", "row-time", row.time));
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
      pending = { kind: "move", id: row.id };
      say(editContent.movedTo(row.name, to + 1, rows.length));
      onEdit({ type: "move", id: row.id, to });
    });

    const chipText = speedChip(row.speed);
    const chip = button("speed-chip", chipText, editContent.speedChipLabel(row.name, chipText));
    // "1× ▾": the small arrow says the value opens a choice (it read as a plain number).
    const caret = el("span", "speed-caret", "▾");
    caret.setAttribute("aria-hidden", "true");
    chip.append(caret);
    chip.dataset.part = "speed-chip";
    chip.dataset.changed = String(row.speed !== editSettings.defaultSpeed);
    chip.disabled = row.removed;
    chip.setAttribute("aria-haspopup", "dialog");
    setTip(chip, tooltipContent.speed);
    chip.setAttribute("aria-expanded", String(open?.id === row.id));
    chip.addEventListener("click", (event) => {
      releaseFocus(event);
      if (!acceptPress(`${row.id}:speed`, event)) return;
      toggle(row.id, event.detail === 0);
    });

    // + (a copy right below, a row of its own) and − (skip; on a copy: take it out), or Restore on a skipped row.
    // Neither plays nor seeks.
    const buttons = rowButtons(row);
    const plus = button("row-btn row-plus", editContent.plus, buttons.copy?.label ?? "");
    plus.append(copyIcon(), el("span", "", editContent.duplicate));
    plus.dataset.part = "plus";
    setTip(plus, buttons.copy?.tip ?? "");
    plus.hidden = buttons.copy === null;
    plus.addEventListener("click", (event) => {
      releaseFocus(event);
      if (!acceptPress(`${row.id}:plus`, event)) return;
      if (event.detail === 0) refocus = { id: row.id, part: "plus" };
      pending = { kind: "copy", id: row.id };
      onEdit({ type: "copy", id: row.id });
    });
    const minus = button(`row-btn row-minus is-${buttons.minus.kind}`, buttons.minus.text, buttons.minus.label);
    minus.dataset.part = "minus";
    setTip(minus, buttons.minus.tip);
    minus.addEventListener("click", (event) => {
      releaseFocus(event);
      if (!acceptPress(`${row.id}:minus`, event)) return;
      if (event.detail === 0) refocus = { id: row.id, part: "minus" };
      pending = buttons.minus.kind === "skip" && !row.isCopy ? { kind: "skip", id: row.id } : null;
      onEdit(buttons.minus.kind === "restore" ? { type: "restore", id: row.id } : { type: "skip", id: row.id });
    });

    // The reference's edit rows: handle, name, time and ⋯. The ⋯ opens a strip under the row: Speed (1× ▾),
    // Duplicate, Skip. A skipped row shows Restore at once instead of ⋯.
    const more = button("row-btn row-more", "⋯", editContent.moreLabel(row.name));
    more.dataset.part = "more";
    setTip(more, tooltipContent.more);
    more.setAttribute("aria-expanded", String(toolsOpen === row.id));
    more.addEventListener("click", (event) => {
      releaseFocus(event);
      if (!acceptPress(`${row.id}:more`, event)) return;
      toolsOpen = toolsOpen === row.id ? null : row.id;
      for (const it of items) {
        const isOpen = it.dataset.id === toolsOpen;
        it.classList.toggle("is-tools", isOpen);
        it.querySelector(".row-more")?.setAttribute("aria-expanded", String(isOpen));
      }
      onLayout();
    });
    const tools = el("div", "erow-tools");
    tools.append(chip, plus);
    if (row.removed) {
      line.append(grip, main, minus);
    } else {
      tools.append(minus);
      line.append(grip, main, more);
    }
    item.append(line, tools);
    item.classList.toggle("is-tools", toolsOpen === row.id && !row.removed);
    // A press anywhere on the row but its controls: a click plays it, a drag moves it (decided on release).
    item.addEventListener("pointerdown", (event) => startPress(event, row, item));
    // Enter or Space on the row's button (a keyboard click: detail 0). Mouse clicks are handled on release.
    main.addEventListener("click", (event) => {
      if (event.detail !== 0) return;
      if (!row.removed) onEdit({ type: "play", id: row.id });
    });
    item.classList.toggle("is-open", open?.id === row.id);
    return item;
  }

  // --- The speed choice: one, floating in `layer`, anchored to its row's chip. ---
  const layer = el("div", "elist-layer");
  const pop = el("div", "speed-pop");
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", editContent.speedLabel);
  pop.hidden = true;
  layer.append(pop);
  /** Which row's speed choice is open. */
  /** The row whose ⋯ strip (Speed, Duplicate, Skip) is open, kept through redraws. */
  let toolsOpen: string | null = null;
  let open: { id: string } | null = null;

  function rowOf(id: string): EditRowView | undefined {
    return rows.find((r) => r.id === id);
  }
  function anchorOf(id: string): HTMLElement | null {
    const item = items.find((it) => it.dataset.id === id);
    return item?.querySelector<HTMLElement>(".speed-chip") ?? null;
  }
  /** Places `box` under its button, left edges lined up (kept inside the list), or above it when there is no room under. */
  function place(box: HTMLElement, anchor: HTMLElement): void {
    const host = layer.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const height = box.offsetHeight;
    const below = at.bottom - host.top + editCardSettings.popGapPx;
    // Room under the button inside the list's box (the card clips anything past it).
    const room = host.bottom - at.bottom;
    const above = room < height + editCardSettings.popGapPx && at.top - host.top > height;
    const top = above ? at.top - host.top - height - editCardSettings.popGapPx : below;
    box.style.top = `${Math.round(top)}px`;
    // It grows out of its button: from the top when under it, from the bottom when above (panel-v2.css).
    box.dataset.side = above ? "above" : "below";
    const left = Math.min(at.left - host.left, host.width - box.offsetWidth);
    box.style.left = `${Math.max(0, Math.round(left))}px`;
    box.style.right = "auto";
  }
  function close(focusBack = false): void {
    const was = open;
    open = null;
    pop.hidden = true;
    for (const it of items) {
      it.classList.remove("is-open");
      it.querySelector(".speed-chip")?.setAttribute("aria-expanded", "false");
    }
    if (focusBack && was) anchorOf(was.id)?.focus({ preventScroll: true });
    onLayout();
  }
  function toggle(id: string, byKeyboard: boolean): void {
    if (open && open.id === id) return close(byKeyboard);
    open = { id };
    draw(byKeyboard);
  }
  /** Draws what is open (after a click, or after the list was rebuilt under it). */
  function draw(focusFirst: boolean): void {
    if (!open) return;
    const row = rowOf(open.id);
    const anchor = anchorOf(open.id);
    if (!row || !anchor || row.removed) return close();
    for (const it of items) it.classList.toggle("is-open", it.dataset.id === open.id);
    anchor.setAttribute("aria-expanded", "true");
    fillSpeed(row);
    pop.hidden = false;
    place(pop, anchor);
    if (focusFirst) pop.querySelector<HTMLElement>(".speed-range")?.focus({ preventScroll: true });
    onLayout();
  }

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
  // As the reference: "Speed", three quick values, a line, then "Custom" with the slider and its value.
  const custom = el("div", "speed-custom");
  custom.append(el("span", "speed-custom-label", editContent.speedCustom), sliderRow);
  pop.append(el("span", "speed-pop-head", editContent.speedHead), presets, custom);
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
    // A quick value is a whole choice: the menu closes, so the next press is not left guessing (or landing on Skip).
    close(event.detail === 0);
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

  // Escape closes, and focus goes back to the chip that opened it. Keys inside never reach YouTube.
  pop.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  });
  // A press anywhere else closes it; so does scrolling the list (it would leave the menu behind).
  const outside = (event: Event): void => {
    if (!open) return;
    const path = event.composedPath();
    if (path.includes(pop)) return;
    if (path.some((n) => n instanceof HTMLElement && n.classList.contains("speed-chip"))) return;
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

  const motion = editMotion;
  const springs = motion.springs;
  // The CSS-played motion (entering Edit moves, a new copy, the skip strike) uses the slide spring as an easing.
  const slideCurve = springEasing(springs.slide);
  list.style.setProperty("--spring-ease", slideCurve.easing);
  list.style.setProperty("--spring-ms", `${slideCurve.durationMs}ms`);
  list.style.setProperty("--stagger-ms", `${motion.staggerMs}ms`);
  const reducedMotion = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const setY = (it: HTMLElement, y: number): void => {
    if (Math.abs(y) < 0.05) it.style.removeProperty("translate");
    else it.style.setProperty("translate", `0 ${y.toFixed(2)}px`);
  };

  /**
   * A press on a row. Moving more than a few pixels lifts it: it grows with a little squash, follows the pointer 1:1
   * (its `translate`), tilts and stretches gently with the pointer's speed as if hanging from it, and the rows it
   * passes spring out of the way. On release it springs into its slot and lands with a small bounce before the new
   * order is saved. Every frame steps the springs (spring.ts) and writes only transforms; positions are measured once
   * when the drag starts, so no frame reads layout. Without movement the press is a click and plays the move.
   * Under prefers-reduced-motion nothing scales, tilts or springs: rows jump to their places.
   */
  function startPress(event: PointerEvent, row: EditRowView, item: HTMLLIElement): void {
    if (event.button !== 0 || !event.isPrimary || press) return;
    const target = event.target instanceof Element ? event.target : null;
    // The row's controls are buttons of their own: a press on one never plays, seeks or drags.
    if (target?.closest(".speed-chip, .row-btn, .erow-tools")) return;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const from = row.index;
    let lastY = startY;
    let dragged = false;
    let settling = false;
    let calm = false;
    let to = from;
    let frame = 0;
    let lastFrame = 0;
    // Measured once when the drag starts (content coordinates: scroll included).
    let tops: number[] = [];
    let heights: number[] = [];
    let listTop = 0;
    let listBottom = 0;
    let edgeBand = editCardSettings.dragScrollEdgePx;
    let startScroll = 0;
    let lever = motion.minLever;
    // The springs: every other row's offset, and the lifted row's place, scale and tilt.
    let others: SpringState[] = [];
    let targets: number[] = [];
    let lift: SpringState = { value: 0, velocity: 0 };
    let liftTarget = 0;
    let scaleX: SpringState = { value: 1, velocity: 0 };
    let scaleY: SpringState = { value: 1, velocity: 0 };
    let tilt: SpringState = { value: 0, velocity: 0 };
    let speed = 0;
    let onRest: (() => void) | null = null;

    const paintLifted = (): void => {
      setY(item, lift.value);
      if (calm) return;
      item.style.setProperty("scale", `${scaleX.value.toFixed(4)} ${scaleY.value.toFixed(4)}`);
      item.style.setProperty("rotate", `${tilt.value.toFixed(3)}deg`);
    };

    /** One frame: auto-scroll near an edge, move the lifted row, step every spring. Writes only transforms. */
    const tick = (now: number): void => {
      frame = 0;
      const dt = lastFrame ? Math.min(64, now - lastFrame) : 16;
      lastFrame = now;
      let pose = { tilt: 0, scaleX: 1, scaleY: 1 };
      if (!settling) {
        const step = autoScrollStep(lastY, listTop, listBottom, edgeBand, editCardSettings.dragScrollStepPx);
        if (step !== 0) list.scrollTop += step;
        const delta = lastY - startY + (list.scrollTop - startScroll);
        const shift = clampShift(delta, tops[from], heights[from], tops[0], tops[tops.length - 1] + heights[heights.length - 1]);
        const moved = dt > 0 ? (shift - lift.value) / dt : 0;
        speed += (moved - speed) * motion.speedSmoothing;
        lift = { value: shift, velocity: moved * 1000 };
        to = liftedIndex(tops, heights, from, shift);
        targets = slotOffsets(tops, heights, from, to);
        pose = liftPose(speed, lever, motion);
      } else {
        lift = calm ? { value: liftTarget, velocity: 0 } : stepSpring(lift, liftTarget, springs.settle, dt);
      }
      let resting = settling ? atRest(lift, liftTarget, 0.1) : false;
      if (!calm) {
        scaleX = stepSpring(scaleX, pose.scaleX, springs.lift, dt);
        scaleY = stepSpring(scaleY, pose.scaleY, springs.lift, dt);
        tilt = stepSpring(tilt, pose.tilt, springs.tilt, dt);
        resting = resting && atRest(scaleX, 1, 0.001) && atRest(scaleY, 1, 0.001) && atRest(tilt, 0, 0.05);
      }
      items.forEach((it, i) => {
        if (i === from) return;
        const before = others[i].value;
        others[i] = calm ? { value: targets[i], velocity: 0 } : stepSpring(others[i], targets[i], springs.slide, dt);
        if (!atRest(others[i], targets[i], 0.1)) resting = false;
        if (Math.abs(others[i].value - before) > 0.01 || calm) setY(it, others[i].value);
      });
      paintLifted();
      if (settling && resting) {
        const done = onRest;
        onRest = null;
        done?.();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    const begin = (): void => {
      dragged = true;
      dragging = true;
      calm = reducedMotion();
      if (open) close();
      const box = list.getBoundingClientRect();
      listTop = box.top;
      listBottom = box.bottom;
      edgeBand = scrollEdgeBand(box.height, editCardSettings.dragScrollEdgePx, editCardSettings.dragScrollEdgeShare);
      startScroll = list.scrollTop;
      const rects = items.map((it) => it.getBoundingClientRect());
      tops = rects.map((r) => r.top - box.top + startScroll);
      heights = rects.map((r) => r.height);
      lever = grabLever(startX, rects[from].left, rects[from].width, motion.minLever);
      others = items.map(() => ({ value: 0, velocity: 0 }));
      targets = items.map(() => 0);
      // The lift: it starts flattened for a moment (squash) and springs up to its lifted size.
      scaleX = { value: 1, velocity: motion.squashKick };
      scaleY = { value: 1, velocity: -motion.squashKick };
      list.classList.add("is-dragging");
      list.classList.toggle("is-calm", calm);
      item.classList.add("is-dragging");
      // From here the row keeps the pointer even outside the card or the window.
      try {
        item.setPointerCapture(pointerId);
      } catch {
        // The pointer is already gone (released between events): the up listener ends the press.
      }
      lastFrame = 0;
      frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== pointerId) return;
      lastY = e.clientY;
      if (!dragged) {
        if (!isDrag(e.clientX - startX, e.clientY - startY, editCardSettings.dragThresholdPx)) return;
        // Reading the list (not in Edit moves): a press plays the move, it never drags it.
        if (list.classList.contains("is-reading")) return;
        begin();
      }
      e.preventDefault();
      if (!frame) frame = requestAnimationFrame(tick);
    };
    /** The lifted row springs to `offset` (its slot, or home) and lands with a little squash, then `done` runs. */
    const settle = (offset: number, done: () => void): void => {
      settling = true;
      liftTarget = offset;
      item.classList.add("is-settling");
      item.classList.remove("is-dragging");
      let finished = false;
      const end = (): void => {
        if (finished) return;
        finished = true;
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        done();
      };
      if (calm) {
        setY(item, offset);
        return end();
      }
      // The landing: a small squash, then the bounce back to its own size.
      scaleX = { ...scaleX, velocity: scaleX.velocity + motion.squashKick * 0.6 };
      scaleY = { ...scaleY, velocity: scaleY.velocity - motion.squashKick * 0.6 };
      onRest = end;
      if (!frame) frame = requestAnimationFrame(tick);
      // A hidden tab draws no frames: the drop still finishes.
      setTimeout(end, motion.settleTimeoutMs);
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
          pending = { kind: "move", id: row.id };
          say(editContent.movedTo(row.name, outcome.to + 1, rows.length));
          onEdit({ type: "move", id: row.id, to: outcome.to });
        }
      };
      if (!dragged) return commit();
      stopListening();
      if (outcome.kind === "move") return settle(slotOffsets(tops, heights, from, outcome.to)[from], commit);
      // Put back: every row springs home.
      targets = items.map(() => 0);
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
      onRest = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      list.classList.remove("is-dragging", "is-calm");
      item.classList.remove("is-dragging", "is-settling");
      for (const it of items) {
        it.style.removeProperty("translate");
        it.style.removeProperty("scale");
        it.style.removeProperty("rotate");
      }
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

  /**
   * Shows what just happened on a row: a new copy slides open and glows softly, a skipped row's strike draws across,
   * a dropped row glows as it settles. Under prefers-reduced-motion nothing slides or draws; the glow stays (a colour
   * fade, not motion). Classes: panel-v2.css; the spring: `editMotion.springs.slide`.
   */
  function showFeedback(id: string, kind: RowFeedbackKind): void {
    const item = items.find((it) => it.dataset.id === id);
    if (!item) return;
    item.classList.add(`is-${kind}`);
    item.addEventListener("animationend", (e) => {
      if (e.target === item || kind === "skipped") item.classList.remove(`is-${kind}`);
    });
    if (kind === "added" && !reducedMotion() && typeof item.animate === "function") {
      // It springs open (the same spring as the rows sliding in a drag): a touch past its height, then back.
      const height = item.offsetHeight;
      item.style.overflow = "hidden";
      const slide = item.animate(
        [
          { height: "0px", opacity: 0, scale: "0.96" },
          { height: `${height}px`, opacity: 1, scale: "1" },
        ],
        { duration: slideCurve.durationMs, easing: slideCurve.easing },
      );
      const done = (): void => {
        item.style.removeProperty("overflow");
      };
      slide.addEventListener("finish", done);
      slide.addEventListener("cancel", done);
    }
    // A new copy below the fold is brought into view, so the change is seen.
    if (kind === "added") item.scrollIntoView?.({ block: "nearest" });
  }

  function rebuild(): void {
    const beforeIds = items.map((it) => it.dataset.id ?? "");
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
    // The speed choice stays open over the rebuilt row (a speed change redraws the row).
    if (open) draw(false);
    const feedback = rowFeedback(pending, beforeIds, rows);
    pending = null;
    if (feedback) showFeedback(feedback.id, feedback.kind);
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
