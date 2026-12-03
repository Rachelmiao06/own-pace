// Thin wiring between the <video> element and the decisions in tracker.ts.
import type { Move, PlayerController, PlayerState } from "../../shared/types";
import { adClass, playbackSettings, playerErrorSelector,
  playerUnavailableSelector, playerSelector } from "./content";
import { initialState, msUntilPause, publicState, step } from "./tracker";
import type { TrackerEvent, TrackerState, VideoAction } from "./tracker";
import { videoToSwitchTo, watchPlayerArea } from "./video-swap";
import type { WatchVideoArea } from "./video-swap";

/** Optional extras for createPlayer. */
export interface PlayerOptions {
  /**
   * Finds the page's current <video>. When given, the player notices YouTube swapping the element
   * mid-page and moves its listeners to the new one, keeping the move and the hold.
   */
  findVideo?: () => HTMLVideoElement | null;
  /** What tells the player to look again. Defaults to a MutationObserver on YouTube's player. */
  watch?: WatchVideoArea;
}

/** During an ad the same <video> plays the ad, so its time means nothing for the moves. */
export function adShowing(video?: Pick<Element, "closest"> | null): boolean {
  const player = video?.closest(playerSelector) ?? globalThis.document?.querySelector(playerSelector);
  return player?.classList.contains(adClass) ?? false;
}

/**
 * True while YouTube's player shows its own error screen in place of the video, or the watch page has no player at
 * all (a removed video). Nothing of ours can play then, so a card should say so instead of naming a move.
 */
export function playerErrorShowing(page: Pick<Document, "querySelector"> | undefined = globalThis.document): boolean {
  const drawn = (selector: string): boolean => {
    const screen = page?.querySelector(selector);
    // The element can stay in the page after the error is gone; only one that is drawn counts.
    return Boolean(screen && screen.getClientRects().length > 0);
  };
  return drawn(`${playerSelector} ${playerErrorSelector}`) || drawn(playerUnavailableSelector);
}

/**
 * Starts controlling `video`. `moves` must be in time order. `onChange` is called every time the
 * state changes (not for the starting state: read that with getState()).
 * YouTube reuses one <video> for every page, so destroy() this and create a new one per video.
 * If YouTube replaces the element during the same video, pass `options.findVideo` to follow it.
 */
export function createPlayer(
  startVideo: HTMLVideoElement,
  moves: Move[],
  onChange: (state: PlayerState) => void,
  options: PlayerOptions = {},
): PlayerController {
  let video = startVideo;
  let state: TrackerState = initialState(moves, video.currentTime);
  let boundaryTimer: ReturnType<typeof setTimeout> | undefined;
  let holdTimer: ReturnType<typeof setInterval> | undefined;
  let destroyed = false;
  /** When the element was last swapped during a hold (Date.now()), or undefined. */
  let swappedInHoldAt: number | undefined;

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
  const onPlay = (): void => {
    // Just after a swap in a hold, a play is the new element starting on its own, not the user: keep holding.
    const sinceSwap = swappedInHoldAt === undefined ? Infinity : Date.now() - swappedInHoldAt;
    if (state.phase === "holding" && sinceSwap < playbackSettings.swapIgnorePlayMs && !adShowing(video)) {
      run({ type: "pause" });
      return;
    }
    dispatch({ type: "play" });
  };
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

  /** YouTube put a new <video> in place of ours: move every listener over, keep the move and the hold. */
  function switchTo(next: HTMLVideoElement): void {
    for (const [name, fn] of listeners) video.removeEventListener(name, fn);
    video = next;
    for (const [name, fn] of listeners) video.addEventListener(name, fn);
    // A seek begun on the old element will never report "seeked"; drop it so pauses keep firing.
    state = step(state, moves, { type: "switched" }).state;
    // The new element may start playing on its own; a hold must stay a hold.
    swappedInHoldAt = state.phase === "holding" ? Date.now() : undefined;
    if (state.phase === "holding" && !adShowing(video)) run({ type: "pause" });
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
    next: () => dispatch({ type: "next", paused: video.paused }),
    again: () => dispatch({ type: "again", paused: video.paused }),
    jumpTo: (index: number) => dispatch({ type: "jumpTo", index }),
    getState: () => publicState(state),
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
