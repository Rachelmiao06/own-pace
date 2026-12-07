// What the "Calm music instead of the video's sound" switch plays: a music source behind one small interface, so
// the switch's plumbing (mute, ads, lifecycle) never depends on where the music comes from. The source used today
// is a few CC0 tracks shipped in public/music/ (see CREDITS.md), played by <audio> elements with fades and a
// crossfade between tracks. The generated engine (engine.ts) is not used by the card.
import { trackSettings as s } from "./content";

export type SourceState = "off" | "waiting" | "playing" | "stopping";

export interface MusicSource {
  /** Fades in over about 1 s. With no click or key on the page yet, waits for the first one ("waiting"). */
  play(): void;
  /** Fades out over about 1 s, then stops. Cancels a wait. */
  stop(): void;
  /** Stops at once (the tab is closing). */
  stopNow(): void;
  /** 0 to 1, followed smoothly. */
  setVolume(volume: number): void;
  /** Lowers the music for a moment (under the chime). It comes back after `holdMs`. */
  duck(holdMs: number): void;
  state(): SourceState;
  onState(listener: (state: SourceState) => void): () => void;
}

/** The part of an <audio> element a track source uses. */
export interface AudioLike {
  src: string;
  volume: number;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
}

export interface TrackDeps {
  /** A new audio element for a track address. */
  audio(src: string): AudioLike;
  /** The track's full address (chrome.runtime.getURL in the extension). */
  url(path: string): string;
  /** Milliseconds, any clock. */
  now(): number;
  /** True once the page has had a click or key press (the browser then allows sound). */
  hasBeenActive(): boolean;
  /** Calls `fn` once on the first click or key press. Returns a way to stop waiting. */
  onGesture(fn: () => void): () => void;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(id: unknown): void;
}

/** A value moving from `from` to `to` over `ms`, linear in time. */
interface Ramp {
  from: number;
  to: number;
  start: number;
  ms: number;
}
const at = (r: Ramp, now: number): number => (r.ms <= 0 || now >= r.start + r.ms ? r.to : r.from + ((r.to - r.from) * (now - r.start)) / r.ms);
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/**
 * Plays a list of tracks in a loop with <audio> elements: fade in and out, a crossfade into the next track before
 * the current one ends, volume and duck. `setTracks` switches the list (a crossfade when playing).
 */
