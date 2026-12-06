// The phone play page (index.html next to this file): plays a workout of one or more videos, each as my saved
// version, read from the link's #fragment, through one YouTube embedded player. Ready → Start → each part in my
// order at its speed → (next video, when the user says so) → Done.
// Phones cannot run the extension, so this page is all there is on a phone. It remembers only two small things on
// the phone (localStorage): whether the landscape timer is on and where it was dragged. The only request of its own
// is the video's picture from YouTube's image server (i.ytimg.com), shown before Start.

import {
  changesOf,
  clock,
  decodeWorkout,
  shortLinkId,
  firstStep,
  minutes,
  partProgress,
  planSeconds,
  secondsLeft,
  shortName,
  shortTitle,
  stepAt,
  workoutSeconds,
} from "../../features/play";
import type { Change, PlayPlan, Step, Workout } from "../../features/play";
import { readLink } from "../../lib/flowq-server";
import { createEmbed, EmbedState, watchUrl } from "../../lib/youtube-embed";
import type { EmbedPlayer } from "../../lib/youtube-embed";
import { playContent as text, playPageSettings as settings } from "./content";

type View = "loading" | "ready" | "playing" | "between" | "done" | "cant-play" | "bad-link" | "welcome";

const TICK_MS = 200;
/** YouTube's errors that mean the video can never play here (bad id, removed or private, embedding not allowed, no
 * referrer): no retry. Anything else after playback started gets `MAX_RETRIES` reloads at the current part. */
const NEVER_PLAYS = new Set([2, 100, 101, 150, 153, -1]);
const MAX_RETRIES = 2;
/** Loading this long without the time moving counts as stuck, and reloads (within `MAX_RETRIES`). */
const STALL_MS = 8000;
/** After Start, how long to wait for the video to play by itself before asking for a tap on it. */
const TAP_HINT_MS = 2500;
/** A seek counts as done once the time is this close to where it went, or after `SEEK_WAIT_MS`. */
const SEEK_NEAR = 1.5;
const SEEK_WAIT_MS = 2500;

const page = document.querySelector<HTMLElement>(".page")!;
const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => page.querySelector<T>(selector)!;

function setView(view: View): void {
  page.dataset.view = view;
  updateLandscape();
}

// ---- Landscape: decided here, not by one media query (that did not take on iPhone Chrome). Sideways means the
// orientation query says so or the window is wider than tall, and it is a phone (height up to 600 px). Checked on
// resize, orientationchange (again a moment later, when iOS has finished turning) and the visual viewport's resize.
const LANDSCAPE_MAX_HEIGHT = 600;
const orientationQuery = window.matchMedia("(orientation: landscape)");
let onLandscapeChange = (): void => undefined;
function isSideways(): boolean {
  const wide = orientationQuery.matches || window.innerWidth > window.innerHeight;
  return wide && Math.min(window.innerWidth, window.innerHeight) <= LANDSCAPE_MAX_HEIGHT;
}
/** Full screen asked for with the button (2026-12-06): the video alone on black even while the phone is upright. */
let immersive = false;
function updateLandscape(): void {
  const turned = isSideways();
  // Fill (crop to the screen) only makes sense with the phone actually sideways.
  if (turned) page.dataset.sideways = "1";
  else delete page.dataset.sideways;
  const sideways = turned || immersive;
  const was = page.dataset.landscape !== undefined;
  if (sideways) page.dataset.landscape = "1";
  else delete page.dataset.landscape;
  // While playing sideways only the video shows, on black, with nothing to scroll.
  const fill = sideways && (page.dataset.view === "playing" || page.dataset.view === "between");
  if (fill) document.documentElement.dataset.fill = "1";
  else delete document.documentElement.dataset.fill;
  if (sideways !== was) {
    if (fill) window.scrollTo(0, 0);
    if (fill && turned && page.dataset.iphone !== undefined) showFullHint();
    window.requestAnimationFrame(() => onLandscapeChange());
  }
}
for (const target of [window, window.visualViewport]) target?.addEventListener("resize", updateLandscape);
window.addEventListener("orientationchange", () => {
  updateLandscape();
  window.setTimeout(updateLandscape, 300);
});
orientationQuery.addEventListener("change", updateLandscape);

