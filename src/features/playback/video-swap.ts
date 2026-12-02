// Noticing when YouTube replaces its <video> element while the page stays the same.
// Idea from SponsorBlock (https://github.com/ajayyy/SponsorBlock, GPL-3.0), which re-finds the video when the
// player rebuilds it. Ideas only: no SponsorBlock or maze-utils code is copied here.
import { playbackSettings, playerSelector, playerVideoSelector, videoContainerSelector } from "./content";

/**
 * Which element the player should follow after the page changed. Pure.
 * Returns the new element when a different video is now on the page, or null to keep the current one.
 * A missing video (YouTube removes the old one a moment before adding the new one) is not a swap.
 */
export function videoToSwitchTo<T>(current: T, found: T | null | undefined): T | null {
  if (found === null || found === undefined || found === current) return null;
  return found;
}

/** The player's current <video>, looked for only inside #movie_player. null when there is none. */
export function findPlayerVideo(): HTMLVideoElement | null {
  return globalThis.document?.querySelector<HTMLVideoElement>(playerVideoSelector) ?? null;
}

/**
 * Wraps `fn` so it runs at most once per `ms`: the first call schedules a run `ms` later and further calls
 * until then are folded into it. `cancel` drops a scheduled run.
 */
export function throttled(fn: () => void, ms: number): { call: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    call: () => {
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        fn();
      }, ms);
    },
    cancel: () => {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}

/** Calls `onChange` when something is added to or removed from the area that holds the video. */
export type WatchVideoArea = (onChange: () => void) => () => void;

/**
 * Watches the two places a swap shows up, with a MutationObserver: the direct children of #movie_player
 * (YouTube can rebuild the video container itself) and the direct children of the video container (the
 * <video> itself). Not the whole player subtree, which changes many times a second as the controls update.
 * `onChange` runs at most once per `swapCheckMs`. Returns a function that stops watching.
 * Does nothing when the player or MutationObserver is missing.
 */
export const watchPlayerArea: WatchVideoArea = (onChange) => {
  const root = globalThis.document?.querySelector(playerSelector);
  if (!root || typeof MutationObserver === "undefined") return () => {};
  const check = throttled(onChange, playbackSettings.swapCheckMs);
  let container: Element | null = null;
  const observer = new MutationObserver(() => {
    watchContainer();
    check.call();
  });
  // A rebuilt container is a new element: start watching it too (the old one has left the page).
  function watchContainer(): void {
    const found = root?.querySelector(`:scope > ${videoContainerSelector}`) ?? null;
    if (found && found !== container) observer.observe(found, { childList: true });
    container = found;
  }
  observer.observe(root, { childList: true });
  watchContainer();
  return () => {
    check.cancel();
    observer.disconnect();
  };
};