export function createTrackSource(deps: TrackDeps, initial: string[]): MusicSource & { setTracks(tracks: string[]): void } {
  let tracks = initial;
  let index = 0;
  let state: SourceState = "off";
  const listeners = new Set<(state: SourceState) => void>();
  let volume = 1;
  /** The overall fade (in, out). */
  let master: Ramp = { from: 0, to: 0, start: 0, ms: 0 };
  let duckUntil = 0;
  /** The track playing, and the one fading in over it during a crossfade. */
  let current: AudioLike | null = null;
  let incoming: { audio: AudioLike; index: number; start: number } | null = null;
  let ticker: unknown = null;
  let stopWaiting: (() => void) | null = null;

  function setState(next: SourceState): void {
    if (next === state) return;
    state = next;
    for (const l of listeners) l(next);
  }

  function startAudio(i: number): AudioLike {
    const a = deps.audio(deps.url(tracks[i % tracks.length] ?? ""));
    a.volume = 0;
    a.play().catch(() => {
      // The browser refused (no click yet): wait for one and try again.
      if (state === "playing") waitForGesture();
    });
    return a;
  }

  function release(a: AudioLike | null): void {
    if (!a) return;
    try {
      a.pause();
      a.src = "";
    } catch {
      // Already gone.
    }
  }

  function tick(): void {
    const now = deps.now();
    const m = clamp01(at(master, now));
    const d = now < duckUntil ? s.duckLevel : 1;
    const base = volume * m * d;
    // Only while really playing: a refused element (waiting for a click) sits paused and is not "ended".
    if (state === "playing" && current && !incoming && tracks.length > 0) {
      const left = current.duration - current.currentTime;
      // Near the end of the track (or it ended): the next one starts and blends in.
      if (Number.isFinite(left) && (left <= s.crossfadeSeconds || (current.paused && current.currentTime > 0))) {
        const next = (index + 1) % tracks.length;
        incoming = { audio: startAudio(next), index: next, start: now };
      }
    }
    let p = 1;
    if (incoming) {
      p = Math.min(1, (now - incoming.start) / (s.crossfadeSeconds * 1000));
      incoming.audio.volume = clamp01(base * p);
      if (p >= 1) {
        release(current);
        current = incoming.audio;
        index = incoming.index;
        incoming = null;
        p = 1;
      }
    }
    if (current) current.volume = clamp01(base * (incoming ? 1 - p : 1));
    if (state === "stopping" && now >= master.start + master.ms) finishStop();
  }

  function ensureTicker(): void {
    ticker ??= deps.setInterval(tick, s.tickMs);
  }

  function finishStop(): void {
    release(current);
    release(incoming?.audio ?? null);
    current = null;
    incoming = null;
    if (ticker !== null) deps.clearInterval(ticker);
    ticker = null;
    setState("off");
  }

  function begin(): void {
    stopWaiting?.();
    stopWaiting = null;
    const now = deps.now();
    master = { from: clamp01(at(master, now)), to: 1, start: now, ms: s.fadeSeconds * 1000 };
    if (!current && tracks.length > 0) {
      index = 0;
      current = startAudio(index);
    }
    setState("playing");
    ensureTicker();
    tick();
  }

  function waitForGesture(): void {
    if (stopWaiting) return;
    setState("waiting");
    stopWaiting = deps.onGesture(() => {
      stopWaiting = null;
      if (state !== "waiting") return;
      // The first click: the elements made before are dropped and the music starts fresh.
      release(current);
      current = null;
      begin();
    });
  }

  return {
    play() {
      if (state === "playing") return;
      if (state === "waiting") return;
      if (state !== "stopping" && !deps.hasBeenActive()) {
        waitForGesture();
        return;
      }
      begin();
    },
    stop() {
      if (state === "waiting") {
        stopWaiting?.();
        stopWaiting = null;
        finishStop();
        return;
      }
      if (state !== "playing") return;
      const now = deps.now();
      master = { from: clamp01(at(master, now)), to: 0, start: now, ms: s.fadeSeconds * 1000 };
      setState("stopping");
    },
    stopNow() {
      stopWaiting?.();
      stopWaiting = null;
      finishStop();
    },
    setVolume(next) {
      volume = clamp01(next);
      if (current) tick();
    },
    duck(holdMs) {
      duckUntil = deps.now() + holdMs;
      if (current) tick();
    },
    setTracks(next) {
      const changed = next.join("|") !== tracks.join("|");
      tracks = next;
      if (!changed) return;
      index = -1;
      if (state === "playing" && current) {
        // Blend into the new list's first track, as at a track change.
        release(incoming?.audio ?? null);
        incoming = { audio: startAudio(0), index: 0, start: deps.now() };
      } else if (state !== "playing") {
        release(current);
        current = null;
        index = 0;
      }
    },
    state: () => state,
    onState(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The real page: <audio> elements with the extension's own track files. */
export function pageTrackSource(initial: string[]): MusicSource & { setTracks(tracks: string[]): void } {
  const source = createTrackSource(
    {
      audio: (src) => {
        const a = new Audio();
        a.preload = "auto";
        a.src = src;
        return a;
      },
      // src/lib/chrome.d.ts types only storage; runtime is there in every extension context.
      url: (path) => (globalThis as unknown as { chrome: { runtime: { getURL(path: string): string } } }).chrome.runtime.getURL(path),
      now: () => performance.now(),
      hasBeenActive: () => (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true,
      onGesture: (fn) => {
        const handler = (): void => {
          off();
          fn();
        };
        const off = (): void => {
          for (const type of s.gestureEvents) window.removeEventListener(type, handler, true);
        };
        for (const type of s.gestureEvents) window.addEventListener(type, handler, true);
        return off;
      },
      setInterval: (fn, ms) => setInterval(fn, ms),
      clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>),
    },
    initial,
  );
  window.addEventListener("pagehide", () => source.stopNow());
  return source;
}

let pageSource: (MusicSource & { setTracks(tracks: string[]): void }) | null = null;
/** The page's one track source, made on first use. */
export function pageMusicSource(): MusicSource & { setTracks(tracks: string[]): void } {
  pageSource ??= pageTrackSource([]);
  return pageSource;
}
