// Shared contracts between features. SHARED FILE: say so before changing it.

/** One caption line read from the video. `index` is its position in the list (0-based). */
export interface CaptionLine {
  index: number;
  /** Seconds from the start of the video. */
  start: number;
  text: string;
}

/**
 * A chapter of the video: one the creator added, or, when the creator added none, one YouTube
 * generated itself (see `useAutoChapters` in src/features/captions/content.ts).
 */
export interface Chapter {
  title: string;
  start: number;
}

/** Everything the captions feature reads from the YouTube page. */
export interface VideoData {
  videoId: string;
  title: string;
  /** Seconds. */
  duration: number;
  /** Empty when the video has no captions, and also when they could not be read. */
  captions: CaptionLine[];
  /** Empty when the video has no chapters. */
  chapters: Chapter[];
}

/** One move in a video: the unit the player controls. */
export interface Move {
  name: string;
  /** Seconds from the start of the video. */
  start: number;
  end: number;
}

/** Where the move list came from, shown in the panel so the user knows how far to trust it. */
export type MoveSource = "ai" | "chapters" | "captions-heuristic";

export interface MoveList {
  moves: Move[];
  source: MoveSource;
  /** True when a key is saved and the AI was asked but gave no usable list, so `source` is a fallback. */
  aiFailed?: boolean;
}

/** What the player is doing right now. */
export interface PlayerState {
  /** Index into the move list, or -1 before the first move starts. */
  index: number;
  /** "playing": the video runs. "holding": paused at the end of a move, waiting for "next". */
  phase: "playing" | "holding";
  /** Whole seconds spent in the current hold. 0 while playing. */
  holdSeconds: number;
}

/** Returned by the playback feature. */
export interface PlayerController {
  /** Leave the hold (or skip ahead) and play the next move. */
  next(): void;
  /** Replay the current move from its start. */
  again(): void;
  /** Jump to a move and play it. */
  jumpTo(index: number): void;
  getState(): PlayerState;
  /** Stop controlling the video and remove every listener. */
  destroy(): void;
}

/** What the panel shows. The panel is a pure view: it renders this and reports clicks. */
export interface PanelView {
  /** "off": Own Pace is not running on this video; only a small "start" pill is shown. */
  status: "off" | "loading" | "ready" | "no-captions" | "error";
  /** Shown for "error" and "no-captions". */
  message?: string;
  moves: Move[];
  source?: MoveSource;
  /** The AI was tried and failed; the panel says so next to the source line. */
  aiFailed?: boolean;
  player?: PlayerState;
}

export interface PanelHandlers {
  onNext(): void;
  onAgain(): void;
  onJump(index: number): void;
  /** The user asked for Own Pace on this video (it never starts by itself). */
  onStart(): void;
  /** The user switched Own Pace off for this video. */
  onStop(): void;
}

/** Returned by the panel feature. */
export interface PanelHandle {
  render(view: PanelView): void;
  destroy(): void;
}
