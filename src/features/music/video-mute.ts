// Mutes the YouTube video while "Calm music instead of the video's sound" is on, and gives its sound back exactly as
// it was. It mutes with YouTube's own mute button, so YouTube's mute icon (and the mute YouTube remembers) agree; only
// if the button does not work does it mute the <video> element directly. It never unmutes a video it did not mute.
// If the person unmutes by hand while it is on, it lets go and reports it, so the card can turn the switch off.
import { insteadSettings as s } from "./content";

/** The part of a <video> this touches. */
export interface Mutable {
  muted: boolean;
}

/** The little of the page this needs, so a test can pass fakes. */
export interface VideoMuteDeps {
  /** The player's current <video>, or null. It may change (YouTube swaps the element). */
  video(): Mutable | null;
  /** Presses YouTube's own mute button once. False when there is no button. */
  pressMuteButton(): boolean;
  /** True right after a real click or key press on the page (the person did it, not YouTube). */
  byHand(): boolean;
  /** Listens to the page: "volumechange" (capture, any media element) and "pagehide". Returns a way to stop. */
  listen(type: "volumechange" | "pagehide", listener: (event: { target: unknown }) => void): () => void;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface VideoMute {
  /** Mutes the video (if it is not muted already) and remembers that FlowQ did it. */
  mute(): void;
  /** Gives the sound back: unmutes only a video FlowQ muted, the same way it was muted. Safe to call any time. */
  restore(): void;
  /** True while the video is muted because of FlowQ. */
  holding(): boolean;
  /** While paused (an ad plays) a mute YouTube drops is not put back. The person's own unmute still counts. */
  pause(paused: boolean): void;
  /** Gives the sound back and stops listening. */
  destroy(): void;
}

export function createVideoMute(deps: VideoMuteDeps, onUnmutedByHand: () => void): VideoMute {
  /** How the video was muted by us, or null when we hold no mute. */
  let ours: "button" | "element" | null = null;
  /** True while our own change is on its way, so its volumechange is not taken for the person's. */
  let changing = false;
  let paused = false;
  let settle: unknown;

  function setMuted(video: Mutable, muted: boolean, how: "button" | "element"): void {
    changing = true;
    try {
      if (how === "element" || !deps.pressMuteButton()) {
        video.muted = muted;
        ours = muted ? "element" : null;
      }
    } finally {
      changing = false;
    }
  }

  function mute(): void {
    const video = deps.video();
    if (!video || ours) return;
    // Muted already (by the person, or YouTube's own rule): nothing to do, and nothing to give back later.
    if (video.muted) return;
    ours = "button";
    setMuted(video, true, "button");
    if (ours !== "button") return;
    deps.clearTimeout(settle);
    // YouTube may apply its button a moment later; if it did not, mute the element itself.
    settle = deps.setTimeout(() => {
      const now = deps.video();
      if (ours === "button" && now && !now.muted) setMuted(now, true, "element");
    }, s.settleMs);
  }

  function restore(): void {
    deps.clearTimeout(settle);
    const how = ours;
    ours = null;
    const video = deps.video();
    if (!how || !video || !video.muted) return;
    setMuted(video, false, how);
    if (how === "button" && video.muted) {
      // The button did nothing: unmute the element, so the sound always comes back.
      changing = true;
      video.muted = false;
      changing = false;
    }
  }

  const stopVolume = deps.listen("volumechange", (event) => {
    if (!ours || changing) return;
    const video = deps.video();
    if (!video || event.target !== video || video.muted) return;
    if (deps.byHand()) {
      // The person turned the sound on: respect it, and never fight it.
      ours = null;
      deps.clearTimeout(settle);
      onUnmutedByHand();
      return;
    }
    // YouTube dropped the mute on its own (a new video element): put it back, unless an ad plays.
    if (paused) return;
    const how = ours;
    ours = null;
    if (how === "element") {
      ours = "element";
      setMuted(video, true, "element");
    } else mute();
  });
  // Closing the tab: the sound is given back first, so YouTube does not remember the video as muted.
  const stopHide = deps.listen("pagehide", () => restore());

  return {
    mute,
    restore,
    holding: () => ours !== null,
    pause(next) {
      paused = next;
    },
    destroy() {
      restore();
      stopVolume();
      stopHide();
    },
  };
}

/** The real page: YouTube's player video and its mute button. */
export function pageVideoMute(findVideo: () => HTMLVideoElement | null, onUnmutedByHand: () => void): VideoMute {
  return createVideoMute(
    {
      video: findVideo,
      pressMuteButton: () => {
        const button = document.querySelector<HTMLElement>(s.muteButtonSelector);
        if (!button) return false;
        button.click();
        return true;
      },
      byHand: () => (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? false,
      listen: (type, listener) => {
        const target: EventTarget = type === "pagehide" ? window : document;
        const options = type === "volumechange" ? true : undefined;
        target.addEventListener(type, listener as EventListener, options);
        return () => target.removeEventListener(type, listener as EventListener, options);
      },
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
    },
    onUnmutedByHand,
  );
}
