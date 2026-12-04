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
  /** The creator's channel name, when YouTube gave one. */
  author?: string;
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
  /**
   * "talk": not exercise (opening chat, a sponsor read, the "thanks for watching" outro), so "my version"
   * can leave it out by default. Missing means "move". Set by the moves feature; never removes a part.
   */
  kind?: "move" | "talk";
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

// ---------------------------------------------------------------------------------------------
// Version 2 contracts (docs/BLUEPRINT.md). Added 2026-12-02. Additive only: v1 code still compiles.
// Each v2 branch implements its part against these; the integration step wires them together.
// ---------------------------------------------------------------------------------------------

/** The fixed command set. Keys and voice both produce these; voice adds no logic of its own. */
export type Command = "next" | "again" | "back" | "wait" | "go" | "longer" | "slower" | "faster" | "skip";

/** How a video behaves. One choice per video. */
export type PaceMode = "wait" | "flow" | "play";

/** Playback speeds offered, slowest first. "slower" and "faster" step through these. */
export const SPEEDS = [0.75, 1, 1.25] as const;
export type Speed = (typeof SPEEDS)[number];

/**
 * Per-video settings. In a session they come from the session item; on a single video, from the card.
 * `speed` is the whole-video shortcut (blueprint step 5). Speed per move is part of the saved version,
 * which the edit feature (`src/features/edit/`) owns and defines.
 */
export interface PaceSettings {
  mode: PaceMode;
  speed: Speed;
  /** Start times (seconds) of moves to skip in this video. */
  skippedStarts: number[];
}

/** What the v2 player is doing right now. Extends the v1 state. */
export interface PlayerStateV2 extends Omit<PlayerState, "phase"> {
  mode: PaceMode;
  speed: Speed;
  /** "waiting" after a "wait" command (mid-move), as opposed to "holding" at the end of a move. */
  phase: "playing" | "holding" | "waiting";
  /** Seconds of extra hold still to run from "longer"; 0 when none. */
  extraHoldLeft: number;
  /** The last command applied, for the card to acknowledge it briefly ("Again", "Slower: 0.75x"). */
  lastCommand?: Command;
  /** True after the last move has ended (the video is finished or playing out its end). */
  finished: boolean;
}

/** The v2 player, returned by the playback feature. */
export interface PlayerControllerV2 {
  run(command: Command): void;
  jumpTo(index: number): void;
  setSettings(settings: Partial<PaceSettings>): void;
  getState(): PlayerStateV2;
  destroy(): void;
}

/** One video in a session. */
export interface SessionItem {
  videoId: string;
  /** Shown in the session list; may be empty until the video has been opened once. */
  title: string;
  settings: PaceSettings;
  /** Seconds of rest after this video before the next opens. 0 = straight on. */
  restAfter: number;
}

/** A class built from several videos. */
export interface Session {
  id: string;
  name: string;
  items: SessionItem[];
  /** ISO date string. */
  updatedAt: string;
}

/** Where the open video sits in a running session, if any. */
export interface SessionProgress {
  sessionId: string;
  sessionName: string;
  /** 0-based position of the open video. */
  position: number;
  total: number;
  /** Title of the next video, if any. */
  nextTitle?: string;
  /** Seconds left in the rest between videos; present only while resting. */
  restLeft?: number;
  /** A My Week session (issue #80): the context line ("Tuesday mobility · video 2 of 3"). */
  label?: string;
  /** A My Week session: true when a next video exists, so the last kept move offers "Next video: <title> →". */
  nextVideo?: boolean;
  /** A My Week session: the next video's title while its page opens. */
  opening?: string;
  /** A My Week session after its last video: "Session done · 42 min". */
  done?: string;
}

/** State of voice control, shown as a small dot and word on the card. */
export type VoiceStatus = "off" | "listening" | "heard" | "unavailable" | "denied";

/** Returned by the voice feature. */
export interface VoiceHandle {
  start(): void;
  stop(): void;
  getStatus(): VoiceStatus;
  destroy(): void;
}

/** What the v2 card shows. The panel stays a pure view. */
export interface PanelViewV2 {
  /** "off": only the switch shows (scribble knob). */
  status: "off" | "loading" | "ready" | "no-captions" | "error";
  message?: string;
  moves: Move[];
  player?: PlayerStateV2;
  /** Whether the move-list drawer is open. Owned by the panel itself; integration passes it through. */
  drawerOpen?: boolean;
  session?: SessionProgress;
  voice: VoiceStatus;
  /** The video's id, for its cover in the card header (optional; no cover when missing). */
  videoId?: string;
  /** The creator's channel name for the header (optional). */
  author?: string;
  /** The video's own title, the header's bold line (optional; the channel name stands in without it). */
  videoTitle?: string;
  /** The video's length in seconds for the header (optional). */
  duration?: number;
}

export interface PanelHandlersV2 {
  /** The switch: true = on for this video, false = off. */
  onToggle(on: boolean): void;
  onCommand(command: Command): void;
  onJump(index: number): void;
  onSettings(settings: Partial<PaceSettings>): void;
  /** Voice on or off (it is off by default). */
  onVoice(on: boolean): void;
}

export interface PanelHandleV2 {
  render(view: PanelViewV2): void;
  destroy(): void;
}
