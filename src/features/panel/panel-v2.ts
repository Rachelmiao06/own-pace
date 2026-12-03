// The v2 card on the YouTube page. A pure view: render(view) draws it, clicks call the handlers.
// The skeleton is built once; render() (about once a second) only updates it in place.
// Words come from content.ts, decisions from view-v2.ts, figures from figures.ts.
// The look follows Rachel's approved mockup (docs/BLUEPRINT.md, Look).
import tokens from "../../shared/tokens.css";
import styles from "./panel-v2.css";
import { PANEL_HOST_ID as HOST_ID } from "../../shared/ids";
import type { Command, Move, PanelHandleV2, PanelHandlersV2, PanelViewV2 } from "../../shared/types";
import { SPEEDS } from "../../shared/types";
import { cardContent, cardSettings, paceModes, speedLabel } from "./content";
import { createFigure, matchPose, setPose } from "./figures";
import { installFont } from "./font";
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

/** Small dashes radiating from the figure inside the waiting disc, as in the mockup. Decorative only. */
function rays(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "rays");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  // Three dashes on the left of the figure, mirrored on the right.
  const left: [number, number, number, number][] = [
    [29, 30, 33, 35],
    [25, 41, 31, 42.5],
    [27, 53, 32, 50],
  ];
  for (const [x1, y1, x2, y2] of left) {
    for (const mirror of [false, true]) {
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", String(mirror ? 100 - x1 : x1));
      line.setAttribute("y1", String(y1));
      line.setAttribute("x2", String(mirror ? 100 - x2 : x2));
      line.setAttribute("y2", String(y2));
      svg.append(line);
    }
  }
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
  const removeFont = installFont();

  const host = document.createElement("div");
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = tokens + styles;

  // --- Skeleton, built once. ---
  const wrap = el("div", "wrap");
  const card = el("section", "card");
  card.setAttribute("aria-label", cardContent.name);

  // Header: the video's cover (with its length on a badge), the creator, "20 min · 12 moves", and the
  // switch on the right. Clicking the rest of the header folds the card. When off, only the switch shows.
  const head = el("header", "head");
  head.title = cardContent.headerTitle;
  const cover = el("span", "cover");
  const thumb = el("img", "thumb");
  thumb.alt = "";
  thumb.draggable = false;
  thumb.decoding = "async";
  thumb.referrerPolicy = "no-referrer";
  // A cover that fails to load leaves nothing behind; the text simply moves left.
  thumb.addEventListener("error", () => {
    cover.dataset.failed = thumb.getAttribute("src") ?? "";
    cover.hidden = true;
  });
  const badge = el("span", "badge");
  cover.append(thumb, badge);
  const headText = el("div", "head-text");
  const creator = el("div", "creator");
  const meta = el("div", "meta");
  headText.append(creator, meta);
  // While off, the switch sits in the player's corner with the name beside it, so it can be found.
  const offLabel = el("span", "off-label", cardContent.name);
  offLabel.setAttribute("aria-hidden", "true");
  const toggle = button("switch", "");
  toggle.setAttribute("role", "switch");
  const track = el("span", "track");
  const knob = el("span", "knob");
  track.append(knob);
  toggle.append(track);
  const voice = el("span", "voice");
  const voiceDot = el("span", "voice-dot");
  const voiceWord = el("span", "voice-word");
  voice.append(voiceDot, voiceWord);
  head.append(cover, headText, offLabel);
  if (features.voice) head.append(voice);
  head.append(toggle);

  const body = el("div", "body");
  const ack = el("div", "ack");
  ack.setAttribute("role", "status");
  const status = el("p", "status-msg");

  const stage = el("div", "stage");
  const ring = el("div", "ring");
  const ringFigure = createFigure("ring-figure");
  ring.append(rays(), ringFigure);
  const timerRow = el("div", "timer-row");
  const timer = el("span", "timer");
  const extra = el("span", "extra");
  timerRow.append(timer, extra);
  const moveName = el("div", "move-name");
  // A new move is announced to screen readers; the ticking timer is not.
  moveName.setAttribute("aria-live", "polite");
  // The row of dots while playing: one per move. Read out as "Move 3 of 12".
  const dots = el("div", "dots");
  dots.setAttribute("role", "img");
  let dotEls: HTMLSpanElement[] = [];
  const paceLine = el("div", "pace-line");
  const nextLine = el("div", "next-line");
  stage.append(ring, moveName, timerRow, dots, nextLine, paceLine);

  // The pink Next action (with its arrow) and, under it, Again as small underlined text.
  const actions = el("div", "actions");
  const primaryBtn = button("action primary", "", cardContent.nextLabel);
  primaryBtn.dataset.command = "next";
  const primaryLabel = el("span", "primary-label", cardContent.next);
  const primaryArrow = el("span", "primary-arrow", cardContent.nextArrow);
  primaryArrow.setAttribute("aria-hidden", "true");
  primaryBtn.append(primaryLabel, primaryArrow);
  const againBtn = button("action again", cardContent.again, cardContent.againLabel);
  againBtn.dataset.command = "again";
  actions.append(primaryBtn, againBtn);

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
  const micBtn = button("mic-btn", cardContent.voiceToggleOff, cardContent.voiceToggleLabel);
  if (features.voice) footer.append(micBtn);

  // The move list sits on the card under a hairline: a few rows, scrolling inside the card. "All moves"
  // under it opens the whole list (the "drawer") and "Fewer moves" closes it again.
  const drawer = el("div", "drawer");
  const list = el("ol", "list");
  list.setAttribute("aria-label", cardContent.listLabel);
  // "All moves" sits under the list, never over a row.
  const movesBtn = button("moves-btn", cardContent.movesOpen, cardContent.movesOpenLabel);
  movesBtn.setAttribute("aria-expanded", "false");
  drawer.append(list, movesBtn);

  // Controls for features that do not exist yet are built but never put on the card.
  body.append(ack, status, stage, actions);
  if (features.extraCommands) body.append(tools);
  if (features.session) body.append(session);
  if (features.paceModes || features.speed) body.append(settings);
  body.append(drawer, footer);
  card.append(head, body);
  wrap.append(card);
  root.append(style, wrap);

  // --- Where the card lives. ---
  // Off: only the switch, pinned inside the video player's top-right corner (so it never covers the
  // page outside the player, and stays there in fullscreen), left of YouTube's own top-right buttons.
  // On: the card floats over the page; in fullscreen the browser draws only the fullscreen element, so
  // the card moves inside it.
  function playerElement(): HTMLElement | null {
    return document.querySelector<HTMLElement>(cardSettings.playerSelector);
  }
  /** Distance from the player's right edge that clears YouTube's own top-right buttons (px). */
  function playerRightInset(player: HTMLElement): number {
    // The buttons' row can span the whole player, so measure only the buttons that are showing.
    const shown = [...player.querySelectorAll(`${cardSettings.playerTopButtonsSelector} > *`)]
      .map((button) => button.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0);
    if (shown.length === 0) return cardSettings.playerInsetPx;
    const left = Math.min(...shown.map((box) => box.left));
    return Math.max(cardSettings.playerInsetPx, player.getBoundingClientRect().right - left + cardSettings.playerGapPx);
  }
  let placeRetry: ReturnType<typeof setTimeout> | undefined;
  let insetTimer: ReturnType<typeof setInterval> | undefined;
  let reservedInset = 0;
  /** The player's size or YouTube's buttons may have changed: measure the gap afresh. */
  function replace(): void {
    reservedInset = 0;
    place();
  }
  function place(): void {
    const player = on ? null : playerElement();
    // YouTube may build the player after the card: look again shortly, instead of floating over the page.
    if (!on && !player && placeRetry === undefined) {
      placeRetry = setTimeout(() => {
        placeRetry = undefined;
        place();
      }, cardSettings.playerRetryMs);
    }
    const full = document.fullscreenElement;
    const parent = player ?? (full && !(full instanceof HTMLVideoElement) ? full : document.body);
    wrap.classList.toggle("is-in-player", player !== null);
    // Off with no player yet: show nothing rather than float over the page.
    wrap.hidden = !on && player === null;
    // The widest gap seen so far is kept, so the switch does not jump when YouTube hides its buttons.
    if (player) {
      reservedInset = Math.max(reservedInset, playerRightInset(player));
      host.style.setProperty("--player-right", `${reservedInset}px`);
    }
    // YouTube shows and hides its top-right buttons (ads, hover, cards), so while the switch sits in the
    // player its place is checked again now and then.
    if (player && insetTimer === undefined) insetTimer = setInterval(place, cardSettings.playerRecheckMs);
    if (!player && insetTimer !== undefined) {
      clearInterval(insetTimer);
      insetTimer = undefined;
    }
    if (host.parentNode === parent) return;
    parent.append(host);
    needsScroll = true;
  }
  document.addEventListener("fullscreenchange", replace);
  window.addEventListener("resize", replace);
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
  let thumbSrc = "";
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
      const check = el("span", "row-check", "✓");
      check.setAttribute("aria-hidden", "true");
      row.append(fig, el("span", "row-name", move.name), el("span", "row-time", time), check);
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
    place();

    // Switch and header.
    setAttr(toggle, "aria-checked", String(on));
    setAttr(toggle, "aria-label", on ? cardContent.switchOn : cardContent.switchOff);
    card.classList.toggle("is-off", !on);
    card.classList.toggle("is-collapsed", on && collapsed);
    show(offLabel, !on);
    const { header } = text;
    if (header.thumbUrl !== thumbSrc) {
      thumbSrc = header.thumbUrl;
      // A new cover gets a fresh chance; the error listener marks it failed and hides it.
      if (thumbSrc) thumb.src = thumbSrc;
      else thumb.removeAttribute("src");
    }
    show(cover, on && thumbSrc !== "" && cover.dataset.failed !== thumbSrc);
    setText(badge, header.badge);
    show(badge, header.badge !== "");
    setText(creator, header.title);
    show(creator, header.title !== "");
    setText(meta, header.meta);
    show(meta, header.meta !== "");
    show(headText, on);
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

    // The stage: one focal point per state.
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
    // On a hold the next move is on the pink button; this line is only for rest and finished.
    const nextShown = (text.mode === "rest" || text.mode === "finished") && text.nextText !== "";
    show(nextLine, nextShown);
    setText(nextLine, text.nextText);
    show(dots, text.dots.length > 0);
    if (text.dots.length > 0) {
      setAttr(dots, "aria-label", text.progressText);
      if (dotEls.length !== text.dots.length) {
        dotEls = text.dots.map(() => el("span", "dot"));
        dots.replaceChildren(...dotEls);
      }
      text.dots.forEach((state, i) => {
        if (dotEls[i].dataset.state !== state) dotEls[i].dataset.state = state;
      });
    }

    show(actions, parts.actions);
    setText(primaryLabel, text.primary.label);
    show(primaryArrow, text.mode === "hold");
    setAttr(primaryBtn, "aria-label", text.primary.ariaLabel);
    // The label may be cut with an ellipsis; hovering shows the whole of it.
    setAttr(primaryBtn, "title", text.primary.label);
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
    show(micBtn, parts.mic);
    setText(micBtn, text.voiceOn ? cardContent.voiceToggleOn : cardContent.voiceToggleOff);
    setAttr(micBtn, "aria-pressed", String(text.voiceOn));
    micBtn.disabled = !text.voiceAvailable;

    const drawerState = resolveDrawer(drawerOwn, drawerPassed, view.drawerOpen);
    drawerOwn = drawerState.open;
    drawerPassed = drawerState.lastPassed;
    // The list is always on the card once there are moves; "drawer open" means the whole list shows.
    const drawerShown = drawerOwn && parts.movesBtn;
    if (drawer.hidden === parts.list || card.classList.contains("is-drawer-open") !== drawerShown) needsScroll = true;
    show(drawer, parts.list);
    show(movesBtn, parts.movesBtn);
    card.classList.toggle("is-drawer-open", drawerShown);
    setAttr(movesBtn, "aria-expanded", String(drawerShown));
    setAttr(movesBtn, "aria-label", drawerShown ? cardContent.movesCloseLabel : cardContent.movesOpenLabel);
    setText(movesBtn, drawerShown ? cardContent.movesClose : cardContent.movesOpen);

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
      document.removeEventListener("fullscreenchange", replace);
      window.removeEventListener("resize", replace);
      if (placeRetry !== undefined) clearTimeout(placeRetry);
      if (insetTimer !== undefined) clearInterval(insetTimer);
      if (ackTimer !== undefined) clearTimeout(ackTimer);
      removeFont();
      host.remove();
      if (mounted === handle) mounted = null;
    },
  };
  mounted = handle;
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
