// The phone play page (index.html next to this file): plays one video as my saved version, read from the link's
// #fragment, through YouTube's embedded player. Ready → Start → each part in my order at its speed → Done.
// Phones cannot run the extension, so this page is all there is on a phone. No storage; the only request of its own
// is the video's picture from YouTube's image server (i.ytimg.com), shown before Start.

import { changesOf, clock, decodePlay, firstStep, minutes, partProgress, planSeconds, secondsLeft, stepAt } from "../../features/play";
import type { Change, PlayPlan, Step } from "../../features/play";
import { createEmbed, EmbedState, watchUrl } from "../../lib/youtube-embed";
import type { EmbedPlayer } from "../../lib/youtube-embed";
import { playContent as text } from "./content";

type View = "loading" | "ready" | "playing" | "done" | "cant-play" | "bad-link";

const TICK_MS = 200;
/** After Start, how long to wait for the video to play by itself before asking for a tap on it. */
const TAP_HINT_MS = 2500;
/** A seek counts as done once the time is this close to where it went, or after `SEEK_WAIT_MS`. */
const SEEK_NEAR = 1.5;
const SEEK_WAIT_MS = 2500;

const page = document.querySelector<HTMLElement>(".page")!;
const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => page.querySelector<T>(selector)!;

function setView(view: View): void {
  page.dataset.view = view;
}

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

// ---- The "My version" sheet: what this version changes, read from the link. Closes with ×, a tap outside, Escape
// or a swipe down. Nothing in it changes how the workout plays.
const SWIPE_CLOSE_PX = 80;
const layer = document.querySelector<HTMLElement>(".sheet-layer")!;
const sheet = layer.querySelector<HTMLElement>(".sheet")!;
const in$ = <T extends HTMLElement = HTMLElement>(selector: string): T => layer.querySelector<T>(selector)!;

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

const changeLine = (change: Change): [string, string] => {
  const words = text.sheet;
  if (change.kind === "skipped") return [change.name, words.skipped];
  if (change.kind === "speed") return [change.name, words.speed(change.speed)];
  if (change.kind === "repeat") return [change.name, words.repeat(change.times)];
  return [words.order, words.orderChanged];
};

function setUpSheet(plan: PlayPlan, opener: HTMLElement): void {
  const words = text.sheet;
  in$(".sheet-title").textContent = words.title;
  in$(".sheet-sub").textContent = words.sub;
  in$(".close").setAttribute("aria-label", words.close);
  const changes = changesOf(plan);
  in$(".changes").replaceChildren(
    ...(changes.length > 0 ? changes.map((c) => item(...changeLine(c))) : [item(words.none, "")]),
  );
  in$(".order").replaceChildren(
    ...plan.segments.map((seg, i) => item(seg.name, Math.abs(seg.speed - 1) > 0.001 ? words.speed(seg.speed) : "", i + 1)),
  );
  const toggle = in$(".order-toggle");
  const label = in$(".order-label");
  const setOrder = (open: boolean): void => {
    toggle.setAttribute("aria-expanded", String(open));
    label.textContent = open ? words.hideOrder : words.showOrder;
    in$(".order").hidden = !open;
  };
  setOrder(false);
  toggle.addEventListener("click", () => setOrder(toggle.getAttribute("aria-expanded") !== "true"));

  const close = (): void => {
    if (layer.hidden) return;
    layer.hidden = true;
    document.body.classList.remove("sheet-open");
    sheet.style.transform = "";
    opener.focus();
  };
  opener.addEventListener("click", () => {
    layer.hidden = false;
    document.body.classList.add("sheet-open");
    sheet.scrollTop = 0;
    in$(".close").focus();
  });
  in$(".close").addEventListener("click", close);
  in$(".scrim").addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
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
    if (from !== null && moved > SWIPE_CLOSE_PX) close();
    else sheet.style.transform = "";
    from = null;
  });
}

function showBadLink(problem: string): void {
  $(".bad-title").textContent = text.badLink;
  $(".bad-note").textContent = `${text.badLinkNote} (${problem})`;
  setView("bad-link");
}

