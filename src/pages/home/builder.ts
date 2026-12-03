// The class builder on the home page (issue #31): the list of classes, and for the open class a strip of its videos
// on top (drag or arrow keys to reorder, click to select, drop or paste a link to add), a scrubber across the whole
// class, and the selected video's moves below as the same edit list the YouTube card uses.
// Decisions live in builder-view.ts (pure, tested); words and settings in content.ts. Everything stored goes
// through the classes feature and the edit feature; the edit list is the card's own, imported from the panel.
// Built with textContent only: titles come from YouTube.

import {
  classText,
  deleteClass,
  listClasses,
  runUrl,
  saveAddVideo,
  saveMoveVideo,
  saveNewClass,
  saveRemoveVideo,
  saveRename,
  saveRun,
  startRun,
  versionSeconds,
  type WorkoutClass,
} from "../../features/classes";
import { loadVersion, playOrder, saveVersion, type VideoVersion } from "../../features/edit";
import type { Move } from "../../shared/types";
import { createEditList, type EditListHandle } from "../../features/panel/edit-list";
import { describeEditList, dropIndex, type EditAction } from "../../features/panel/edit-view";
import { createFigure, setPose } from "../../features/panel/figures";
import { applyEdit } from "../../features/panel/my-version";
import { readMyVersions, recordMyVersion, type MyVersionEntry } from "../../features/panel/my-versions";
import panelStyles from "../../features/panel/panel-v2.css";
import { changedCount } from "../../features/panel/wiring-view";
import {
  adjustedChanged,
  blockViews,
  builderLength,
  builderMeta,
  buildTimeline,
  pointAt,
  readDroppedLink,
  scrubLabel,
  segmentAt,
  startFraction,
  stripKeyMove,
  type BlockView,
  type KnownVideo,
  type ScrubPoint,
  type Timeline,
} from "./builder-view";
import { builderSettings, builderText, homeSettings, libraryText } from "./content";
import { classRow } from "./view";

// --- Small DOM helpers -------------------------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, label?: string): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  return b;
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Edit list styles inside its shadow root: the card's own CSS, plus room for a long list on a page. */
const listStyles = `${panelStyles}
.moves { font-family: var(--op-font); font-size: var(--op-size-md); color: var(--op-text); }
.list { max-height: none; overflow: visible; padding-top: 0; }
.moves-title { margin: 0 0 var(--op-space-1); color: var(--op-text-muted); font-size: var(--op-size-sm);
  font-weight: var(--op-weight-bold); letter-spacing: 0.06em; text-transform: uppercase; }
`;

/** A saved version and the moves it was read with (the home page has no cutter; see loadSaved). */
interface Saved {
  version: VideoVersion;
  moves: Move[];
}

/**
 * My saved version of a video, or null when there is none (never edited on its card, so not cut here yet).
 * The home page has no cut of its own, so it asks the edit feature twice: first against no moves (everything saved
 * comes back as `dropped`, which gives the saved moves), then against those moves, which keeps every change.
 */
async function loadSaved(videoId: string): Promise<Saved | null> {
  const first = await loadVersion(videoId, []);
  if (!first.fromSaved) return null;
  const moves = first.dropped
    .filter((step) => step.copyOf === null)
    .map((step) => ({ ...step.move }))
    .sort((a, b) => a.start - b.start);
  if (moves.length === 0) return null;
  const full = await loadVersion(videoId, moves);
  return full.fromSaved ? { version: full.version, moves } : null;
}

// --- The builder -------------------------------------------------------------------------------

