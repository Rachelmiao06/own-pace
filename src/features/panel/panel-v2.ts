// The v2 card on the YouTube page. A pure view: render(view) draws it, clicks call the handlers.
// The skeleton is built once; render() (about once a second) only updates it in place.
// Words come from content.ts, decisions from view-v2.ts, figures from figures.ts.
import tokens from "../../shared/tokens.css";
import styles from "./panel-v2.css";
import { PANEL_HOST_ID as HOST_ID } from "../../shared/ids";
import type { Command, Move, PanelHandleV2, PanelHandlersV2, PanelViewV2 } from "../../shared/types";
import { SPEEDS } from "../../shared/types";
import { cardContent, cardSettings, paceModes, speedLabel } from "./content";
import { createFigure, matchPose, setPose } from "./figures";
import { dragTo, formatTime, movesSignature } from "./view";
import {
  NO_ACK,
  ackText,
  cardParts,
  describeCard,
  resolveDrawer,
  resolveFeatures,
  rowState,
  updateAck,
  type CardFeatures,
} from "./view-v2";

let mounted: PanelHandleV2 | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  // textContent, never innerHTML: move names and titles come from the page and must stay plain text.
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, label?: string): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  return b;
}

/** Writes only what changed, so the once-a-second render touches almost nothing. */
function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
function show(node: HTMLElement | SVGElement, visible: boolean): void {
  if (node instanceof HTMLElement) {
    if (node.hidden === visible) node.hidden = !visible;
  } else node.style.display = visible ? "" : "none";
}
function setAttr(node: Element, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/** One faint cloud shape, placed by its class around the card's edges. Decorative only. */
function cloud(className: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", `cloud ${className}`);
  svg.setAttribute("viewBox", "0 0 100 50");
  svg.setAttribute("aria-hidden", "true");
  // Overlapping circles on a flat base read as a soft cloud.
  for (const [cx, cy, r] of [
    [28, 34, 16],
    [50, 24, 22],
    [72, 34, 15],
  ]) {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", String(cx));
    c.setAttribute("cy", String(cy));
    c.setAttribute("r", String(r));
    svg.append(c);
  }
  const base = document.createElementNS(ns, "rect");
  base.setAttribute("x", "14");
  base.setAttribute("y", "34");
  base.setAttribute("width", "72");
  base.setAttribute("height", "16");
  base.setAttribute("rx", "8");
  svg.append(base);
  return svg;
}

export interface PanelV2Options {
  /**
   * Optional controls to draw. Each defaults to false: a control whose feature is not built yet is
   * not put on the card at all (see CardFeatures in view-v2.ts).
   */
  features?: Partial<CardFeatures>;
}

/** Shows the card on the page. Calling it again replaces the old card with a fresh one. */
export function mountPanelV2(handlers: PanelHandlersV2, options: PanelV2Options = {}): PanelHandleV2 {
  unmountPanelV2();
  const features = resolveFeatures(options.features);

  const host = document.createElement("div");
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = tokens + styles;

  // --- Skeleton, built once. ---
  const wrap = el("div", "wrap");
  const card = el("section", "card");
  card.setAttribute("aria-label", cardContent.name);

  // Header: the switch beside the wordmark. Clicking the rest of the header folds the card.
  const head = el("header", "head");
  head.title = cardContent.headerTitle;
  const toggle = button("switch", "");
  toggle.setAttribute("role", "switch");
  const track = el("span", "track");
  const knob = el("span", "knob");
  const knobFigure = createFigure("knob-figure");
  knob.append(knobFigure);
  track.append(knob);
  toggle.append(track);
  const wordmark = el("span", "wordmark", cardContent.wordmark);
  const voice = el("span", "voice");
  const voiceDot = el("span", "voice-dot");
  const voiceWord = el("span", "voice-word");
  voice.append(voiceDot, voiceWord);
  head.append(toggle, wordmark);
  if (features.voice) head.append(voice);

  const body = el("div", "body");
  const ack = el("div", "ack");
  ack.setAttribute("role", "status");
  const status = el("p", "status-msg");

  const stage = el("div", "stage");
  const ring = el("div", "ring");
  const ringFigure = createFigure("ring-figure");
  ring.append(ringFigure);
  const timerRow = el("div", "timer-row");
  const timer = el("span", "timer");
  const extra = el("span", "extra");
  timerRow.append(timer, extra);
  const moveName = el("div", "move-name");
  // A new move is announced to screen readers; the ticking timer is not.
  moveName.setAttribute("aria-live", "polite");
  const paceLine = el("div", "pace-line");
  const nextLine = el("div", "next-line");
  const progress = el("div", "progress");
  stage.append(ring, timerRow, moveName, paceLine, nextLine, progress);

  const actions = el("div", "actions");
  const againBtn = button("action again", cardContent.again, cardContent.againLabel);
  againBtn.dataset.command = "again";
  const primaryBtn = button("action primary", cardContent.next, cardContent.nextLabel);
  primaryBtn.dataset.command = "next";
  actions.append(againBtn, primaryBtn);

  const tools = el("div", "tools");
  tools.setAttribute("role", "group");
  tools.setAttribute("aria-label", cardContent.toolsLabel);
  const toolDefs: [Command, string, string][] = [
    ["back", cardContent.back, cardContent.backLabel],
    ["wait", cardContent.wait, cardContent.waitLabel],
    ["longer", cardContent.longer, cardContent.longerLabel],
    ["skip", cardContent.skip, cardContent.skipLabel],
  ];
  const toolBtns = toolDefs.map(([command, text, label]) => {
    const b = button("tool", text, label);
    b.dataset.command = command;
    return b;
  });
  tools.append(...toolBtns);

  const session = el("div", "session");
  const sessionPos = el("span", "session-pos");
  const sessionNext = el("span", "session-next");
  session.append(sessionPos, sessionNext);

  // Pace mode and speed: two small segmented controls.
  const settings = el("div", "settings");
  const paceGroup = el("div", "seg");
  paceGroup.setAttribute("role", "group");
  paceGroup.setAttribute("aria-label", cardContent.paceLabel);
  const paceBtns = paceModes.map(({ mode, label }) => {
    const b = button("seg-btn", label);
    b.dataset.mode = mode;
    return b;
  });
  paceGroup.append(...paceBtns);
  const speedGroup = el("div", "seg");
  speedGroup.setAttribute("role", "group");
  speedGroup.setAttribute("aria-label", cardContent.speedLabel);
  const speedBtns = SPEEDS.map((speed) => {
    const b = button("seg-btn", speedLabel(speed));
    b.dataset.speed = String(speed);
    return b;
  });
  speedGroup.append(...speedBtns);
  if (features.paceModes) settings.append(paceGroup);
  if (features.speed) settings.append(speedGroup);

  const footer = el("div", "footer");
  const movesBtn = button("moves-btn", cardContent.moves);
  movesBtn.setAttribute("aria-expanded", "false");
  const micBtn = button("mic-btn", cardContent.voiceToggleOff, cardContent.voiceToggleLabel);
  footer.append(movesBtn);
  if (features.voice) footer.append(micBtn);

  const drawer = el("div", "drawer");
  const list = el("ol", "list");
  list.setAttribute("aria-label", cardContent.listLabel);
  drawer.append(list);

  // Controls for features that do not exist yet are built but never put on the card.
  body.append(ack, status, stage, actions);
  if (features.extraCommands) body.append(tools);
  if (features.session) body.append(session);
  if (features.paceModes || features.speed) body.append(settings);
  body.append(footer, drawer);
  card.append(head, body);
  wrap.append(cloud("cloud-a"), cloud("cloud-b"), cloud("cloud-c"), card);
  root.append(style, wrap);

  // --- Fullscreen: the browser draws only the fullscreen element, so the card moves inside it. ---
  function place(): void {
    const full = document.fullscreenElement;
    const parent = full && !(full instanceof HTMLVideoElement) ? full : document.body;
    if (host.parentNode === parent) return;
    parent.append(host);
    needsScroll = true;
  }
  document.addEventListener("fullscreenchange", place);
  // Inside the player, a click on the card must not also reach YouTube (play/pause, fullscreen).
  const mouseEvents = ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "wheel", "contextmenu"];
  for (const name of mouseEvents) host.addEventListener(name, (event) => event.stopPropagation());

  // --- State kept between renders. ---
  let on = false;
  let collapsed = false;
  let drawerOwn = false;
  let drawerPassed: boolean | undefined;
  let listSignature = "";
  let rows: HTMLButtonElement[] = [];
  let rowStates: string[] = [];
  let shownIndex = -1;
  let needsScroll = false;
  let ackState = NO_ACK;
  let ackTimer: ReturnType<typeof setTimeout> | undefined;
  let lastView: PanelViewV2 = { status: "off", moves: [], voice: "off" };

  function buildList(moves: Move[]): void {
    rows = moves.map((move, i) => {
      const item = document.createElement("li");
      const row = button("row", "");
      row.dataset.index = String(i);
      const time = formatTime(move.start);
      row.setAttribute("aria-label", cardContent.jumpLabel(move.name, time));
      const fig = createFigure("row-figure");
      setPose(fig, matchPose(move.name));
      row.append(fig, el("span", "row-time", time), el("span", "row-name", move.name));
      item.append(row);
      return row;
    });
    rowStates = rows.map(() => "");
    list.replaceChildren(...rows.map((row) => row.parentElement as HTMLElement));
    shownIndex = -1;
  }

  /** Centres the current move in the drawer. Sets scrollTop directly so the page itself never scrolls. */
  function scrollToCurrent(): void {
    const row = rows[shownIndex];
    if (!row || drawer.hidden) return;
    const box = list.getBoundingClientRect();
    if (box.height === 0) return;
    const rowBox = row.getBoundingClientRect();
    list.scrollTop += rowBox.top - box.top - (box.height - rowBox.height) / 2;
    needsScroll = false;
  }

  function render(view: PanelViewV2): void {
    lastView = view;
    const now = Date.now();
    const text = describeCard(view);
    const parts = cardParts(text, features);
    on = text.mode !== "off";

    // Switch and header.
    setAttr(toggle, "aria-checked", String(on));
    setAttr(toggle, "aria-label", on ? cardContent.switchOn : cardContent.switchOff);
    setPose(knobFigure, on ? text.pose : "scribble");
    card.classList.toggle("is-off", !on);
    wrap.classList.toggle("is-off", !on);
    card.classList.toggle("is-collapsed", on && collapsed);
    show(wordmark, on);
    show(body, on && !collapsed);
    show(voice, parts.voice);
    setText(voiceWord, text.voiceWord);
    voice.dataset.state = view.voice;
    if (!on) return;

    // Acknowledgement of the last command, hidden again after cardSettings.ackMs.
    ackState = updateAck(ackState, view.player?.lastCommand, text.speed, now);
    const ackNow = ackText(ackState, now);
    setText(ack, ackNow);
    ack.classList.toggle("is-shown", ackNow !== "");
    if (ackNow !== "" && ackTimer === undefined) {
      ackTimer = setTimeout(() => {
        ackTimer = undefined;
        render(lastView);
      }, ackState.until - now);
    }

    // Message-only states.
    const isStatus = text.mode === "status";
    show(status, isStatus);
    setText(status, text.statusText);
    status.classList.toggle("is-error", view.status === "error");

    // The stage.
    card.dataset.mode = text.mode;
    show(stage, !isStatus);
    const ringShown = text.mode === "hold" || text.mode === "rest" || text.mode === "finished";
    show(ring, ringShown);
    setPose(ringFigure, text.pose);
    show(timerRow, text.timerText !== "");
    setText(timer, text.timerText);
    show(extra, text.extraText !== "");
    setText(extra, text.extraText);
    // In the rest screen the timer already says "Rest", so the big name is not repeated.
    show(moveName, text.mode !== "rest");
    setText(moveName, text.moveName);
    show(paceLine, text.paceLine !== "");
    setText(paceLine, text.paceLine);
    show(nextLine, text.nextText !== "");
    setText(nextLine, text.nextText);
    show(progress, text.progressText !== "");
    setText(progress, text.progressText);

    show(actions, parts.actions);
    setText(primaryBtn, text.primary.label);
    setAttr(primaryBtn, "aria-label", text.primary.ariaLabel);
    primaryBtn.dataset.command = text.primary.command;
    show(tools, parts.tools);

    // Session progress.
    show(session, parts.session);
    setText(sessionPos, text.sessionText);
    show(sessionNext, parts.sessionNext);
    setText(sessionNext, text.sessionNextText);

    // Settings, voice toggle and the drawer.
    show(settings, parts.settings);
    show(paceGroup, parts.paceGroup);
    show(speedGroup, parts.speedGroup);
    for (const b of paceBtns) setAttr(b, "aria-pressed", String(b.dataset.mode === text.paceMode));
    for (const b of speedBtns) setAttr(b, "aria-pressed", String(Number(b.dataset.speed) === text.speed));
    show(footer, parts.footer);
    show(movesBtn, parts.movesBtn);
    show(micBtn, parts.mic);
    setText(micBtn, text.voiceOn ? cardContent.voiceToggleOn : cardContent.voiceToggleOff);
    setAttr(micBtn, "aria-pressed", String(text.voiceOn));
    micBtn.disabled = !text.voiceAvailable;

    const drawerState = resolveDrawer(drawerOwn, drawerPassed, view.drawerOpen);
    drawerOwn = drawerState.open;
    drawerPassed = drawerState.lastPassed;
    const drawerShown = drawerOwn && text.showControls;
    if (drawer.hidden === drawerShown) needsScroll = drawerShown;
    show(drawer, drawerShown);
    card.classList.toggle("is-drawer-open", drawerShown);
    setAttr(movesBtn, "aria-expanded", String(drawerShown));
    setAttr(movesBtn, "aria-label", drawerShown ? cardContent.movesCloseLabel : cardContent.movesOpenLabel);

    // Rebuild the list only when the moves really changed, never on the tick, so its scroll is kept.
    const signature = movesSignature(view.moves);
    if (signature !== listSignature) {
      listSignature = signature;
      buildList(view.moves);
      needsScroll = true;
    }
    const finished = text.mode === "finished";
    rows.forEach((row, i) => {
      const state = rowState(i, text.currentIndex, finished);
      if (rowStates[i] === state) return;
      rowStates[i] = state;
      row.dataset.state = state;
      if (state === "current") row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
    // Scroll only when the current move changed, so the user's own scrolling is left alone.
    if (text.currentIndex !== shownIndex) {
      shownIndex = text.currentIndex;
      needsScroll = true;
    }
    if (needsScroll) scrollToCurrent();
  }

  /**
   * After a mouse click, give focus back to the page: a focused button would take the next Space,
   * and the user on the mat could never leave a hold. Keyboard users (detail 0) keep their focus.
   */
  function releaseFocus(event: MouseEvent): void {
    if (event.detail > 0 && event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
  }

  toggle.addEventListener("click", (event) => {
    releaseFocus(event);
    // Switching on always opens the full card, even if it was folded on the last video.
    if (!on) collapsed = false;
    handlers.onToggle(!on);
  });
  for (const b of [againBtn, primaryBtn, ...toolBtns]) {
    b.addEventListener("click", (event) => {
      releaseFocus(event);
      handlers.onCommand(b.dataset.command as Command);
    });
  }
  for (const b of paceBtns) {
    b.addEventListener("click", (event) => {
      releaseFocus(event);
      handlers.onSettings({ mode: b.dataset.mode as (typeof paceModes)[number]["mode"] });
    });
  }
  for (const b of speedBtns) {
    b.addEventListener("click", (event) => {
      releaseFocus(event);
      handlers.onSettings({ speed: Number(b.dataset.speed) as (typeof SPEEDS)[number] });
    });
  }
  movesBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    drawerOwn = !drawerOwn;
    render(lastView);
  });
  micBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onVoice(!describeCard(lastView).voiceOn);
  });
  // One listener for the whole list instead of one per row.
  list.addEventListener("click", (event) => {
    const row = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.row") : null;
    if (!row) return;
    if (event.detail > 0) row.blur();
    handlers.onJump(Number(row.dataset.index));
  });

  // Header: a short press folds or unfolds the card, a longer move drags it. The position is two
  // CSS variables on the host.
  head.addEventListener("pointerdown", (event) => {
    if (!on || event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) return;
    const box = card.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY, top: box.top, right: window.innerWidth - box.right };
    let dragged = false;
    const drag = (e: PointerEvent): void => {
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (!dragged && Math.hypot(dx, dy) < cardSettings.dragThresholdPx) return;
      dragged = true;
      const top = dragTo(from.top, dy, window.innerHeight - cardSettings.dragKeepVisiblePx);
      const right = dragTo(from.right, -dx, window.innerWidth - box.width);
      host.style.setProperty("--card-top", `${top}px`);
      host.style.setProperty("--card-right", `${right}px`);
    };
    const drop = (): void => {
      head.removeEventListener("pointermove", drag);
      head.removeEventListener("pointerup", drop);
      head.removeEventListener("pointercancel", drop);
      if (!dragged) {
        collapsed = !collapsed;
        render(lastView);
      }
    };
    head.addEventListener("pointermove", drag);
    head.addEventListener("pointerup", drop);
    head.addEventListener("pointercancel", drop);
    head.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  const handle: PanelHandleV2 = {
    render,
    destroy(): void {
      document.removeEventListener("fullscreenchange", place);
      if (ackTimer !== undefined) clearTimeout(ackTimer);
      host.remove();
      if (mounted === handle) mounted = null;
    },
  };
  mounted = handle;
  place();
  render(lastView);
  return handle;
}

/** Removes the card. Safe to call when there is none. */
export function unmountPanelV2(): void {
  mounted?.destroy();
  mounted = null;
  // Also clears a v1 panel or one left by an older copy of the script (they share the host id).
  document.getElementById(HOST_ID)?.remove();
}