// ---- Full screen and Fill (2026-12-06, Rachel: "everyone wants to see it full"). The button asks the browser for
// real full screen and to turn sideways where it can (Android, iPad); on an iPhone, which allows neither for a page,
// the video still takes the whole screen on black, and turning the phone fills it. Sideways, the video fills the
// screen by default (cropping a little top and bottom); "Show whole video" brings back the black bars.
// An iPhone allows no full screen for a page, and in landscape Safari keeps its address and tab bars on top
// (Rachel's screenshot, 2026-12-06). There the video gets YouTube's own ⛶, which opens iOS's real full-screen player;
// the page's own Full screen button is hidden so there is one way, not two.
const isIPhone = /iPhone|iPod/.test(navigator.userAgent);
if (isIPhone) page.dataset.iphone = "1";
/** The iPhone hint "Tap ⛶ on the video for full screen", for a few seconds after turning sideways while playing. */
let fullHintTimer = 0;
function showFullHint(): void {
  const hint = page.querySelector<HTMLElement>(".fs-hint");
  if (!hint) return;
  hint.textContent = text.iphoneFullHint;
  page.dataset.fsHint = "1";
  window.clearTimeout(fullHintTimer);
  fullHintTimer = window.setTimeout(() => delete page.dataset.fsHint, settings.fullHintMs);
}
const FIT_KEY = "flowq.play.fit";
function readFit(): "fill" | "fit" {
  try {
    return localStorage.getItem(FIT_KEY) === "fit" ? "fit" : "fill";
  } catch {
    return "fill";
  }
}
function setFit(fit: "fill" | "fit"): void {
  page.dataset.fit = fit;
  fitButton.textContent = fit === "fill" ? text.showWhole : text.fillScreen;
  try {
    localStorage.setItem(FIT_KEY, fit);
  } catch {
    // Not remembered: fine.
  }
}
async function enterFullScreen(): Promise<void> {
  immersive = true;
  page.dataset.immersive = "1";
  updateLandscape();
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    await (root.requestFullscreen?.({ navigationUI: "hide" }) ?? root.webkitRequestFullscreen?.());
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o?.lock?.("landscape").catch(() => undefined);
  } catch {
    // An iPhone: no page full screen; the video already covers the screen.
  }
}
function leaveFullScreen(): void {
  immersive = false;
  delete page.dataset.immersive;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
  updateLandscape();
}
const fullButton = $(".fs-btn") as HTMLButtonElement;
const exitButton = $(".fs-exit") as HTMLButtonElement;
const fitButton = $(".fit-btn") as HTMLButtonElement;
fullButton.setAttribute("aria-label", text.fullScreen);
fullButton.title = text.fullScreen;
exitButton.setAttribute("aria-label", text.exitFullScreen);
exitButton.title = text.exitFullScreen;
fullButton.addEventListener("click", () => void enterFullScreen());
exitButton.addEventListener("click", leaveFullScreen);
fitButton.addEventListener("click", () => setFit(page.dataset.fit === "fill" ? "fit" : "fill"));
document.addEventListener("fullscreenchange", () => {
  // Left with the phone's own gesture or Esc: back to the page.
  if (!document.fullscreenElement && immersive) leaveFullScreen();
});
setFit(readFit());

// ---- Screen wake lock: kept while a workout plays, where the browser has it (not every phone does).
let wakeLock: { release(): Promise<void> } | null = null;
let wantAwake = false;
async function keepAwake(on: boolean): Promise<void> {
  wantAwake = on;
  const nav = navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } };
  if (on && !wakeLock && nav.wakeLock && document.visibilityState === "visible") {
    try {
      wakeLock = await nav.wakeLock.request("screen");
      page.dataset.awake = "1";
    } catch {
      page.dataset.awake = "0";
    }
  } else if (!on && wakeLock) {
    const lock = wakeLock;
    wakeLock = null;
    await lock.release().catch(() => undefined);
  }
}
// The browser drops the lock when the page is hidden; take it again on coming back.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && wantAwake) {
    wakeLock = null;
    void keepAwake(true);
  }
});

// ---- What this phone remembers. Storage can be missing or throw (private mode, blocked): the page then just forgets.
function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not kept; fine.
  }
}
function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// ---- The landscape timer: a small frosted chip, shown as soon as the phone is turned. A tap folds it into a small
// glass dot and back; drag it anywhere. Taps inside YouTube's frame never reach this page, so nothing here depends
// on them.
const chip = page.querySelector<HTMLElement>(".chip")!;
const safeBox = page.querySelector<HTMLElement>(".safe-box")!;
const sideways = (): boolean => page.dataset.landscape !== undefined;
type TimerLook = "chip" | "dot";
/** Set by the page for a workout of several videos: a tap on the chip also shows which video plays (taps on the
 * video itself go to YouTube's frame and never reach this page). */