function run(plan: PlayPlan): void {
  const segs = plan.segments;
  let player: EmbedPlayer | null = null;
  let index = -1;
  let started = false;
  let finished = false;
  let seeking: { to: number; until: number } | null = null;
  let rateAskedAt = -1;
  let hintTimer = 0;
  /** Start was tapped before the player was ready: start as soon as it is. */
  let startWhenReady = false;

  document.title = `${plan.title} · ${text.brand}`;
  const title = $(".title");
  title.textContent = plan.title;
  title.title = plan.title;
  $(".meta").textContent = text.meta(minutes(planSeconds(plan)), segs.length);
  const badge = $(".badge");
  badge.hidden = !plan.edited;
  $(".badge-text").textContent = text.myVersion;
  badge.setAttribute("aria-label", text.myVersionLabel);
  if (plan.edited) setUpSheet(plan, badge);
  // The video's picture: the large one when the video has it, else the one every video has.
  const cover = $(".cover");
  cover.setAttribute("aria-label", text.coverLabel);
  const picture = cover.querySelector("img")!;
  const smaller = (): void => {
    if (!picture.src.endsWith("/hqdefault.jpg")) picture.src = thumbnail(plan.videoId, "hqdefault");
  };
  picture.addEventListener("error", smaller);
  // A video without the large picture gets YouTube's 120 px grey stand-in instead of an error.
  picture.addEventListener("load", () => {
    if (picture.naturalWidth <= 120) smaller();
  });
  picture.src = thumbnail(plan.videoId, "maxresdefault");
  const setPart = (part: number): void => page.style.setProperty("--part", part.toFixed(4));
  $(".start").textContent = text.start;
  $(".again").textContent = text.again;
  $(".unit").textContent = text.left;
  $(".hint").textContent = text.tapVideo;
  $(".done-title").textContent = text.done;
  $(".done-line").textContent = text.doneLine;
  $(".cant-title").textContent = text.cantPlay;
  const open = $<HTMLAnchorElement>(".open");
  open.textContent = text.openYouTube;
  open.href = watchUrl(plan.videoId);
  $(".open-note").textContent = text.openYouTubeNote;
  setView("ready");

  const render = (t?: number): void => {
    const seg = segs[index];
    if (!seg) return;
    const time = t ?? player?.time() ?? seg.start;
    const left = clock(secondsLeft(seg, time));
    const move = $(".move");
    if (move.textContent !== seg.name) {
      move.textContent = seg.name;
      move.title = seg.name;
      $(".chip-name").textContent = seg.name;
    }
    $(".clock").textContent = left;
    $(".chip-time").textContent = `${left} ${text.left}`;
    setPart(partProgress(seg, time));
    page.dataset.index = String(index);
    page.dataset.rate = String(player?.rate() ?? "");
    page.dataset.time = time.toFixed(2);
  };

  const finish = (): void => {
    finished = true;
    setPart(1);
    cover.setAttribute("aria-label", text.again);
    player?.pause();
    void keepAwake(false);
    setView("done");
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

  const begin = (fromPlayer: boolean): void => {
    if (!player) {
      // Tapped before the player was ready (slow network): show the playing screen now, start when it is ready.
      startWhenReady = true;
      setView("playing");
      return;
    }
    startWhenReady = false;
    started = true;
    finished = false;
    setView("playing");
    void keepAwake(true);
    const first = firstStep(segs);
    if (fromPlayer && first.kind === "go" && Math.abs(player.time() - first.to) < SEEK_NEAR) {
      go({ ...first, seek: false });
    } else {
      go(first);
    }
    if (!fromPlayer) player.play();
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      const state = player?.state();
      $(".hint").hidden = state === EmbedState.playing || state === EmbedState.buffering;
    }, TAP_HINT_MS);
  };

  const tick = (): void => {
    if (!player || !started || finished || index < 0) return;
    if (player.state() !== EmbedState.playing) return;
    const t = player.time();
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

  $(".start").addEventListener("click", () => begin(false));
  cover.addEventListener("click", () => begin(false));
  $(".again").addEventListener("click", () => begin(false));

  const first = segs[0];
  createEmbed($("#player"), {
    videoId: plan.videoId,
    start: first.start,
    onReady: (p) => {
      player = p;
      window.setInterval(tick, TICK_MS);
      if (startWhenReady) begin(false);
    },
    onState: (state) => {
      page.dataset.state = String(state);
      if (state === EmbedState.playing) {
        $(".hint").hidden = true;
        // Played with YouTube's own button instead of Start (or again after Done): same as Start.
        if (!started || finished) begin(true);
      }
      // The video's own end: the current part is over (a repeat may still come after it).
      if (state === EmbedState.ended && started && !finished && index >= 0) {
        go(stepAt(segs, index, segs[index].end));
        if (!finished) player?.play();
      }
      if (index >= 0) render();
    },
    onError: (code) => {
      page.dataset.error = String(code);
      void keepAwake(false);
      setView("cant-play");
    },
  });
}

function thumbnail(videoId: string, size: "maxresdefault" | "hqdefault"): string {
  return `https://i.ytimg.com/vi/${videoId}/${size}.jpg`;
}

const read = decodePlay(window.location.hash);
if (read.ok) run(read.plan);
else showBadLink(read.problem);

// A new link opened in the same tab (only the #fragment changed): start over with it.
window.addEventListener("hashchange", () => window.location.reload());
