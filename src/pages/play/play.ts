// The phone play page (index.html next to this file): plays one video as my saved version, read from the link's
// #fragment, through YouTube's embedded player. Ready → Start → each part in my order at its speed → Done.
// Phones cannot run the extension, so this page is all there is on a phone. No storage, no requests of its own.

import {
  clock,
  decodePlay,
  firstStep,
  minutes,
  partStarts,
  planSeconds,
  progressAt,
  secondsLeft,
  stepAt,
} from "../../features/play";
import type { PlayPlan, Step } from "../../features/play";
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

  document.title = `${plan.title} · ${text.brand}`;
  const title = $(".title");
  title.textContent = plan.title;
  title.title = plan.title;
  $(".meta").textContent = text.meta(minutes(planSeconds(plan)), segs.length);
  const badge = $(".badge");
  badge.hidden = !plan.edited;
  badge.textContent = text.myVersion;
  badge.title = text.myVersionLabel;
  $(".sep").textContent = text.sep;
  $(".next").textContent = segs[0] ? text.first(segs[0].name) : "";
  const ticks = $(".ticks");
  for (const at of partStarts(segs).slice(1)) {
    const tick = document.createElement("span");
    tick.className = "tick";
    tick.style.setProperty("--at", String(at));
    ticks.append(tick);
  }
  const setPlayed = (part: number): void => page.style.setProperty("--played", part.toFixed(4));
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
    const next = segs[index + 1];
    $(".next").textContent = next ? text.next(next.name) : text.lastMove;
    setPlayed(progressAt(segs, index, time));
    page.dataset.index = String(index);
    page.dataset.rate = String(player?.rate() ?? "");
    page.dataset.time = time.toFixed(2);
  };

  const finish = (): void => {
    finished = true;
    setPlayed(1);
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
    if (!player) return;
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
  $(".again").addEventListener("click", () => begin(false));

  const first = segs[0];
  createEmbed($("#player"), {
    videoId: plan.videoId,
    start: first.start,
    onReady: (p) => {
      player = p;
      window.setInterval(tick, TICK_MS);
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

const read = decodePlay(window.location.hash);
if (read.ok) run(read.plan);
else showBadLink(read.problem);

// A new link opened in the same tab (only the #fragment changed): start over with it.
window.addEventListener("hashchange", () => window.location.reload());
