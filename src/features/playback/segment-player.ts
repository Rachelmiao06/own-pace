// Thin wiring between the <video> element and the decisions in segments.ts: plays "my version".
// It shares the safeguards of player.ts (ads, a swapped <video>) but not its move logic.
import type { PlayerController } from "../../shared/types";
import { chime } from "./chime";
import { cueSettings, jumpSettings, playbackSettings, segmentSettings, shortSkipSettings } from "./content";
import type { ShortSkipMode } from "./content";
import { createFader } from "./fade";
import { logJumpIfDebugging, startJumpMeasure } from "./jump-meter";
import type { JumpMeasure } from "./jump-meter";
import { adShowing } from "./player";
import type { PlayerOptions } from "./player";
import { initialSegmentState, msUntilEnd, publicSegmentState, resegment, stepSegments } from "./segments";
import type { PlaySegment, SegmentAction, SegmentEvent, SegmentPlayerState, SegmentState } from "./segments";
import { videoToSwitchTo, watchPlayerArea } from "./video-swap";

export interface SegmentPlayerOptions extends PlayerOptions {
  /** "Wait for me" at the start. Defaults to `segmentSettings.waitForMeDefault` (off). */
  waitForMe?: boolean;
  /** Which segment to begin with. Defaults to the first. */
  startIndex?: number;
  /**
   * Ready (Rachel, 2026-12-03, #96): the video is paused and nothing else is done to it (no seek, no speed) until
   * `begin()`, `jumpTo()` or `next()`. During an ad nothing at all is done: the pause waits for the ad to end, after
   * every ad (one, two or more pre-rolls, or a mid-roll). A play during an ad is the ad's, never the user's. A play from
   * YouTube's own controls more than `readyHoldMs` after the card was made and after the last ad ended begins it where
   * the video is; one sooner (YouTube's own autoplay as the page or an ad ends) is paused again (issue 114).
   */
  ready?: boolean;
  /** The "Next: ..." cue muted at the start. Defaults to `cueSettings.mutedDefault` (not muted). */
  cueMuted?: boolean;
  /** Plays the cue before the move changes; `next` says what comes (for tests, never spoken). Defaults to chime(). */
  cue?: (next: string) => void;
  /** A short removed stretch: "fast" (default), "play" or "seek". See `shortSkipSettings` in content.ts. */
  shortSkip?: ShortSkipMode;
  /** Volume fade before and after a real jump, in ms; 0 jumps at once. Defaults to `jumpSettings.fadeMs`. */
  fadeMs?: number;
  /** Called when each jump lands, with its gap. Defaults to a console line when the dev flag is set. */
  onJump?: (jump: JumpMeasure) => void;
}

/** A PlayerController (so the keys and panel work with it as they are), plus the switch. */
export interface SegmentPlayerController extends PlayerController {
  getState(): SegmentPlayerState;
  /** Turn "wait for me" on or off while playing. Turning it off during a hold goes on at once. */
  setWaitForMe(on: boolean): void;
  getWaitForMe(): boolean;
  /**
   * More time in the pose: adds `longerSettings.stepSeconds` of hold at the end of the current segment
   * (again while that hold counts down), up to `longerSettings.maxSeconds`. Does nothing with
   * "wait for me" on, or on the last segment.
   */
  longer(): void;
  /** Mute or unmute the "Next: ..." cue. Muting also stops a cue being spoken right now. */
  setCueMuted(muted: boolean): void;
  getCueMuted(): boolean;
  /**
   * Replace the play order (after an edit) without rebuilding the player and without jumping away
   * from where the video is: the current segment carries on if it is still in the list (its hold and
   * speed too); only if it was removed does the video move on to the next kept segment.
   */
  setSegments(segments: PlaySegment[]): void;
  /** Ready only: begins at segment `index` (default the first) and presses play. Does nothing once begun. */
  begin(index?: number): void;
  /** True while it was made with `ready` and has not begun. */
  isReady(): boolean;
}