let afterChipTap = (): void => undefined;
/** Set by the page for a workout: on turning the phone, show which video plays. */
let afterLandscape = (): void => undefined;

/** Where the chip was dragged, as a share of the free room left to right and top to bottom (so turning the phone or
 * a longer move name keeps it in the same corner). Null: the default top-right corner. */
type Spot = { x: number; y: number };
function savedSpot(): Spot | null {
  try {
    const spot = JSON.parse(recall(settings.chipKey) ?? "null") as Spot | null;
    return spot && typeof spot.x === "number" && typeof spot.y === "number" ? spot : null;
  } catch {
    return null;
  }
}
const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

function placeChip(spot: Spot | null = savedSpot()): void {
  const room = safeBox.getBoundingClientRect();
  if (!spot || !sideways() || room.width === 0) {
    chip.style.left = chip.style.top = chip.style.right = "";
    return;
  }
  const size = chip.getBoundingClientRect();
  chip.style.right = "auto";
  chip.style.left = `${room.left + clamp01(spot.x) * Math.max(0, room.width - size.width)}px`;
  chip.style.top = `${room.top + clamp01(spot.y) * Math.max(0, room.height - size.height)}px`;
}

function setTimer(look: TimerLook): void {
  page.dataset.timer = look;
  placeChip();
}

function setUpTimer(): void {
  // Only "dot" is kept as a choice; anything else (nothing saved, or an older "on" / "off") shows the chip.
  setTimer(recall(settings.timerKey) === "dot" ? "dot" : "chip");
  onLandscapeChange = () => {
    placeChip();
    afterLandscape();
  };
  window.addEventListener("resize", () => placeChip());

  // Drag by touch or pointer, anywhere on the chip, inside the safe area. A press that does not move is a tap: it
  // folds the chip into the dot or opens it again (the chip sits above the video, so the video never gets it).
  let press: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null;
  chip.addEventListener("pointerdown", (event) => {
    const box = chip.getBoundingClientRect();
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.left, top: box.top, moved: false };
    chip.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  chip.addEventListener("pointermove", (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.moved && Math.hypot(dx, dy) < settings.dragPx) return;
    press.moved = true;
    chip.classList.add("dragging");
    const room = safeBox.getBoundingClientRect();
    const size = chip.getBoundingClientRect();
    const left = Math.min(Math.max(press.left + dx, room.left), room.right - size.width);
    const top = Math.min(Math.max(press.top + dy, room.top), room.bottom - size.height);
    chip.style.right = "auto";
    chip.style.left = `${left}px`;
    chip.style.top = `${top}px`;
  });
  const release = (event: PointerEvent): void => {
    if (!press || event.pointerId !== press.id) return;
    if (press.moved) {
      const room = safeBox.getBoundingClientRect();
      const size = chip.getBoundingClientRect();
      const spot = {
        x: clamp01((size.left - room.left) / Math.max(1, room.width - size.width)),
        y: clamp01((size.top - room.top) / Math.max(1, room.height - size.height)),
      };
      remember(settings.chipKey, JSON.stringify({ x: +spot.x.toFixed(3), y: +spot.y.toFixed(3) }));
    } else {
      const look: TimerLook = page.dataset.timer === "dot" ? "chip" : "dot";
      setTimer(look);
      remember(settings.timerKey, look);
      afterChipTap();
    }
    chip.classList.remove("dragging");
    press = null;
  };
  chip.addEventListener("pointerup", release);
  chip.addEventListener("pointercancel", release);
}

// ---- Bottom sheets ("My version", "Videos"): close with ×, a tap outside, Escape or a swipe down. In landscape the
// Videos sheet is a text-only list on the right (CSS); it works the same.
const SWIPE_CLOSE_PX = 80;
interface Sheet {
  layer: HTMLElement;
  open(opener: HTMLElement): void;
  close(): void;
}
const sheets: Sheet[] = [];

