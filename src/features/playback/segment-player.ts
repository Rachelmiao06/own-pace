// Thin wiring between the <video> element and the decisions in segments.ts: plays "my version".
// It shares the safeguards of player.ts (ads, a swapped <video>) but not its move logic.
import type { PlayerController } from "../../shared/types";
import { announce as realAnnounce, hush } from "./announce";
import { cueSettings, playbackSettings, segmentSettings } from "./content";
import { adShowing } from "./player";
import type { PlayerOptions } from "./player";
import { initialSegmentState, msUntilEnd, publicSegmentState, stepSegments } from "./segments";
import type { PlaySegment, SegmentAction, SegmentEvent, SegmentPlayerState, SegmentState } from "./segments";
import { videoToSwitchTo, watchPlayerArea } from "./video-swap";

export interface SegmentPlayerOptions extends PlayerOptions {
  /** "Wait for me" at the start. Defaults to `segmentSettings.waitForMeDefault` (off). */
  waitForMe?: boolean;
  /** Which segment to begin with. Defaults to the first. */
  startIndex?: number;
  /** The "Next: ..." cue muted at the start. Defaults to `cueSettings.mutedDefault` (not muted). */
  cueMuted?: boolean;
  /** Chime and speak a line. Defaults to announce() in announce.ts; tests pass a fake. */
  announce?: (text: string) => void;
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
}

/**
 * Starts playing `segments` in order on `video`: at the end of each segment it jumps to the next one's
 * start at that segment's speed (or holds there, with "wait for me" on), and pauses after the last.
 * It seeks to the first segment straight away but does not press play.
 * `onChange` is called on every change of index, phase, hold seconds or finished.
 * Create a new one per video and destroy() the old one, as with createPlayer.
 */
export function createSegmentPlayer(
  startVideo: HTMLVideoElement,
  segments: PlaySegment[],
  onChange: (state: SegmentPlayerState) => void,
  options: SegmentPlayerOptions = {},
): SegmentPlayerController {
  let video = startVideo;
  let waitForMe = options.waitForMe ?? segmentSettings.waitForMeDefault;
  let cueMuted = options.cueMuted ?? cueSettings.mutedDefault;
  const say = options.announce ?? realAnnounce;
  /** When the last cue was given (Date.now()), so one never cuts off the one before. */
  let lastCueAt = -Infinity;
  const config = () => ({ segments, waitForMe });
  let boundaryTimer: ReturnType<typeof setTimeout> | undefined;
  let holdTimer: ReturnType<typeof setInterval> | undefined;
  let destroyed = false;
  let swappedInHoldAt: number | undefined;
  /** The speed of the current segment, re-applied if YouTube swaps the element. */
  let speed: number | undefined;

  function run(action: SegmentAction): void {
    try {
      if (action.type === "cue") {
        if (cueMuted || adShowing(video) || Date.now() - lastCueAt < cueSettings.minGapMs) return;
        lastCueAt = Date.now();
        say(action.text);
      } else if (action.type === "pause") video.pause();
      else if (action.type === "seek") video.currentTime = action.time;
      else if (action.type === "rate") {
        speed = action.speed;
        if (video.playbackRate !== action.speed) video.playbackRate = action.speed;
      }
      // play() is refused if the page has had no click or key yet; nothing useful to do about it.
      else void video.play().catch(() => {});
    } catch {
      // The video element went away mid-action; destroy() will follow.
    }
  }

  const first = initialSegmentState(config(), video.currentTime, options.startIndex);
  let state: SegmentState = first.state;
  if (!adShowing(video)) first.actions.forEach(run);

  function dispatch(event: SegmentEvent): void {
    if (destroyed || adShowing(video)) return;
    const before = state;
    const result = stepSegments(state, config(), event);
    // Set the state first: the actions fire video events that come back here and must see it.
    state = result.state;
    result.actions.forEach(run);

    if (state.phase === "holding" && holdTimer === undefined) {
      holdTimer = setInterval(() => dispatch({ type: "second", time: video.currentTime }), 1000);
    } else if (state.phase !== "holding" && holdTimer !== undefined) {
      clearInterval(holdTimer);
      holdTimer = undefined;
    }
    scheduleBoundary();

    const changed =
      before.index !== state.index ||
      before.phase !== state.phase ||
      before.holdSeconds !== state.holdSeconds ||
      before.finished !== state.finished ||
      before.extraSeconds !== state.extraSeconds;
    if (changed) onChange(publicSegmentState(state));
  }

  // timeupdate fires only about four times a second; a timer aimed at the end makes the jump land on time.
  function scheduleBoundary(): void {
    clearTimeout(boundaryTimer);
    boundaryTimer = undefined;
    if (destroyed || video.paused) return;
    const ms = msUntilEnd(state, config(), video.currentTime, video.playbackRate);
    if (ms === null || ms > playbackSettings.timerWindowSeconds * 1000) return;
    boundaryTimer = setTimeout(tick, Math.max(ms, 5));
  }

  const tick = (): void => dispatch({ type: "tick", time: video.currentTime, rate: video.playbackRate });
  const onSeeking = (): void => dispatch({ type: "seeking" });
  const onSeeked = (): void => dispatch({ type: "seeked", time: video.currentTime });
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
  const onRateChange = (): void => scheduleBoundary();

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
    for (const [name, fn] of listeners) video.removeEventListener(name, fn);
    video = next;
    for (const [name, fn] of listeners) video.addEventListener(name, fn);
    state = stepSegments(state, config(), { type: "switched" }).state;
    swappedInHoldAt = state.phase === "holding" ? Date.now() : undefined;
    if (!adShowing(video)) {
      // A new element starts at normal speed; keep the segment's.
      if (speed !== undefined) run({ type: "rate", speed });
      if (state.phase === "holding") run({ type: "pause" });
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

  return {
    next: () => dispatch({ type: "next", time: video.currentTime, paused: video.paused }),
    again: () => dispatch({ type: "again", time: video.currentTime, paused: video.paused }),
    jumpTo: (index: number) => dispatch({ type: "jumpTo", index, time: video.currentTime }),
    getState: () => publicSegmentState(state),
    setWaitForMe: (on: boolean) => {
      if (destroyed || on === waitForMe) return;
      waitForMe = on;
      dispatch({ type: "waitForMe", on, time: video.currentTime });
    },
    getWaitForMe: () => waitForMe,
    longer: () => dispatch({ type: "longer" }),
    setCueMuted: (muted: boolean) => {
      if (muted && !cueMuted) hush();
      cueMuted = muted;
    },
    getCueMuted: () => cueMuted,
    destroy: () => {
      destroyed = true;
      stopWatching();
      for (const [name, fn] of listeners) video.removeEventListener(name, fn);
      clearTimeout(boundaryTimer);
      clearInterval(holdTimer);
      boundaryTimer = undefined;
      holdTimer = undefined;
    },
  };
}