/**
 * Starts playing `segments` in order on `video`: at the end of each segment it goes on to the next
 * one at that segment's speed (or holds there, with "wait for me" on), and pauses after the last.
 * Going on, it avoids jumps where it can: a segment that follows on in the video plays straight on,
 * a short removed gap is passed through fast and quiet, and a real jump fades the sound out and in.
 * Switched on in the first seconds of the video it goes to the first segment of the order; later it leaves the
 * video where it is and carries on from the segment there (see `initialSegmentState`). It never presses play.
 * During an ad it does nothing to the video and its state says `ad: true`; it starts, jumps or applies an edit once
 * the ad is over. destroy() puts back the speed the video had before, unless the user has since picked another.
 * `onChange` is called on every change of index, phase, hold seconds, finished, skipping or transition.
 * Create a new one per video and destroy() the old one, as with createPlayer; after an edit on the
 * same video, call setSegments().
 */
export function createSegmentPlayer(
  startVideo: HTMLVideoElement,
  startSegments: PlaySegment[],
  onChange: (state: SegmentPlayerState) => void,
  options: SegmentPlayerOptions = {},
): SegmentPlayerController {
  let video = startVideo;
  let segments = startSegments;
  let waitForMe = options.waitForMe ?? segmentSettings.waitForMeDefault;
  let cueMuted = options.cueMuted ?? cueSettings.mutedDefault;
  const shortSkip = options.shortSkip ?? shortSkipSettings.mode;
  const fadeMs = options.fadeMs ?? jumpSettings.fadeMs;
  const reportJump = options.onJump ?? logJumpIfDebugging;
  const say = options.cue ?? ((): void => chime());
  /** When the last cue was given (Date.now()), so one never cuts off the one before. */
  let lastCueAt = -Infinity;
  const config = () => ({ segments, waitForMe, shortSkip });
  let boundaryTimer: ReturnType<typeof setTimeout> | undefined;
  let holdTimer: ReturnType<typeof setInterval> | undefined;
  let destroyed = false;
  let swappedInHoldAt: number | undefined;
  /** The speed of the current segment, re-applied if YouTube swaps the element. */
  let speed: number | undefined;
  /** The video's speed before we first set one (or the one the user picked since): what destroy() puts back. */
  let rateBefore: number | undefined;
  /** True when the user changed the speed in YouTube's own menu after our last change; we then leave it alone. */
  let userChoseRate = false;
  /** An ad is playing: nothing is done to the video, and the state says so. */
  let adOn = false;
  /** False until the first segment was started (it waits for a pre-roll ad to end). */
  let started = false;

  const fader = createFader(() => video, fadeMs, jumpSettings.fadeSteps);
  /** "Next: <move>" for a moment after a real jump starts. */
  let transition: SegmentPlayerState["transition"] = null;
  let transitionTimer: ReturnType<typeof setTimeout> | undefined;
  /** The last state sent to onChange (as JSON), so one change is reported once. */
  let reported = "";
  /** A jump whose fade-out is running; its seek happens when the fade ends. Counts up so a newer one wins. */
  let pendingJump = 0;
  let jumpCount = 0;
  /** Our seek has been set and its "seeked" has not come yet. */
  let landing: { measure: ReturnType<typeof startJumpMeasure> } | undefined;
  let landTimer: ReturnType<typeof setTimeout> | undefined;
  /** Things waiting for an ad to end, and the timer that looks for the end. */
  let afterAd: (() => void)[] = [];
  let adTimer: ReturnType<typeof setInterval> | undefined;
  /** The start seek that had to wait for an ad, retried a few times in case YouTube drops it again. */
  let startRetries = 0;
  let startRetryTimer: ReturnType<typeof setInterval> | undefined;

  function run(action: SegmentAction): void {
    try {
      if (action.type === "cue") {
        // A jump always gets the chime; playing straight on, only after a quiet stretch.
        const quiet = action.jump ? cueSettings.minGapMs : cueSettings.quietMs;
        if (cueMuted || adShowing(video) || Date.now() - lastCueAt < quiet) return;
        lastCueAt = Date.now();
        say(action.text);
      } else if (action.type === "pause") video.pause();
      else if (action.type === "seek") {
        const measure = startJumpMeasure(video, action.time, reportJump);
        video.currentTime = action.time;
        landing = { measure };
        clearTimeout(landTimer);
        // If the seek never lands (the element went away, YouTube dropped it), bring the sound back anyway.
        landTimer = setTimeout(() => {
          landing = undefined;
          soundBackIfDone();
        }, jumpSettings.landTimeoutMs);
      } else if (action.type === "rate") {
        if (rateBefore === undefined) rateBefore = video.playbackRate;
        userChoseRate = false;
        speed = action.speed;
        // Keep the teacher's voice at its own pitch at any speed (Chrome's default, made sure).
        if ("preservesPitch" in video && !video.preservesPitch) video.preservesPitch = true;
        if (video.playbackRate !== action.speed) video.playbackRate = action.speed;
      }
      // play() is refused if the page has had no click or key yet; nothing useful to do about it.
      else void video.play().catch(() => {});
    } catch {
      // The video element went away mid-action; destroy() will follow. Never leave the volume down.
      landing = undefined;
      soundBackIfDone();
    }
  }

  /** Fade the sound back up, unless a jump or a fast skip still wants it quiet. */
  function soundBackIfDone(): void {
    if (destroyed || pendingJump || landing) return;
    if (state.skipping && shortSkip === "fast") return;
    fader.up();
  }

  function publicState(): SegmentPlayerState {
    return publicSegmentState(state, transition, adOn);
  }

  function showTransition(): void {
    const next = segments[state.index];
    if (!next) return;
    transition = { next: next.name, until: Date.now() + jumpSettings.transitionMs };
    clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
      transition = null;
      if (!destroyed) report();
    }, jumpSettings.transitionMs);
  }

  /**
   * Run a decision's actions. One with a seek while the video plays is a real jump: the sound fades
   * out first, then the speed, seek and play happen while it is quiet, and it fades back in when the
   * seek lands. While an ad plays, a jump waits for the ad to end.
   */
  function runAll(actions: SegmentAction[], jump: boolean): void {
    if (!actions.some((a) => a.type === "seek")) {
      actions.forEach(run);
      return;
    }
    if (adShowing(video)) {
      waitForAd(() => runAll(actions, jump));
      return;
    }
    if (jump) showTransition();
    const soft = fadeMs > 0 && !video.paused && video.volume > 0;
    if (!soft) {
      actions.forEach(run);
      return;
    }
    const id = ++jumpCount;
    pendingJump = id;
    fader.down(() => {
      if (destroyed || pendingJump !== id) return;
      pendingJump = 0;
      if (adShowing(video)) {
        // An ad started during the fade: the user's volume goes back for it; the jump waits.
        fader.restore();
        waitForAd(() => runAll(actions, false));
        return;
      }
      actions.forEach(run);
      scheduleBoundary();
    });
  }

  /** The user moved the video while a fade-out was running: that jump is off. */
  function cancelPendingJump(): void {
    if (!pendingJump) return;
    pendingJump = 0;
    soundBackIfDone();
  }

  function waitForAd(fn: () => void): void {
    afterAd.push(fn);
    if (!adOn) {
      adOn = true;
      report();
    }
    if (adTimer !== undefined) return;
    adTimer = setInterval(() => {
      if (destroyed) return;
      if (adShowing(video)) {
        lastAdAt = Date.now();
        return;
      }
      clearInterval(adTimer);
      adTimer = undefined;
      const waiting = afterAd;
      afterAd = [];
      adOn = false;
      waiting.forEach((f) => f());
      // The ad ran at its own speed: back to the segment's, unless the user picked another before the ad.
      if (started && speed !== undefined && !userChoseRate && video.playbackRate !== speed) video.playbackRate = speed;
      scheduleBoundary();
      report();
    }, jumpSettings.adCheckMs);
  }

  /** An ad has started while my version plays (a mid-roll): say so, and never leave the volume down for it. */
  function noteAd(): void {
    if (adOn) return;
    if (!pendingJump) fader.restore();
    waitForAd(() => {});
  }

  /** False while Ready: nothing is done to the video until begin(). */
  let begun = !options.ready;
  let madeAt = Date.now();
  /** When an ad was last seen (Date.now()); -Infinity before any. At Ready a play soon after it is YouTube's own. */
  let lastAdAt = -Infinity;
  /** Ready: the look again, once the hold time after an ad has passed, that YouTube has not set the video going. */
  let holdCheckTimer: ReturnType<typeof setTimeout> | undefined;
  let startAt = begun ? options.startIndex : 0;
  // During a pre-roll ad the video's time is the ad's: until it ends, the state is the start of my order.
  let state: SegmentState = initialSegmentState(config(), adShowing(video) ? 0 : video.currentTime, startAt).state;
  /** `tellCard`: the card has been told an ad is playing, so it is always told what follows. */
  function start(tellCard = false): void {
    started = true;
    const first = initialSegmentState(config(), video.currentTime, startAt);
    const before = state;
    state = first.state;
    first.actions.forEach(run);
    if (before.index !== state.index || tellCard) report();
    else reported = JSON.stringify(publicState());
  }
  function kickOff(): void {
  if (!adShowing(video)) start();
  else {
    // The seek would land on the ad and be lost, and a removed intro would play after it. Wait.
    waitForAd(() => {
      start(true);
      scheduleBoundary();
      // YouTube can still drop a seek made just as the ad ends: try again while it has not landed.
      startRetryTimer = setInterval(() => {
        const target = state.ownSeekTo;
        if (destroyed || target === null || ++startRetries > 4 || adShowing(video)) {
          clearInterval(startRetryTimer);
          startRetryTimer = undefined;
          return;
        }
        if (Math.abs(video.currentTime - target) > segmentSettings.ownSeekToleranceSeconds) run({ type: "seek", time: target });
      }, jumpSettings.adCheckMs * 2);
    });
  }
  }
  if (begun) kickOff();
  else if (adShowing(video)) holdAfterAd();
  else {
    madeAt = Date.now();
    run({ type: "pause" });
  }

  /** Ready, during an ad: nothing is done to it; once it is over the video is paused, and looked at again a little later. */
  function holdAfterAd(): void {
    lastAdAt = Date.now();
    if (afterAd.includes(holdNow)) return;
    waitForAd(holdNow);
  }
  function holdNow(): void {
    if (begun || destroyed) return;
    lastAdAt = Date.now();
    run({ type: "pause" });
    // YouTube can set the video going after the ad with no play event we see in time: look once more.
    clearTimeout(holdCheckTimer);
    holdCheckTimer = setTimeout(() => {
      holdCheckTimer = undefined;
      if (begun || destroyed) return;
      if (adShowing(video)) return holdAfterAd();
      if (!video.paused && Date.now() - lastAdAt < segmentSettings.readyHoldMs * 2) run({ type: "pause" });
    }, segmentSettings.readyHoldMs);
  }

  /** Leaves Ready: at segment `index`, or (undefined) where the video is, as a switch flipped on mid-video. */
  function begin(index: number | undefined, play: boolean): void {
    if (destroyed || begun) return;
    begun = true;
    startAt = index;
    kickOff();
    if (play) run({ type: "play" });
    after(state);
  }

  function dispatch(event: SegmentEvent): void {
    if (destroyed) return;
    if (!begun) {
      // Ready: the video is the user's until Start. YouTube's own play begins my version where the video is, unless
      // it is an ad's (left alone; the pause comes after it), or comes right after the card was made or an ad ended
      // (YouTube's autoplay as the page loads or after the ads): that one is paused again.
      if (event.type !== "play") return;
      if (adShowing(video)) return holdAfterAd();
      const since = Date.now() - Math.max(madeAt, lastAdAt);
      if (since < segmentSettings.readyHoldMs) return run({ type: "pause" });
      return begin(undefined, false);
    }
    if (adShowing(video)) {
      noteAd();
      return;
    }
    // While a fade-out runs, the state already points at the next segment but the video is still in
    // the old one: its ticks mean nothing.
    if (pendingJump && event.type === "tick") return;
    const before = state;
    const result = stepSegments(state, config(), event);
    // Set the state first: the actions fire video events that come back here and must see it.
    state = result.state;
    // A seek while flowing or after a command is a jump the card can show; a scrub we follow is not.
    runAll(result.actions, event.type !== "seeked");
    after(before);
  }

  /** After a state change: timers, the quiet of a fast skip, and telling the card. */
  function after(before: SegmentState): void {
    if (state.phase === "holding" && holdTimer === undefined) {
      holdTimer = setInterval(() => dispatch({ type: "second", time: video.currentTime }), 1000);
    } else if (state.phase !== "holding" && holdTimer !== undefined) {
      clearInterval(holdTimer);
      holdTimer = undefined;
    }
    scheduleBoundary();

    if (shortSkip === "fast" && state.skipping && !before.skipping) fader.down();
    else if (before.skipping && !state.skipping) soundBackIfDone();

    report();
  }

  /** Tell the card when what it sees has changed since the last report (never twice for one change). */
  function report(): void {
    const now = publicState();
    const key = JSON.stringify(now);
    if (key === reported) return;
    reported = key;
    onChange(now);
  }

  // timeupdate fires only about four times a second; a timer aimed at the end makes the jump land on time.
  function scheduleBoundary(): void {
    clearTimeout(boundaryTimer);
    boundaryTimer = undefined;
    if (destroyed || video.paused || pendingJump) return;
    const ms = msUntilEnd(state, config(), video.currentTime, video.playbackRate);
    if (ms === null || ms > playbackSettings.timerWindowSeconds * 1000) return;
    boundaryTimer = setTimeout(tick, Math.max(ms, 5));
  }

  const tick = (): void => dispatch({ type: "tick", time: video.currentTime, rate: video.playbackRate });
  const onSeeking = (): void => {
    // A seek we did not make, during a fade-out: the user moved; drop our jump.
    if (pendingJump) cancelPendingJump();
    dispatch({ type: "seeking" });
  };
  const onSeeked = (): void => {
    if (landing) {
      landing.measure.landed();
      landing = undefined;
      clearTimeout(landTimer);
      landTimer = undefined;
    }
    dispatch({ type: "seeked", time: video.currentTime });
    soundBackIfDone();
  };
  const onPlay = (): void => {
    // Just after a swap in a hold, a play is the new element starting on its own: keep holding.
    const sinceSwap = swappedInHoldAt === undefined ? Infinity : Date.now() - swappedInHoldAt;
    if (state.phase === "holding" && sinceSwap < playbackSettings.swapIgnorePlayMs && !adShowing(video)) {
      run({ type: "pause" });
      return;
    }
    dispatch({ type: "play", time: video.currentTime });
  };
  const onPause = (): void => scheduleBoundary();
  // A speed change by the user (YouTube's menu) is respected until the next segment sets its own.
  const onRateChange = (): void => {
    // Not ours and not an ad's: the user picked it. It is what switching off leaves behind.
    if (started && !adOn && !adShowing(video) && speed !== undefined && video.playbackRate !== speed) {
      userChoseRate = true;
      rateBefore = video.playbackRate;
    }
    scheduleBoundary();
  };

  const listeners: [string, () => void][] = [
    ["timeupdate", tick],
    ["seeking", onSeeking],
    ["seeked", onSeeked],
    ["play", onPlay],
    ["pause", onPause],
    ["ratechange", onRateChange],
  ];
  for (const [name, fn] of listeners) video.addEventListener(name, fn);
  scheduleBoundary();

  function switchTo(next: HTMLVideoElement): void {
    // The old element's volume goes back first; the new one starts at YouTube's (the user's) level.
    fader.restore();
    pendingJump = 0;
    landing = undefined;
    for (const [name, fn] of listeners) video.removeEventListener(name, fn);
    video = next;
    for (const [name, fn] of listeners) video.addEventListener(name, fn);
    state = stepSegments(state, config(), { type: "switched" }).state;
    swappedInHoldAt = state.phase === "holding" ? Date.now() : undefined;
    if (!adShowing(video)) {
      // A new element starts at normal speed; keep the segment's.
      if (speed !== undefined) run({ type: "rate", speed });
      if (state.phase === "holding") run({ type: "pause" });
      if (state.skipping && shortSkip === "fast") fader.down();
    }
    scheduleBoundary();
  }

  const { findVideo } = options;
  const stopWatching = findVideo
    ? (options.watch ?? watchPlayerArea)(() => {
        if (destroyed) return;
        const next = videoToSwitchTo(video, findVideo());
        if (next) switchTo(next);
      })
    : () => {};

  function setSegments(next: PlaySegment[]): void {
    if (destroyed) return;
    if (!begun) {
      // Ready: nothing plays yet, so the new order is simply the one Start begins (at its first move).
      segments = next;
      state = initialSegmentState(config(), video.currentTime, 0).state;
      report();
      return;
    }
    if (adShowing(video) && !started) {
      // A pre-roll: nothing has started yet, so the new list is simply the one that starts after the ad.
      segments = next;
      state = initialSegmentState(config(), 0, options.startIndex).state;
      noteAd();
      report();
      return;
    }
    if (adShowing(video)) {
      // The video's time is the ad's: decide once the ad is over, with the latest list.
      const latest = next;
      waitForAd(() => setSegments(latest));
      return;
    }
    const old = segments;
    segments = next;
    const before = state;
    // A pending jump was aimed at the old list.
    if (pendingJump) cancelPendingJump();
    const result = resegment(state, old, config(), video.currentTime);
    state = result.state;
    runAll(result.actions, true);
    after(before);
  }

  /**
   * Switching off leaves the video as YouTube shows it: the speed goes back to what it was before my version set
   * one. Not when the user has picked a speed since (it is theirs). During an ad the speed is the ad's, and YouTube
   * puts the one from before the ad back afterwards, so the restore waits for the ad to end.
   */
  function restoreRate(): void {
    const ours = speed;
    const back = rateBefore;
    if (ours === undefined || back === undefined || userChoseRate || ours === back) return;
    const el = video;
    const put = (): void => {
      try {
        if (el.playbackRate === ours) el.playbackRate = back;
      } catch {
        // The element is gone: nothing to put back.
      }
    };
    if (!adShowing(el)) return put();
    const until = Date.now() + segmentSettings.restoreAfterAdMaxMs;
    const timer = setInterval(() => {
      if (adShowing(el) && Date.now() < until) return;
      clearInterval(timer);
      if (!adShowing(el)) put();
    }, jumpSettings.adCheckMs);
  }

  return {
    next: () => (begun ? dispatch({ type: "next", time: video.currentTime, paused: video.paused }) : begin(0, true)),
    again: () => (begun ? dispatch({ type: "again", time: video.currentTime, paused: video.paused }) : begin(0, true)),
    jumpTo: (index: number) => {
      if (!begun) return begin(index, true);
      dispatch({ type: "jumpTo", index, time: video.currentTime });
      // A move picked from the list plays at once, even from a pause.
      if (video.paused) run({ type: "play" });
    },
    begin: (index?: number) => begin(index ?? 0, true),
    isReady: () => !begun && !destroyed,
    getState: () => publicState(),
    setWaitForMe: (on: boolean) => {
      if (destroyed || on === waitForMe) return;
      waitForMe = on;
      dispatch({ type: "waitForMe", on, time: video.currentTime });
    },
    getWaitForMe: () => waitForMe,
    longer: () => dispatch({ type: "longer" }),
    setCueMuted: (muted: boolean) => {
      cueMuted = muted;
    },
    getCueMuted: () => cueMuted,
    setSegments,
    destroy: () => {
      destroyed = true;
      stopWatching();
      for (const [name, fn] of listeners) video.removeEventListener(name, fn);
      // Never leave the user's volume down, whatever was going on.
      fader.restore();
      restoreRate();
      clearTimeout(boundaryTimer);
      clearInterval(holdTimer);
      clearTimeout(transitionTimer);
      clearTimeout(landTimer);
      clearInterval(adTimer);
      clearInterval(startRetryTimer);
      clearTimeout(holdCheckTimer);
      boundaryTimer = undefined;
      holdTimer = undefined;
      afterAd = [];
    },
  };
}
