// Noticing when YouTube replaces its <video> element while the page stays the same.
// Idea from SponsorBlock (https://github.com/ajayyy/SponsorBlock, GPL-3.0), which re-finds the video when the
// player rebuilds it. Ideas only: no SponsorBlock or maze-utils code is copied here.
import { playerSelector } from "./content";

/**
 * Which element the player should follow after the page changed. Pure.
 * Returns the new element when a different video is now on the page, or null to keep the current one.
 * A missing video (YouTube removes the old one a moment before adding the new one) is not a swap.
 */
export function videoToSwitchTo<T>(current: T, found: T | null | undefined): T | null {
  if (found === null || found === undefined || found === current) return null;
  return found;
}

/** Calls `onChange` when something is added to or removed from the area that holds the video. */
export type WatchVideoArea = (onChange: () => void) => () => void;

/**
 * Watches YouTube's player for child changes, with a MutationObserver. Returns a function that stops watching.
 * #movie_player is watched (not .html5-video-container) because YouTube can rebuild the container itself.
 * Does nothing when the player or MutationObserver is missing.
 */
export const watchPlayerArea: WatchVideoArea = (onChange) => {
  const root = globalThis.document?.querySelector(playerSelector);
  if (!root || typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(() => onChange());
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
};