export function mountClassBuilder(): { refresh: () => Promise<void> } {
  const tabs = byId<HTMLDivElement>("class-tabs");
  const empty = byId<HTMLParagraphElement>("classes-empty");
  const builder = byId<HTMLDivElement>("builder");
  const nameInput = byId<HTMLInputElement>("class-name");
  const meta = byId<HTMLParagraphElement>("class-meta");
  const startBtn = byId<HTMLButtonElement>("start-class");
  const strip = byId<HTMLOListElement>("strip");
  const scrubber = byId<HTMLDivElement>("scrubber");
  const scrubTrack = byId<HTMLDivElement>("scrub-track");
  const scrubThumb = byId<HTMLDivElement>("scrub-thumb");
  const scrubText = byId<HTMLParagraphElement>("scrub-label");
  const message = byId<HTMLParagraphElement>("builder-message");
  const live = byId<HTMLParagraphElement>("builder-live");
  const selectedBox = byId<HTMLDivElement>("selected");
  const selectedTitle = byId<HTMLParagraphElement>("selected-title");
  const selectedMeta = byId<HTMLParagraphElement>("selected-meta");
  const openBtn = byId<HTMLAnchorElement>("selected-open");
  const removeBtn = byId<HTMLButtonElement>("selected-remove");
  const movesHost = byId<HTMLDivElement>("moves-host");
  const notCut = byId<HTMLDivElement>("not-cut");
  const notCutOpen = byId<HTMLAnchorElement>("not-cut-open");
  const deleteBtn = byId<HTMLButtonElement>("delete-class");
  const section = byId<HTMLElement>("classes");

  // The not-cut message carries a calm standing figure.
  const notCutFigure = createFigure("not-cut-figure");
  setPose(notCutFigure, "stand");
  notCut.prepend(notCutFigure);

  // The edit list lives in a shadow root, so the card's CSS styles it exactly as on YouTube and nothing leaks.
  const shadow = movesHost.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = listStyles;
  const movesBox = el("div", "moves");
  shadow.append(style, movesBox);

  let classes: WorkoutClass[] = [];
  let openId: string | null = null;
  let selected = 0;
  let known: Record<string, KnownVideo & { changed: number }> = {};
  let knownEntries: Record<string, MyVersionEntry> = {};
  const saved = new Map<string, Saved | null>();
  let editList: EditListHandle | null = null;
  let editListVideo = "";
  let timeline: Timeline = { spans: [], total: 0 };
  let blocks: BlockView[] = [];
  let scrub: ScrubPoint | null = null;
  let messageTimer: ReturnType<typeof setTimeout> | undefined;
  let deleteArmed = false;
  let deleteTimer: ReturnType<typeof setTimeout> | undefined;

  const openClass = (): WorkoutClass | null => classes.find((c) => c.id === openId) ?? null;
  const say = (text: string): void => {
    live.textContent = "";
    live.textContent = text;
  };
  function showMessage(text: string): void {
    clearTimeout(messageTimer);
    message.textContent = text;
    message.hidden = text === "";
    if (text) messageTimer = setTimeout(() => showMessage(""), builderSettings.messageMs);
  }

  function readHash(): string | null {
    const params = new URLSearchParams(location.hash.slice(1));
    return params.get(builderSettings.hashKey);
  }
  function writeHash(id: string | null): void {
    const url = new URL(location.href);
    url.hash = id ? new URLSearchParams({ [builderSettings.hashKey]: id }).toString() : "";
    history.replaceState(null, "", url.toString());
  }

  // --- Loading ---

  async function loadKnown(): Promise<void> {
    const entries = await readMyVersions();
    knownEntries = Object.fromEntries(entries.map((e) => [e.videoId, e]));
    known = Object.fromEntries(
      entries.map((e) => [e.videoId, { title: e.title, author: e.author, durationSeconds: e.durationSeconds, changed: e.changed }]),
    );
  }

  async function loadVersionsFor(cls: WorkoutClass | null, fresh: boolean): Promise<void> {
    if (!cls) return;
    if (fresh) saved.clear();
    const ids = [...new Set(cls.items.map((i) => i.videoId))].filter((id) => !saved.has(id));
    const found = await Promise.all(ids.map((id) => loadSaved(id).catch(() => null)));
    ids.forEach((id, i) => saved.set(id, found[i]));
  }

  async function refresh(): Promise<void> {
    const [list] = await Promise.all([listClasses(), loadKnown().catch(() => {})]);
    classes = list;
    if (!classes.some((c) => c.id === openId)) {
      const fromHash = readHash();
      openId = classes.find((c) => c.id === fromHash)?.id ?? classes[0]?.id ?? null;
    }
    await loadVersionsFor(openClass(), true);
    draw();
  }

  // --- Drawing ---

  function versionsMap(): Record<string, VideoVersion | null> {
    return Object.fromEntries([...saved.entries()].map(([id, s]) => [id, s?.version ?? null]));
  }

  function drawTabs(): void {
    const versionSecs = Object.fromEntries(Object.values(knownEntries).map((e) => [e.videoId, e.seconds]));
    const items = classes.map((cls) => {
      const row = classRow(cls, versionSecs);
      const tab = button("class-tab", "");
      tab.setAttribute("aria-pressed", String(cls.id === openId));
      tab.append(el("span", "class-tab-name", row.name), el("span", "class-tab-meta", row.meta));
      tab.addEventListener("click", () => void open(cls.id));
      return tab;
    });
    const add = button("class-tab new", builderText.newClass, builderText.newClassLabel);
    add.addEventListener("click", () => void newClass());
    tabs.replaceChildren(...items, add);
    empty.hidden = classes.length > 0;
    empty.textContent = builderText.noClasses;
  }

  function draw(): void {
    drawTabs();
    const cls = openClass();
    builder.hidden = !cls;
    if (!cls) return;
    writeHash(cls.id);
    if (document.activeElement !== nameInput) nameInput.value = cls.name;
    selected = Math.min(Math.max(0, selected), Math.max(0, cls.items.length - 1));
    drawStrip(cls);
    drawSelected(cls);
  }

  /** Redraws what depends on lengths: the meta line, the blocks and the scrubber. */
  function drawStrip(cls: WorkoutClass, focusIndex?: number): void {
    const length = builderLength(cls, versionsMap(), known);
    meta.textContent = builderMeta(cls, length);
    startBtn.disabled = cls.items.length === 0;
    startBtn.setAttribute("aria-label", libraryText.startLabel(cls.name));
    blocks = blockViews(cls, length, known);
    timeline = buildTimeline(
      length.items.map((i) => i.seconds),
      cls.restSeconds,
    );

    const nodes: HTMLLIElement[] = [];
    blocks.forEach((block, i) => {
      if (i > 0 && cls.restSeconds > 0) {
        const clock = formatRest(cls.restSeconds);
        const rest = el("li", "rest-chip", builderText.restChip(clock));
        rest.setAttribute("aria-label", builderText.restLabel(clock));
        nodes.push(rest);
      }
      nodes.push(blockElement(block, i, cls));
    });
    const drop = el("li", "drop-zone");
    drop.id = "drop-zone";
    const dropTitle = el("p", "drop-title", builderText.dropTitle);
    const dropHint = el("p", "drop-hint", builderText.dropHint);
    const dropInput = el("input", "drop-input");
    dropInput.type = "url";
    dropInput.placeholder = "youtube.com/watch?v=…";
    dropInput.setAttribute("aria-label", builderText.dropLabel);
    dropInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      void addFromLink(readDroppedLink("", dropInput.value));
      dropInput.value = "";
    });
    drop.append(dropTitle, dropHint, dropInput);
    nodes.push(drop);
    strip.replaceChildren(...nodes);
    if (cls.items.length === 0) {
      const hint = el("li", "strip-empty muted small", builderText.emptyClass);
      strip.prepend(hint);
    }
    const block = blocks[selected];
    selectedMeta.textContent = block ? [block.creator, block.length].filter(Boolean).join(" · ") : "";
    if (focusIndex !== undefined) strip.querySelector<HTMLElement>(`.block[data-index="${focusIndex}"] .block-btn`)?.focus();
    drawScrubber();
  }

  const formatRest = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  function blockElement(block: BlockView, index: number, cls: WorkoutClass): HTMLLIElement {
    const li = el("li", "block");
    li.dataset.index = String(index);
    li.style.flexGrow = String(block.weight);
    const btn = button("block-btn", "", builderText.blockLabel(index + 1, cls.items.length, block.title, block.lengthKnown ? block.length : builderText.unknownLengthLabel));
    btn.setAttribute("aria-pressed", String(index === selected));
    const cover = el("div", "block-cover");
    const img = el("img", "cover-img");
    img.src = block.cover;
    img.alt = "";
    img.draggable = false;
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => img.remove());
    const badge = el("span", "block-length", block.length);
    cover.append(img, badge);
    const text = el("div", "block-text");
    text.append(el("p", "block-title", block.title), el("p", "block-creator", block.creator || " "));
    btn.append(cover, text);
    btn.addEventListener("keydown", (event) => {
      const to = stripKeyMove(event.key, index, cls.items.length);
      if (to === null) return;
      event.preventDefault();
      void moveVideo(index, to, true);
    });
    btn.addEventListener("pointerdown", (event) => startBlockDrag(event, li, index));
    li.append(btn);
    return li;
  }

  /** Pointer drag on the strip: a click selects; moving more than a few pixels drags, with a pink line where it lands. */
  function startBlockDrag(event: PointerEvent, li: HTMLLIElement, index: number): void {
    if (event.button !== 0) return;
    const btn = event.currentTarget as HTMLElement;
    const startX = event.clientX;
    let dragging = false;
    let to = index;
    const blocksNow = (): HTMLElement[] => [...strip.querySelectorAll<HTMLElement>(".block")];

    const move = (e: PointerEvent): void => {
      const dx = e.clientX - startX;
      if (!dragging && Math.abs(dx) < 6) return;
      if (!dragging) {
        dragging = true;
        btn.setPointerCapture(e.pointerId);
        li.classList.add("is-dragging");
      }
      li.style.transform = `translateX(${dx}px)`;
      const all = blocksNow();
      const middles = all.map((b) => {
        const box = b.getBoundingClientRect();
        const shift = b === li ? dx : 0;
        return box.left - shift + box.width / 2;
      });
      to = dropIndex(middles, e.clientX, index);
      const others = all.filter((b) => b !== li);
      others.forEach((b, i) => {
        b.classList.toggle("drop-before", i === to);
        b.classList.toggle("drop-after", to === others.length && i === others.length - 1);
      });
    };
    const end = (e: PointerEvent, cancelled: boolean): void => {
      btn.removeEventListener("pointermove", move);
      btn.removeEventListener("pointerup", up);
      btn.removeEventListener("pointercancel", cancel);
      li.classList.remove("is-dragging");
      li.style.transform = "";
      for (const b of blocksNow()) b.classList.remove("drop-before", "drop-after");
      if (!dragging) {
        if (!cancelled && e.type === "pointerup") select(index);
        return;
      }
      if (!cancelled && to !== index) void moveVideo(index, to, false);
    };
    const up = (e: PointerEvent): void => end(e, false);
    const cancel = (e: PointerEvent): void => end(e, true);
    btn.addEventListener("pointermove", move);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", cancel);
  }

  // --- Scrubber ---

  function drawScrubber(): void {
    const segments = timeline.spans.map((span) => {
      const part = el("span", `scrub-part ${span.kind}`);
      part.style.flexGrow = String(span.end - span.start);
      if (span.kind === "video") part.classList.toggle("is-selected", span.index === selected);
      return part;
    });
    scrubTrack.replaceChildren(...segments);
    scrubber.hidden = timeline.spans.length === 0;
    // A scrub point from an older layout may now be past the end; start again at the selected video.
    if (scrub && scrub.at > timeline.total) scrub = null;
    setThumb(scrub ? scrub.at / timeline.total : startFraction(timeline, selected));
  }

  function setThumb(fraction: number): void {
    const point = pointAt(timeline, fraction);
    scrubThumb.style.left = `${Math.min(1, Math.max(0, fraction)) * 100}%`;
    const label = scrubLabel(point, blocks.map((b) => b.title));
    scrubText.textContent = label;
    scrubber.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
    scrubber.setAttribute("aria-valuetext", label);
  }

  function scrubTo(fraction: number): void {
    const point = pointAt(timeline, fraction);
    scrub = point;
    setThumb(fraction);
    if (point?.kind === "video" && point.index !== selected) {
      selected = point.index;
      markSelected();
      const cls = openClass();
      if (cls) drawSelected(cls);
    } else {
      drawMoves();
    }
  }

  scrubber.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    scrubber.setPointerCapture(event.pointerId);
    const at = (e: PointerEvent): void => {
      const box = scrubTrack.getBoundingClientRect();
      scrubTo((e.clientX - box.left) / Math.max(1, box.width));
    };
    at(event);
    const up = (): void => {
      scrubber.removeEventListener("pointermove", at);
      scrubber.removeEventListener("pointerup", up);
      scrubber.removeEventListener("pointercancel", up);
    };
    scrubber.addEventListener("pointermove", at);
    scrubber.addEventListener("pointerup", up);
    scrubber.addEventListener("pointercancel", up);
  });
  scrubber.addEventListener("keydown", (event) => {
    if (timeline.total <= 0) return;
    const now = scrub ? scrub.at : startFraction(timeline, selected) * timeline.total;
    const step = event.shiftKey ? 60 : 15;
    const next =
      event.key === "ArrowRight" ? now + step : event.key === "ArrowLeft" ? now - step : event.key === "Home" ? 0 : event.key === "End" ? timeline.total : null;
    if (next === null) return;
    event.preventDefault();
    scrubTo(next / timeline.total);
  });

  function markSelected(): void {
    strip.querySelectorAll<HTMLElement>(".block").forEach((b) => {
      b.querySelector(".block-btn")?.setAttribute("aria-pressed", String(Number(b.dataset.index) === selected));
    });
    scrubTrack.querySelectorAll<HTMLElement>(".scrub-part.video").forEach((p, i) => p.classList.toggle("is-selected", i === selected));
  }

  function select(index: number): void {
    selected = index;
    scrub = null;
    markSelected();
    setThumb(startFraction(timeline, selected));
    const cls = openClass();
    if (cls) drawSelected(cls);
  }

  // --- The selected video and its moves ---

  function drawSelected(cls: WorkoutClass): void {
    const item = cls.items[selected];
    selectedBox.hidden = !item;
    if (!item) return;
    const block = blocks[selected];
    selectedTitle.textContent = block?.title ?? item.videoId;
    selectedMeta.textContent = [block?.creator, block?.length].filter(Boolean).join(" · ");
    const watch = homeSettings.watchUrl(item.videoId);
    openBtn.href = watch;
    notCutOpen.href = watch;
    removeBtn.setAttribute("aria-label", builderText.removeVideoLabel(block?.title ?? item.videoId));
    const has = saved.get(item.videoId);
    notCut.hidden = Boolean(has);
    movesHost.hidden = !has;
    drawMoves();
  }

  function drawMoves(): void {
    const cls = openClass();
    const item = cls?.items[selected];
    const has = item ? saved.get(item.videoId) : null;
    if (!item || !has) return;
    if (!editList || editListVideo !== item.videoId) {
      editList?.destroy();
      editList = createEditList(
        (action) => void edit(item.videoId, action),
        say,
        () => {},
        () => {},
      );
      editListVideo = item.videoId;
      // "Reset to original" stays on the card: this page cannot tell which parts are talk, so it could not reset
      // the way the card does (see docs/DECISIONS.md).
      movesBox.replaceChildren(el("p", "moves-title", builderText.movesTitle), editList.list, editList.note);
    }
    const segments = playOrder(has.moves, has.version).segments;
    const current = scrub?.kind === "video" && scrub.index === selected ? segmentAt(segments, scrub.offset) : -1;
    editList.update(describeEditList(has.version, segments, current, false));
  }

  async function edit(videoId: string, action: EditAction): Promise<void> {
    const has = saved.get(videoId);
    if (!has) return;
    if (action.type === "play") {
      const step = has.version.steps.find((s) => s.id === action.id);
      const url = new URL(homeSettings.watchUrl(videoId));
      if (step) url.searchParams.set("t", `${Math.floor(step.move.start)}s`);
      window.open(url.toString(), "_blank", "noopener");
      return;
    }
    const next = applyEdit(has.version, action);
    if (next === has.version) return;
    const before = changedCount(has.version);
    saved.set(videoId, { version: next, moves: has.moves });
    const cls = openClass();
    if (cls) drawStrip(cls);
    drawMoves();
    try {
      await saveVersion(next);
      const entry = knownEntries[videoId];
      const item = cls?.items.find((i) => i.videoId === videoId);
      await recordMyVersion({
        videoId,
        title: entry?.title || item?.title || "",
        author: entry?.author || item?.creator || "",
        durationSeconds: entry?.durationSeconds || item?.durationSeconds || 0,
        changed: adjustedChanged(entry?.changed, before, changedCount(next)),
        seconds: versionSeconds(next) ?? 0,
        updatedAt: Date.now(),
      });
      await loadKnown().catch(() => {});
      drawTabs();
    } catch {
      showMessage(builderText.saveFailed);
    }
  }

  // --- Changes to classes ---

  function replace(cls: WorkoutClass): void {
    classes = [cls, ...classes.filter((c) => c.id !== cls.id)];
  }

  async function open(id: string): Promise<void> {
    openId = id;
    selected = 0;
    scrub = null;
    resetDelete();
    await loadVersionsFor(openClass(), false);
    draw();
    // A class switch always shows its own name, even while the name field still has focus.
    nameInput.value = openClass()?.name ?? "";
  }

  async function newClass(): Promise<void> {
    const cls = await saveNewClass(classText.defaultName);
    classes = [cls, ...classes];
    await open(cls.id);
    nameInput.focus();
    nameInput.select();
  }

  async function moveVideo(from: number, to: number, byKeyboard: boolean): Promise<void> {
    const cls = openClass();
    if (!cls) return;
    const result = await saveMoveVideo(cls.id, from, to);
    if (!result.ok) return showMessage(result.problem);
    replace(result.cls);
    // The selection follows the video it was on.
    if (selected === from) selected = to;
    else if (from < selected && to >= selected) selected -= 1;
    else if (from > selected && to <= selected) selected += 1;
    scrub = null;
    const title = blocks[from]?.title ?? "";
    drawTabs();
    drawStrip(result.cls, byKeyboard ? to : undefined);
    drawSelected(result.cls);
    say(builderText.movedTo(title, to + 1, result.cls.items.length));
  }

  async function ensureClass(): Promise<WorkoutClass> {
    const cls = openClass();
    if (cls) return cls;
    const made = await saveNewClass(classText.defaultName);
    classes = [made, ...classes];
    openId = made.id;
    return made;
  }

  async function addFromLink(parsed: ReturnType<typeof readDroppedLink>): Promise<void> {
    if (!parsed.ok) return showMessage(parsed.problem);
    const cls = await ensureClass();
    const info = known[parsed.videoId];
    const result = await saveAddVideo(
      cls.id,
      parsed.videoId,
      info ? { title: info.title, creator: info.author, durationSeconds: info.durationSeconds } : {},
    );
    if (!result.ok) return showMessage(result.problem);
    replace(result.cls);
    selected = result.cls.items.length - 1;
    scrub = null;
    await loadVersionsFor(result.cls, false);
    draw();
    const title = blocks[selected]?.title ?? parsed.videoId;
    showMessage(builderText.added(title));
    say(builderText.added(title));
  }

  removeBtn.addEventListener("click", () => {
    const cls = openClass();
    if (!cls) return;
    void saveRemoveVideo(cls.id, selected).then((result) => {
      if (!result.ok) return showMessage(result.problem);
      replace(result.cls);
      scrub = null;
      draw();
    });
  });

  nameInput.addEventListener("change", () => {
    const cls = openClass();
    if (!cls) return;
    void saveRename(cls.id, nameInput.value).then((result) => {
      if (!result.ok) return showMessage(result.problem);
      replace(result.cls);
      nameInput.value = result.cls.name;
      drawTabs();
      startBtn.setAttribute("aria-label", libraryText.startLabel(result.cls.name));
    });
  });
  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") nameInput.blur();
  });

  startBtn.addEventListener("click", () => {
    const cls = openClass();
    const run = cls ? startRun(cls) : null;
    const url = cls && run ? runUrl(cls, run) : null;
    if (!run || !url) return;
    // Saved too, in case YouTube drops the address fragment while it opens the video.
    void saveRun(run)
      .catch(() => {})
      .then(() => window.open(url, "_blank", "noopener"));
  });

  function resetDelete(): void {
    deleteArmed = false;
    clearTimeout(deleteTimer);
    deleteBtn.textContent = builderText.deleteClass;
  }
  deleteBtn.addEventListener("click", () => {
    const cls = openClass();
    if (!cls) return;
    if (!deleteArmed) {
      deleteArmed = true;
      deleteBtn.textContent = builderText.deleteConfirm;
      say(builderText.deleteConfirm);
      deleteTimer = setTimeout(resetDelete, builderSettings.deleteConfirmMs);
      return;
    }
    resetDelete();
    void deleteClass(cls.id).then(() => {
      classes = classes.filter((c) => c.id !== cls.id);
      openId = classes[0]?.id ?? null;
      selected = 0;
      scrub = null;
      if (!openId) writeHash(null);
      return open(openId ?? "");
    });
  });

  // --- Adding by drop or paste, anywhere on the page ---

  const carriesLink = (event: DragEvent): boolean => {
    const types = event.dataTransfer?.types ?? [];
    return types.includes("text/uri-list") || types.includes("text/plain");
  };
  let dragDepth = 0;
  document.addEventListener("dragenter", (event) => {
    if (!carriesLink(event)) return;
    event.preventDefault();
    dragDepth += 1;
    section.classList.add("is-link-over");
    setDropText(true);
  });
  document.addEventListener("dragover", (event) => {
    if (!carriesLink(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  });
  const endLinkDrag = (): void => {
    dragDepth = 0;
    section.classList.remove("is-link-over");
    setDropText(false);
  };
  document.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) endLinkDrag();
  });
  document.addEventListener("drop", (event) => {
    if (!carriesLink(event)) return;
    event.preventDefault();
    endLinkDrag();
    const data = event.dataTransfer;
    void addFromLink(readDroppedLink(data?.getData("text/uri-list") ?? "", data?.getData("text/plain") ?? ""));
  });
  function setDropText(active: boolean): void {
    const title = document.querySelector<HTMLElement>("#drop-zone .drop-title");
    if (title) title.textContent = active ? builderText.dropActive : builderText.dropTitle;
  }

  document.addEventListener("paste", (event) => {
    // Typing a class name stays typing; anywhere else, a pasted link is added to the open class.
    if (event.target === nameInput) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    const uris = event.clipboardData?.getData("text/uri-list") ?? "";
    if (!text.trim() && !uris.trim()) return;
    event.preventDefault();
    void addFromLink(readDroppedLink(uris, text));
  });

  return { refresh };
}
