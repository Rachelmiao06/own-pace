// YouTube's embedded player (the IFrame Player API, https://developers.google.com/youtube/iframe_api_reference),
// wrapped in a small typed object. SHARED FILE: one file per outside tool. Used by the phone play page; the
// extension itself plays the video on youtube.com and does not use it.
// The API script is loaded once from www.youtube.com. Nothing here reads or sends anything else.

/** The player states YouTube reports. */
export const EmbedState = {
  unstarted: -1,
  ended: 0,
  playing: 1,
  paused: 2,
  buffering: 3,
  cued: 5,
} as const;

/**
 * YouTube's error codes: 2 bad id, 5 HTML5 player error, 100 not found or private, 101 and 150 the owner does not
 * allow embedding, 153 the page sent no referrer. -1 here means the API script itself could not be loaded.
 */
export type EmbedError = number;

export interface EmbedPlayer {
  play(): void;
  pause(): void;
  /** Jumps to `seconds` from the start of the video. */
  seek(seconds: number): void;
  /** Switches the same player to another video and plays it from `start` seconds (call it inside a tap on iPhone). */
  load(videoId: string, start: number): void;
  /** Asks for this speed; YouTube may round it. Read back with `rate()`. */
  setRate(rate: number): void;
  rate(): number;
  /** Seconds from the start of the video. */
  time(): number;
  state(): number;
  /** The speeds this video offers right now. */
  rates(): number[];
  muted(): boolean;
  destroy(): void;
}

export interface EmbedOptions {
  videoId: string;
  /** Where the cued video starts, in seconds. */
  start?: number;
  onReady?: (player: EmbedPlayer) => void;
  onState?: (state: number) => void;
  onError?: (code: EmbedError) => void;
  /**
   * Show YouTube's own fullscreen button (default off). The phone page turns it on for iPhone, where it is the only
   * way to a real full screen: Safari keeps its address and tab bars over any page (Rachel's iPhone test, 2026-12-06).
   */
  fullscreenButton?: boolean;
}

// The parts of the API's global this file uses.
interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  getAvailablePlaybackRates(): number[];
  getCurrentTime(): number;
  getPlayerState(): number;
  isMuted(): boolean;
  destroy(): void;
}
interface YtApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: string;
      height?: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YtPlayer;
}
type YtWindow = Window & { YT?: YtApi; onYouTubeIframeAPIReady?: () => void };

const API_URL = "https://www.youtube.com/iframe_api";
const LOAD_TIMEOUT_MS = 15000;
let apiPromise: Promise<YtApi> | null = null;

/** Loads YouTube's API script once. Rejects when it cannot be loaded (offline, blocked) within 15 s. */
function loadApi(): Promise<YtApi> {
  const win = window as YtWindow;
  if (win.YT?.Player) return Promise.resolve(win.YT);
  apiPromise ??= new Promise<YtApi>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("YouTube's player did not load")), LOAD_TIMEOUT_MS);
    const before = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      before?.();
      window.clearTimeout(timer);
      if (win.YT?.Player) resolve(win.YT);
      else reject(new Error("YouTube's player did not load"));
    };
    const script = document.createElement("script");
    script.src = API_URL;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("YouTube's player could not be loaded"));
    };
    document.head.append(script);
  });
  return apiPromise;
}

const safe = <T>(read: () => T, fallback: T): T => {
  try {
    return read();
  } catch {
    return fallback;
  }
};

/**
 * Puts YouTube's player in `element` (which it replaces) with the video cued, not playing. `onReady` gets the
 * player; `onError` gets YouTube's error code, or -1 when the API could not be loaded at all.
 */
export function createEmbed(element: HTMLElement, options: EmbedOptions): void {
  loadApi().then(
    (YT) => {
      let player: YtPlayer | null = null;
      const wrap = (p: YtPlayer): EmbedPlayer => ({
        play: () => p.playVideo(),
        pause: () => p.pauseVideo(),
        seek: (seconds) => p.seekTo(seconds, true),
        load: (videoId, start) => p.loadVideoById({ videoId, startSeconds: Math.max(0, start) }),
        setRate: (rate) => p.setPlaybackRate(rate),
        rate: () => safe(() => p.getPlaybackRate(), 1),
        time: () => safe(() => p.getCurrentTime(), 0),
        state: () => safe(() => p.getPlayerState(), EmbedState.unstarted),
        rates: () => safe(() => p.getAvailablePlaybackRates(), [1]),
        muted: () => safe(() => p.isMuted(), false),
        destroy: () => p.destroy(),
      });
      player = new YT.Player(element, {
        videoId: options.videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          playsinline: 1, // play in the page on iPhone, not in iOS's own fullscreen player
          rel: 0, // related videos from the same channel only
          // YouTube's fullscreen button only when asked: on iPhone it opens iOS's own player, which covers the whole
          // screen (no Safari bars) but shows nothing of the page (the move, the timer). Off elsewhere.
          fs: options.fullscreenButton ? 1 : 0,
          start: Math.floor(options.start ?? 0),
          origin: window.location.origin,
        },
        events: {
          onReady: () => player && options.onReady?.(wrap(player)),
          onStateChange: (event) => options.onState?.(event.data),
          onError: (event) => options.onError?.(event.data),
        },
      });
    },
    () => options.onError?.(-1),
  );
}

/** The video on YouTube itself, at a time. */
export const watchUrl = (videoId: string, seconds = 0): string =>
  `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${seconds > 0 ? `&t=${Math.floor(seconds)}s` : ""}`;
