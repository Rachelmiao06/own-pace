// Knowing when the user moved to another page. YouTube is a single-page app, so several signals can
// report one navigation; pageChange() makes sure it is acted on once.

/** What a navigation signal means for Own Pace. null: nothing to do (same video, or still not on a video). */
export type PageChange = { type: "leave" } | { type: "video"; videoId: string } | null;

/**
 * Pure. `current` is the video Own Pace is on (null: none), `found` the video id in the address bar now.
 * The video id is what counts: a new `t=` or playlist position on the same video is not a new page.
 */
export function pageChange(current: string | null, found: string | null): PageChange {
  if (found === current) return null;
  if (found === null) return { type: "leave" };
  return { type: "video", videoId: found };
}

/** The part of the Navigation API used here (Chrome 102+). Absent in some browsers and in tests. */
type NavigationLike = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/**
 * Calls `onSignal` whenever the page may have changed: YouTube's own event on document, the Navigation API's
 * "navigate" and "currententrychange" events where window.navigation exists, and "popstate" otherwise.
 * `onSignal` must read the address bar itself and de-duplicate (see pageChange). Returns a function that stops.
 */
export function listenForNavigation(youtubeEvent: string, onSignal: () => void): () => void {
  const stops: (() => void)[] = [];
  const on = (target: NavigationLike, name: string, fn: () => void): void => {
    target.addEventListener(name, fn);
    stops.push(() => target.removeEventListener(name, fn));
  };

  on(document, youtubeEvent, onSignal);

  const navigation = (globalThis as { navigation?: NavigationLike }).navigation;
  if (navigation) {
    // "navigate" fires before the address bar changes, so look once the current task is done.
    let timer: ReturnType<typeof setTimeout> | undefined;
    on(navigation, "navigate", () => {
      clearTimeout(timer);
      timer = setTimeout(onSignal, 0);
    });
    stops.push(() => clearTimeout(timer));
    // Fires after the address bar changed, including YouTube's own history.pushState.
    on(navigation, "currententrychange", onSignal);
  } else {
    // Without the Navigation API, back and forward are the only address changes we can hear.
    on(window, "popstate", onSignal);
  }

  return () => stops.forEach((stop) => stop());
}