function makeSheet(layer: HTMLElement): Sheet {
  const sheet = layer.querySelector<HTMLElement>(".sheet")!;
  const closeButton = layer.querySelector<HTMLElement>(".close")!;
  let opener: HTMLElement | null = null;
  const api: Sheet = {
    layer,
    open(from) {
      opener = from;
      layer.hidden = false;
      document.body.classList.add("sheet-open");
      sheet.scrollTop = 0;
      closeButton.focus({ preventScroll: true });
    },
    close() {
      if (layer.hidden) return;
      layer.hidden = true;
      sheet.style.transform = "";
      if (sheets.every((other) => other.layer.hidden)) document.body.classList.remove("sheet-open");
      opener?.focus({ preventScroll: true });
    },
  };
  closeButton.setAttribute("aria-label", text.sheet.close);
  closeButton.addEventListener("click", () => api.close());
  layer.querySelector(".scrim")!.addEventListener("click", () => api.close());
  // Swipe down from the top of the sheet: it follows the finger, and closes past `SWIPE_CLOSE_PX`.
  let from: number | null = null;
  let moved = 0;
  sheet.addEventListener("touchstart", (event) => {
    from = sheet.scrollTop <= 0 ? event.touches[0].clientY : null;
    moved = 0;
  }, { passive: true });
  sheet.addEventListener("touchmove", (event) => {
    if (from === null) return;
    moved = Math.max(0, event.touches[0].clientY - from);
    sheet.style.transform = moved > 0 ? `translateY(${moved}px)` : "";
  }, { passive: true });
  sheet.addEventListener("touchend", () => {
    if (from !== null && moved > SWIPE_CLOSE_PX) api.close();
    else sheet.style.transform = "";
    from = null;
  });
  sheets.push(api);
  return api;
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") sheets.forEach((sheet) => sheet.close());
});

function item(name: string, value: string, number?: number): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "item";
  if (number !== undefined) {
    const n = document.createElement("span");
    n.className = "order-number";
    n.textContent = String(number);
    li.append(n);
  }
  const label = document.createElement("span");
  label.className = "item-name one-line";
  label.textContent = name;
  label.title = name;
  li.append(label);
  if (value) {
    const v = document.createElement("span");
    v.className = "item-value";
    v.textContent = value;
    li.append(v);
  }
  return li;
}

// ---- The "My version" sheet: what the current video's version changes, read from the link.
const versionLayer = document.querySelector<HTMLElement>(".version-layer")!;
const versionSheet = makeSheet(versionLayer);
const v$ = <T extends HTMLElement = HTMLElement>(selector: string): T => versionLayer.querySelector<T>(selector)!;

const changeLine = (change: Change): [string, string] => {
  const words = text.sheet;
  if (change.kind === "skipped") return [change.name, words.skipped];
  if (change.kind === "speed") return [change.name, words.speed(change.speed)];
  if (change.kind === "repeat") return [change.name, words.repeat(change.times)];
  return [words.order, words.orderChanged];
};

function setOrderOpen(open: boolean): void {
  v$(".order-toggle").setAttribute("aria-expanded", String(open));
  v$(".order-label").textContent = open ? text.sheet.hideOrder : text.sheet.showOrder;
  v$(".order").hidden = !open;
}
v$(".sheet-title").textContent = text.sheet.title;
v$(".sheet-sub").textContent = text.sheet.sub;
v$(".order-toggle").addEventListener("click", () => setOrderOpen(v$(".order-toggle").getAttribute("aria-expanded") !== "true"));

function fillVersionSheet(plan: PlayPlan): void {
  const words = text.sheet;
  v$(".sheet-video").textContent = plan.title;
  const changes = changesOf(plan);
  v$(".changes").replaceChildren(...(changes.length > 0 ? changes.map((c) => item(...changeLine(c))) : [item(words.none, "")]));
  v$(".order").replaceChildren(
    ...plan.segments.map((seg, i) => item(seg.name, Math.abs(seg.speed - 1) > 0.001 ? words.speed(seg.speed) : "", i + 1)),
  );
  setOrderOpen(false);
}

// ---- The "Videos" sheet of a workout: done ✓, the one playing, the rest with their length. A tap plays that one.
const videosLayer = document.querySelector<HTMLElement>(".videos-layer")!;
const videosSheet = makeSheet(videosLayer);
videosLayer.querySelector(".sheet-title")!.textContent = text.videos.title;

/** Rows of a workout's videos: `current` is marked "Playing", `done` ones get ✓, `pick` makes them buttons. */
function videoRows(workout: Workout, current: number, done: Set<number>, pick?: (i: number) => void): HTMLLIElement[] {
  return workout.videos.map((plan, i) => {
    const name = shortTitle(plan.title);
    const value = done.has(i) && i !== current ? text.videos.done : i === current ? text.videos.playing : text.videos.length(minutes(planSeconds(plan)));
    const row = item(name, value, i + 1);
    row.classList.toggle("is-done", done.has(i) && i !== current);
    row.classList.toggle("is-current", i === current);
    if (pick) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "item-button";
      button.append(...row.childNodes);
      button.setAttribute("aria-current", String(i === current));
      button.addEventListener("click", () => pick(i));
      row.replaceChildren(button);
    }
    return row;
  });
}

