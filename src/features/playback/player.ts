// Thin wiring between the <video> element and the decisions in tracker.ts.
import type { Move, PlayerController, PlayerState } from "../../shared/types";
import { adClass, playbackSettings, playerSelector } from "./content";
import { initialState, msUntilPause, publicState, step } from "./tracker";
import type { TrackerEvent, TrackerState, VideoAction } from "./tracker";

/** During an ad the same <video> plays the ad, so its time means nothing for the moves. */
export function adShowing(video?: Pick<Element, "closest"> | null): boolean {
  const player = video?.closest(playerSelector) ?? globalThis.document?.querySelector(playerSelector);
  return player?.classList.contains(adClass) ?? false;
}

/**
 * Starts controlling `video`. `moves` must be in time order. `onChange` is called every time the
 * state changes (not for the starting state: read that with getState()).
 * YouTube reuses one <video> for every page, so destroy() this and create a new one per video.
 */
export function createPlayer(
  video: HTMLVideoElement,
  moves: Move[],
  onChange: (state: PlayerState) => void,
): PlayerController {
  let state: TrackerState = initialState(moves, video.currentTime);
  let boundaryTimer: ReturnType<typeof setTimeout> | undefined;
  let holdTimer: ReturnType<typeof setInterval> | undefined;
  let destroyed = false;

  function run(action: VideoAction): void {
    try {
      if (action.type === "pause") video.pause();
      else if (action.type === "seek") video.currentTime = action.time;
      // play() is refused if the page has had no click or key yet; nothing useful to do about it.
      else void video.play().catch(() => {});
    } catch {
      // The video element went away mid-action; destroy() will follow.
    }
  }

  function dispatch(event: TrackerEvent): void {
    if (destroyed || adShowing(video)) return;
    const before = state;
    const result = step(state, moves, event);
    // Set the state first: the actions fire video events that come back here and must see it.
    state = result.state;
    result.actions.forEach(run);

    if (state.phase === "holding" && holdTimer === undefined) {
      holdTimer = setInterval(() => dispatch({ type: "second" }), 1000);
    } else if (state.phase !== "holding" && holdTimer !== undefined) {
      clearInterval(holdTimer);
      holdTimer = undefined;
    }
    scheduleBoundary();

    const changed =
      before.index !== state.index || before.phase !== state.phase || before.holdSeconds !== state.holdSeconds;
    if (changed) onChange(publicState(state));
  }

  // timeupdate only fires about four times a second. When the pause point is near, a timer aimed
  // exactly at it makes the pause land on time.
  function scheduleBoundary(): void {
    clearTimeout(boundaryTimer);
    boundaryTimer = undefined;
    if (destroyed || video.paused) return;
    const ms = msUntilPause(state, moves, video.currentTime, video.playbackRate);
    if (ms === null || ms > playbackSettings.timerWindowSeconds * 1000) return;
    // tick() re-checks the real time, and schedules again if the timer fired a touch early.
    boundaryTimer = setTimeout(tick, Math.max(ms, 5));
  }

  const tick = (): void => dispatch({ type: "tick", time: video.currentTime });
  const onSeeking = (): void => dispatch({ type: "seeking" });
  const onSeeked = (): void => dispatch({ type: "seeked", time: video.currentTime });
  const onPlay = (): void => dispatch({ type: "play" });
  // A pause never changes the state (a manual pause is not a hold); it only stops the timer.
  const onPause = (): void => scheduleBoundary();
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

  return {
    next: () => dispatch({ type: "next", paused: video.paused }),
    again: () => dispatch({ type: "again", paused: video.paused }),
    jumpTo: (index: number) => dispatch({ type: "jumpTo", index }),
    getState: () => publicState(state),
    destroy: () => {
      destroyed = true;
      for (const [name, fn] of listeners) video.removeEventListener(name, fn);
      clearTimeout(boundaryTimer);
      clearInterval(holdTimer);
      boundaryTimer = undefined;
      holdTimer = undefined;
    },
  };
}
