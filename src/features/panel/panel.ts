// The box on the YouTube page. A pure view: render(view) draws it, clicks call the handlers.
// No video logic here. Words come from content.ts, decisions from view.ts.
import tokens from "../../shared/tokens.css";
import styles from "./panel.css";
import { PANEL_HOST_ID as HOST_ID } from "../../shared/ids";
import type { Move, PanelHandle, PanelHandlers, PanelView } from "../../shared/types";
import { panelContent, panelSettings } from "./content";
import { describeView, dragTo, formatTime, movesSignature } from "./view";

/** The one mounted panel, so a second mountPanel() or unmountPanel() can clean it up. */
let mounted: PanelHandle | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  // textContent, never innerHTML: move names come from captions and must stay plain text.
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Writes text only when it changed, so a once-a-second render touches almost nothing. */
function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** Shows the panel on the page. Calling it again replaces the old panel with a fresh one. */
export function mountPanel(handlers: PanelHandlers): PanelHandle {
  unmountPanel();

  const host = document.createElement("div");
  host.id = HOST_ID;
  // Shadow root keeps YouTube's styles out of the panel and ours out of YouTube.
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = tokens + styles;

  // --- Build the skeleton once. render() only updates it in place. ---
  const panel = el("section", "panel");
  panel.setAttribute("aria-label", panelContent.title);

  const header = el("header", "header");
  header.title = panelContent.dragTitle;
  const title = el("div", "title", panelContent.title);
  const stopBtn = el("button", "collapse", panelContent.stop);
  stopBtn.type = "button";
  stopBtn.setAttribute("aria-label", panelContent.stopLabel);
  const collapseBtn = el("button", "collapse", panelContent.collapse);
  collapseBtn.type = "button";
  collapseBtn.setAttribute("aria-label", panelContent.collapseLabel);
  const headerButtons = el("div", "header-buttons");
  headerButtons.append(stopBtn, collapseBtn);
  header.append(title, headerButtons);

  const source = el("p", "source");
  const status = el("p", "status");
  status.setAttribute("role", "status");

  const body = el("div", "body");
  const now = el("div", "now");
  const nowLabel = el("div", "now-label", panelContent.nowLabel);
  const headline = el("div", "headline");
  // Announce a new move to screen readers, but not the timer that ticks every second.
  headline.setAttribute("aria-live", "polite");
  const timer = el("div", "timer");
  const hint = el("div", "hint");
  now.append(nowLabel, headline, timer, hint);

  const actions = el("div", "actions");
  const againBtn = el("button", "action again", panelContent.again);
  againBtn.type = "button";
  againBtn.setAttribute("aria-label", panelContent.againLabel);
  const nextBtn = el("button", "action next", panelContent.next);
  nextBtn.type = "button";
  nextBtn.setAttribute("aria-label", panelContent.nextLabel);
  actions.append(againBtn, nextBtn);

  const list = el("ol", "list");
  list.setAttribute("aria-label", panelContent.listLabel);

  body.append(now, actions, list);
  panel.append(header, source, status, body);

  // The small pill shown instead of the panel when collapsed.
  const pill = el("button", "pill");
  pill.type = "button";
  pill.setAttribute("aria-label", panelContent.expandLabel);
  const pillDot = el("span", "pill-dot");
  const pillText = el("span", "pill-text", panelContent.title);
  pill.append(pillDot, pillText);
  pill.hidden = true;

  root.append(style, panel, pill);

  // In fullscreen the browser draws only the fullscreen element (YouTube's player), so the panel
  // has to live inside it to be seen at all. Out of fullscreen it goes back to the page.
  function place(): void {
    const full = document.fullscreenElement;
    // A <video> does not draw its children; that case keeps the panel on the page.
    const parent = full && !(full instanceof HTMLVideoElement) ? full : document.body;
    if (host.parentNode === parent) return;
    parent.append(host);
    // Moving the panel resets the list's scroll position.
    needsScroll = true;
    scrollToCurrent();
  }
  document.addEventListener("fullscreenchange", place);
  // Inside the player, a click on the panel must not also reach YouTube (it would toggle play or fullscreen).
  const mouseEvents = ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "wheel", "contextmenu"];
  for (const name of mouseEvents) host.addEventListener(name, (event) => event.stopPropagation());

  // --- State the view keeps between renders. Nothing is stored anywhere else (no storage in version 1). ---
  let collapsed = false;
  /** True while Own Pace is off for this video: only the "start" pill shows. */
  let off = false;
  let listSignature = "";
  let rows: HTMLButtonElement[] = [];
  let shownIndex = -1;
  let needsScroll = false;

  function buildList(moves: Move[]): void {
    rows = moves.map((move, i) => {
      const item = document.createElement("li");
      const row = el("button", "row");
      row.type = "button";
      row.dataset.index = String(i);
      const time = formatTime(move.start);
      row.setAttribute("aria-label", panelContent.jumpLabel(move.name, time));
      row.append(el("span", "row-time", time), el("span", "row-name", move.name));
      item.append(row);
      return row;
    });
    list.replaceChildren(...rows.map((row) => row.parentElement as HTMLElement));
    shownIndex = -1;
  }

  /** Centres the current move inside the list. Sets scrollTop directly so the YouTube page itself never scrolls. */
  function scrollToCurrent(): void {
    const row = rows[shownIndex];
    if (!row || collapsed) return;
    const listBox = list.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    if (listBox.height === 0) return;
    list.scrollTop += rowBox.top - listBox.top - (listBox.height - rowBox.height) / 2;
    needsScroll = false;
  }

  function render(view: PanelView): void {
    const text = describeView(view);
    const showMoves = text.mode === "moves";

    off = text.mode === "off";
    showPanelOrPill();
    pill.classList.toggle("is-off", off);
    pill.setAttribute("aria-label", off ? panelContent.startLabel : panelContent.expandLabel);

    setText(source, text.sourceText);
    source.hidden = text.sourceText === "";
    setText(status, text.statusText);
    status.hidden = showMoves;
    status.classList.toggle("is-error", view.status === "error");
    body.hidden = !showMoves;
    setText(pillText, text.pillText);
    panel.classList.toggle("is-holding", text.holding);
    pill.classList.toggle("is-holding", text.holding);
    if (!showMoves) return;

    setText(headline, text.headline);
    setText(timer, text.timerText);
    timer.hidden = text.timerText === "";
    setText(hint, text.hint);

    // Rebuild the list only when the moves really changed, never on the once-a-second tick.
    const signature = movesSignature(view.moves);
    if (signature !== listSignature) {
      listSignature = signature;
      buildList(view.moves);
      needsScroll = true;
    }

    // Move the highlight and scroll only when the current move changed, so the user's own scrolling is left alone.
    if (text.currentIndex !== shownIndex) {
      rows[shownIndex]?.classList.remove("is-current");
      rows[shownIndex]?.removeAttribute("aria-current");
      shownIndex = text.currentIndex;
      rows[shownIndex]?.classList.add("is-current");
      rows[shownIndex]?.setAttribute("aria-current", "true");
      needsScroll = true;
    }
    if (needsScroll) scrollToCurrent();
  }

  function showPanelOrPill(): void {
    const small = off || collapsed;
    if (panel.hidden !== small) panel.hidden = small;
    if (pill.hidden === small) pill.hidden = !small;
  }

  /**
   * `byKeyboard`: the button was pressed with the keyboard, so focus moves to the control that undoes
   * it. After a mouse click focus goes back to the page instead; a focused pill or Hide button would
   * take every later press of Space, and the user on the mat could never leave a hold.
   */
  function setCollapsed(value: boolean, byKeyboard: boolean): void {
    collapsed = value;
    showPanelOrPill();
    if (value) {
      if (byKeyboard) pill.focus();
    } else {
      if (byKeyboard) collapseBtn.focus();
      // The list had no size while hidden, so catch up on any move change that happened meanwhile.
      needsScroll = true;
      scrollToCurrent();
    }
  }

  /**
   * After a mouse click, give focus back to the page. Otherwise the clicked button keeps focus and the
   * next press of Space would click it again on top of the page's own Space shortcut.
   * Keyboard users (event.detail is 0) keep their focus.
   */
  function releaseFocus(event: MouseEvent): void {
    if (event.detail > 0 && event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
  }

  againBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onAgain();
  });
  nextBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onNext();
  });
  // One listener for the whole list instead of one per row.
  list.addEventListener("click", (event) => {
    const row = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button.row") : null;
    if (!row) return;
    if (event.detail > 0) row.blur();
    handlers.onJump(Number(row.dataset.index));
  });
  collapseBtn.addEventListener("click", (event) => setCollapsed(true, event.detail === 0));
  pill.addEventListener("click", (event) => {
    if (!off) return setCollapsed(false, event.detail === 0);
    // Starting always opens the full panel, even if it was shrunk on the last video.
    collapsed = false;
    releaseFocus(event);
    handlers.onStart();
  });
  stopBtn.addEventListener("click", (event) => {
    releaseFocus(event);
    handlers.onStop();
  });

  // Drag the header to move the panel off whatever it covers (theater mode, narrow windows, fullscreen).
  // The position is two CSS variables on the host, so the pill follows the panel.
  header.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) return;
    const box = panel.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY, top: box.top, right: window.innerWidth - box.right };
    const drag = (e: PointerEvent): void => {
      const top = dragTo(from.top, e.clientY - from.y, window.innerHeight - panelSettings.dragKeepVisiblePx);
      const right = dragTo(from.right, from.x - e.clientX, window.innerWidth - box.width);
      host.style.setProperty("--panel-top", `${top}px`);
      host.style.setProperty("--panel-right", `${right}px`);
    };
    const drop = (): void => {
      header.removeEventListener("pointermove", drag);
      header.removeEventListener("pointerup", drop);
      header.removeEventListener("pointercancel", drop);
    };
    header.addEventListener("pointermove", drag);
    header.addEventListener("pointerup", drop);
    header.addEventListener("pointercancel", drop);
    header.setPointerCapture(event.pointerId);
    // No text selection while dragging.
    event.preventDefault();
  });

  const handle: PanelHandle = {
    render,
    destroy(): void {
      document.removeEventListener("fullscreenchange", place);
      host.remove();
      if (mounted === handle) mounted = null;
    },
  };
  mounted = handle;
  place();
  // Something to look at straight away, before the first real render arrives.
  render({ status: "loading", moves: [] });
  return handle;
}

/** Removes the panel. Safe to call when there is none. */
export function unmountPanel(): void {
  mounted?.destroy();
  mounted = null;
  // Also clears a panel left behind by an older copy of the script (after an extension reload).
  document.getElementById(HOST_ID)?.remove();
}