/** The calm screen for no workout (welcome) or an unreadable link (bad-link). The reason only goes to the console. */
function showNote(view: "welcome" | "bad-link", problem = "", note?: string): void {
  $(".note-brand-name").textContent = text.brand;
  const old = /another version/.test(problem);
  $(".note-title").textContent = view === "welcome" ? text.welcomeTitle : old ? text.badLinkOld : text.badLink;
  $(".note-text").textContent = view === "welcome" ? text.welcomeText : (note ?? (old ? text.badLinkOldNote : text.badLinkNote));
  $(".note-foot").textContent = view === "welcome" ? text.welcomeFoot : "";
  if (problem) console.info("FlowQ link:", problem);
  setView(view);
}

function run(workout: Workout): void {
  const videos = workout.videos;
  const multi = videos.length > 1;
  if (multi) page.dataset.multi = "1";
  const totalMinutes = minutes(workoutSeconds(workout));
  const done = new Set<number>();
  let vi = 0;
  let plan = videos[0];
  let segs = plan.segments;
  /** The video the player holds: it starts with the first one cued. */
  let loaded = 0;
  let player: EmbedPlayer | null = null;
  let index = -1;
  let started = false;
  let finished = false;
  let seeking: { to: number; until: number } | null = null;
  let rateAskedAt = -1;
  let hintTimer = 0;
  let floatTimer = 0;
  /** Reloads after a mid-play error, for the current video, and the last time it was seen playing. */
  let retries = 0;
  let lastTime = 0;
  /** A start was tapped before the player was ready: start that video as soon as it is. */
  let startWhenReady: number | null = null;

  const name = multi ? workout.name : shortTitle(plan.title);
  document.title = `${name} · ${text.brand}`;
  const title = $(".title");
  title.textContent = name;
  title.title = multi ? workout.name : plan.title;
  $(".meta").textContent = multi
    ? text.workoutMeta(totalMinutes, shortTitle(videos[0].title))
    : text.meta(minutes(planSeconds(plan)), segs.length);
  const leftOut = $(".left-out");
  leftOut.hidden = workout.leftOut.length === 0;
  leftOut.textContent = text.videos.leftOut(workout.leftOut.map(shortTitle));

  const badge = $(".version-badge");
  $(".badge-text").textContent = text.myVersion;
  badge.setAttribute("aria-label", text.myVersionLabel);
  badge.addEventListener("click", () => versionSheet.open(badge));
  // In a workout, "My version" belongs to the video, so it sits by the video's own name under the picture.
  if (multi) $(".video-row").append(badge);
  const videosButton = $(".videos-button");
  const videoFloat = $(".video-float");
  const openVideos = (from: HTMLElement): void => {
    const current = page.dataset.view === "ready" ? -1 : page.dataset.view === "playing" ? vi : -1;
    videosLayer.querySelector(".video-list")!.replaceChildren(...videoRows(workout, current, done, pickVideo));
    videosSheet.open(from);
  };
  videosButton.addEventListener("click", () => openVideos(videosButton));
  videoFloat.addEventListener("click", () => openVideos(videoFloat));

  // The video's picture: the large one when the video has it, else the one every video has.
  const cover = $(".cover");
  cover.setAttribute("aria-label", text.coverLabel);
  const picture = cover.querySelector("img")!;
  let pictureId = "";
  const smaller = (): void => {
    if (!picture.src.endsWith("/hqdefault.jpg")) picture.src = thumbnail(pictureId, "hqdefault");
  };
  picture.addEventListener("error", smaller);
  // A video without the large picture gets YouTube's 120 px grey stand-in instead of an error.
  picture.addEventListener("load", () => {
    if (picture.naturalWidth <= 120) smaller();
  });

  // The bar under the row: one piece per move in my play order, as wide as its time; done pieces full, the current
  // one filling, the rest grey.
  $(".label-move").textContent = text.currentMove;
  $(".label-left").textContent = text.timeLeft;
  const bar = $(".bar");
  let pieces: HTMLElement[] = [];
  // One gradient over the whole bar (.bar-fill): masked to the pieces, so the gaps stay empty, and cut at the edge
  // of what has played. The pieces' places are measured from the layout (again when the bar's width or the video
  // changes).
  const fill = Object.assign(document.createElement("span"), { className: "bar-fill" });
  let measuredWidth = 0;
  const measure = (): void => {
    const width = bar.clientWidth;
    if (width === 0 || width === measuredWidth) return;
    measuredWidth = width;
    const pct = (px: number): string => `${((px / width) * 100).toFixed(3)}%`;
    const stops = pieces.flatMap((piece) => {
      const from = pct(piece.offsetLeft);
      const to = pct(piece.offsetLeft + piece.offsetWidth);
      return [`transparent ${from}`, `var(--op-text) ${from}`, `var(--op-text) ${to}`, `transparent ${to}`];
    });
    bar.style.setProperty("--gaps", `linear-gradient(90deg, ${stops.join(", ")})`);
  };
  let barIndex = -2;
  const setBar = (at: number, part: number): void => {
    measure();
    if (at !== barIndex) {
      pieces.forEach((piece, i) => {
        piece.classList.toggle("done", i < at);
        piece.classList.toggle("current", i === at);
      });
      barIndex = at;
    }
    const piece = pieces[at];
    const edge = !piece ? (at >= pieces.length ? 1 : 0) : (piece.offsetLeft + part * piece.offsetWidth) / Math.max(1, measuredWidth);
    bar.style.setProperty("--edge", `${(Math.min(1, Math.max(0, edge)) * 100).toFixed(2)}%`);
  };

  const open = $<HTMLAnchorElement>(".open");
  /** Shows video `i` on the page (name, picture, version, bar), without touching the player. */
  const show = (i: number): void => {
    vi = i;
    retries = 0;
    lastTime = 0;
    plan = videos[i];
    segs = plan.segments;
    index = -1;
    badge.hidden = !plan.edited;
    if (plan.edited) fillVersionSheet(plan);
    $(".video-name").textContent = shortTitle(plan.title);
    $(".video-name").title = plan.title;
    $(".move").textContent = "";
    pictureId = plan.videoId;
    picture.src = thumbnail(plan.videoId, "maxresdefault");
    pieces = segs.map((seg) => {
      const piece = document.createElement("span");
      piece.className = "piece";
      piece.style.setProperty("--len", ((seg.end - seg.start) / seg.speed).toFixed(1));
      return piece;
    });
    bar.replaceChildren(...pieces, fill);
    measuredWidth = 0;
    barIndex = -2;
    open.href = watchUrl(plan.videoId);
    if (i < videos.length - 1) page.dataset.hasNext = "1";
    else delete page.dataset.hasNext;
    const next = videos[i + 1];
    if (next) {
      const nextName = shortTitle(next.title);
      $(".next-button").textContent = text.videos.nextButton;
      $(".next-button").setAttribute("aria-label", text.videos.playNext(nextName));
      $(".next-float-text").textContent = text.videos.nextFloat(nextName);
    }
  };

  /** The view, and the labels that say where the workout is ("3 videos", "2 of 3"). */
  const view = (next: View): void => {
    setView(next);
    if (!multi) return;
    $(".videos-text").textContent = next === "ready" ? text.videos.count(videos.length) : text.videos.position(vi + 1, videos.length);
    $(".video-float-text").textContent = `${text.videos.position(vi + 1, videos.length)} · ${shortTitle(plan.title)}`;
  };
  /** In landscape, a workout shows "2 of 3 · Mobility Flow ▾" top left for a few seconds. */
  const showFloat = (): void => {
    if (!multi || page.dataset.view !== "playing" || !sideways()) return;
    page.dataset.float = "shown";
    window.clearTimeout(floatTimer);
    floatTimer = window.setTimeout(() => delete page.dataset.float, settings.floatMs);
  };
  afterChipTap = showFloat;
  afterLandscape = () => {
    if (sideways()) showFloat();
  };

  $(".start").textContent = text.start;
  $(".again").textContent = text.again;
  $(".hint").textContent = text.tapVideo;
  $(".cant-title").textContent = text.cantPlayNamed(name);
  open.textContent = text.openYouTube;
  $(".open-note").textContent = text.openYouTubeNote;
  show(0);
  setUpTimer();
  view("ready");

  const render = (t?: number): void => {
    const seg = segs[index];
    if (!seg) return;
    const time = t ?? player?.time() ?? seg.start;
    const left = clock(secondsLeft(seg, time));
    const move = $(".move");
    if (move.textContent !== seg.name) {
      move.textContent = seg.name;
      move.title = seg.name;
      $(".chip-name").textContent = shortName(seg.name);
      placeChip();
    }
    $(".clock").textContent = left;
    $(".chip-time").textContent = left;
    setBar(index, partProgress(seg, time));
    page.dataset.video = String(vi);
    page.dataset.index = String(index);
    page.dataset.rate = String(player?.rate() ?? "");
    page.dataset.time = time.toFixed(2);
    lastTime = time;
  };

  const finish = (): void => {
    finished = true;
    done.add(vi);
    setBar(segs.length, 0);
    player?.pause();
    const next = videos[vi + 1];
    if (multi && next) {
      // No auto-advance: the picture stays, and the next video waits for a tap.
      $(".between-title").textContent = text.videos.videoDone(shortTitle(plan.title));
      $(".between-next").textContent = text.videos.nextUp(shortTitle(next.title));
      $(".between-meta").textContent = text.videos.videoOf(vi + 2, videos.length, minutes(planSeconds(next)));
      cover.setAttribute("aria-label", text.videos.playNext(shortTitle(next.title)));
      view("between");
      return;
    }
    void keepAwake(false);
    cover.setAttribute("aria-label", text.again);
    if (multi) {
      $(".done-title").textContent = text.videos.workoutDone(totalMinutes);
      $(".done-line").textContent = "";
      $(".done-list").replaceChildren(...videoRows(workout, -1, done));
    } else {
      $(".done-title").textContent = text.done;
      $(".done-line").textContent = text.doneLine;
    }
    view("done");
  };

  const go = (step: Step): void => {
    if (step.kind === "stay") return;
    if (step.kind === "end") return finish();
    index = step.index;
    if (step.seek) {
      player?.seek(step.to);
      seeking = { to: step.to, until: Date.now() + SEEK_WAIT_MS };
    }
    if (player && Math.abs(player.rate() - step.speed) > 0.001) player.setRate(step.speed);
    rateAskedAt = index;
    render(step.seek ? step.to : undefined);
  };

  const askForTap = (): void => {
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      const state = player?.state();
      $(".hint").hidden = state === EmbedState.playing || state === EmbedState.buffering;
    }, TAP_HINT_MS);
  };

  /** Starts the video the player already holds (Start, or YouTube's own play button). */
  const begin = (fromPlayer: boolean): void => {
    if (!player) {
      // Tapped before the player was ready (slow network): show the playing screen now, start when it is ready.
      startWhenReady = vi;
      view("playing");
      return;
    }
    startWhenReady = null;
    started = true;
    finished = false;
    view("playing");
    void keepAwake(true);
    const first = firstStep(segs);
    if (fromPlayer && first.kind === "go" && Math.abs(player.time() - first.to) < SEEK_NEAR) {
      go({ ...first, seek: false });
    } else {
      go(first);
    }
    if (!fromPlayer) player.play();
    askForTap();
    showFloat();
  };

  /** Plays video `i` from its first kept part, in the same player (inside the user's tap, so iPhone allows it). */
  const playVideo = (i: number): void => {
    videosSheet.close();
    if (i === vi && loaded === i && !started) return begin(false);
    show(i);
    if (!player) {
      startWhenReady = i;
      view("playing");
      return;
    }
    const first = segs[0];
    player.load(plan.videoId, first.start);
    loaded = i;
    started = true;
    finished = false;
    view("playing");
    void keepAwake(true);
    // The player still reports the old video's time for a moment: wait for the new start before following it.
    seeking = { to: first.start, until: Date.now() + 2 * SEEK_WAIT_MS };
    go({ kind: "go", index: 0, seek: false, to: first.start, speed: first.speed });
    rateAskedAt = -1;
    askForTap();
    showFloat();
  };
  function pickVideo(i: number): void {
    if (i === vi && page.dataset.view === "playing") return videosSheet.close();
    playVideo(i);
  }

  /** Loads the same video again at the part it was in (after a mid-play error or a stall); false when used up. */
  const reload = (): boolean => {
    if (!player || index < 0 || retries >= MAX_RETRIES) return false;
    retries += 1;
    page.dataset.retries = String(retries);
    const seg = segs[index];
    const at = Math.min(Math.max(lastTime, seg.start), seg.end - 1);
    player.load(plan.videoId, at);
    seeking = { to: at, until: Date.now() + 2 * SEEK_WAIT_MS };
    rateAskedAt = -1;
    stall = null;
    return true;
  };
  /** Where and since when the video has been loading without moving. */
  let stall: { at: number; since: number } | null = null;

  const tick = (): void => {
    if (!player || !started || finished || index < 0) return;
    // Follow the video also while it is paused or loading: on a phone people often pause, drag YouTube's own bar,
    // then play. The time then stands still, so the countdown stays frozen until it plays again.
    const state = player.state();
    if (state !== EmbedState.playing && state !== EmbedState.paused && state !== EmbedState.buffering) return;
    const t = player.time();
    // Loading for long at the same spot (the network came back but YouTube did not): load it again there.
    if (state === EmbedState.buffering) {
      if (!stall || Math.abs(t - stall.at) > 0.05) stall = { at: t, since: Date.now() };
      else if (Date.now() - stall.since > STALL_MS && reload()) return;
    } else {
      stall = null;
    }
    if (seeking) {
      if (Math.abs(t - seeking.to) < SEEK_NEAR || Date.now() > seeking.until) seeking = null;
      else return;
    }
    const seg = segs[index];
    // Ask for the part's speed once per part (also when the part began with the user's own scrubbing).
    if (rateAskedAt !== index) {
      player.setRate(seg.speed);
      rateAskedAt = index;
    }
    const step = stepAt(segs, index, t);
    if (step.kind !== "stay") go(step);
    else render(t);
  };

  const startAgain = (): void => {
    done.clear();
    if (multi) playVideo(0);
    else begin(false);
  };
  const playNext = (): void => {
    if (videos[vi + 1]) playVideo(vi + 1);
  };
  $(".start").addEventListener("click", () => begin(false));
  $(".again").addEventListener("click", startAgain);
  $(".next-button").addEventListener("click", playNext);
  $(".next-float").addEventListener("click", playNext);
  cover.addEventListener("click", () => {
    const now = page.dataset.view;
    if (now === "between") playNext();
    else if (now === "done") startAgain();
    else begin(false);
  });

  createEmbed($("#player"), {
    fullscreenButton: isIPhone,
    videoId: videos[0].videoId,
    start: videos[0].segments[0].start,
    onReady: (p) => {
      player = p;
      window.setInterval(tick, TICK_MS);
      if (startWhenReady !== null) {
        const i = startWhenReady;
        startWhenReady = null;
        if (i === loaded) begin(false);
        else playVideo(i);
      }
    },
    onState: (state) => {
      page.dataset.state = String(state);
      if (state === EmbedState.playing || state === EmbedState.paused) showFloat();
      if (state === EmbedState.playing) {
        $(".hint").hidden = true;
        // Played with YouTube's own button instead of Start (or again after Done): same as Start.
        if (!started || (finished && page.dataset.view === "done" && !multi)) begin(true);
      }
      // The video's own end: the current part is over (a repeat may still come after it).
      // A load that stalls can report "ended" at 0: only an end at or past the current part's start counts.
      if (state === EmbedState.ended && started && !finished && index >= 0 && (player?.time() ?? 0) >= segs[index].start) {
        go(stepAt(segs, index, segs[index].end));
        if (!finished) player?.play();
      }
      if (index >= 0 && !finished) render();
    },
    onError: (code) => {
      page.dataset.error = String(code);
      // A hiccup while it was playing (YouTube's 5, a network drop): load the same video again at the part it was
      // in, at most twice. An error before it ever played, or one that says it never can, is final.
      if (started && !finished && index >= 0 && !NEVER_PLAYS.has(code) && reload()) return;
      void keepAwake(false);
      $(".cant-title").textContent = text.cantPlayNamed(shortTitle(plan.title));
      view("cant-play");
    },
  });
}

function thumbnail(videoId: string, size: "maxresdefault" | "hqdefault"): string {
  return `https://i.ytimg.com/vi/${videoId}/${size}.jpg`;
}

/** A routine kept on FlowQ's server (`#r=<id>`, 2026-12-06) is read from there first; the page shows Loading meanwhile. */
async function open(hash: string): Promise<void> {
  // No fragment at all: someone opened fitq.app (or /play/) by itself. That is a welcome, not a broken link.
  if (hash.replace(/^#/, "").trim() === "") return showNote("welcome");
  const id = shortLinkId(hash);
  let fragment = hash;
  if (id) {
    const kept = await readLink(id);
    if (!kept.ok) return showNote("bad-link", kept.problem, text.shortLinkNote);
    fragment = kept.fragment;
  }
  const read = decodeWorkout(fragment);
  if (read.ok) run(read.workout);
  else showNote("bad-link", read.problem);
}
void open(window.location.hash);

// A new link opened in the same tab (only the #fragment changed): start over with it.
window.addEventListener("hashchange", () => window.location.reload());
