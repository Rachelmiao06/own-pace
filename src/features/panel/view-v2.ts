// Pure decisions for the v2 card: turns a PanelViewV2 into the exact words and flags it shows.
// No DOM here, so all of it is unit tested in node.
import type { Command, PaceMode, PanelViewV2, Speed } from "../../shared/types";
import { cardContent, cardSettings, commandAcks, playingLines, voiceWords } from "./content";
import { matchPose, type PoseId } from "./figures";
import { formatTime } from "./view";

/**
 * Which screen the card shows.
 * off: only the switch. status: one message (loading, no captions, error). rest: the pause between
 * session videos. hold: paused and waiting for the user. playing: a move runs. finished: class done.
 */
export type CardMode = "off" | "status" | "rest" | "hold" | "playing" | "finished";

export interface CardText {
  mode: CardMode;
  statusText: string;
  /** Index of the current move, always a valid index or -1. */
  currentIndex: number;
  /** The large text. */
  moveName: string;
  /** Figure for the ring and the switch knob. */
  pose: PoseId;
  /** "Waiting for you · 0:12" or "Rest · 0:24"; empty otherwise. */
  timerText: string;
  /** Extra hold still to run, "+0:15"; empty when none. */
  extraText: string;
  /** "Next: Downward dog", "Last move", or empty. */
  nextText: string;
  /** The quiet "pauses when this move ends" line while playing; empty otherwise. */
  paceLine: string;
  /** "Move 3 of 12" while playing; empty otherwise. */
  progressText: string;
  /** The big blush button: Next at the end of a move, Go on after "wait". */
  primary: { command: Command; label: string; ariaLabel: string };
  /** "Video 2 of 3" in a session; empty otherwise. */
  sessionText: string;
  /** "Next: <title>" for the next video in a session; empty when none. */
  sessionNextText: string;
  paceMode: PaceMode;
  speed: Speed;
  /** Word beside the voice dot; empty when voice is off. */
  voiceWord: string;
  /** Voice is running (listening or just heard), so the mic toggle reads as pressed. */
  voiceOn: boolean;
  /** False when the browser has no speech recognition: the mic toggle is disabled. */
  voiceAvailable: boolean;
  /** Show the pace, speed and Moves controls (only once there are moves to control; see cardParts). */
  showControls: boolean;
}

const DEFAULT_MODE: PaceMode = "wait";
const DEFAULT_SPEED: Speed = 1;

export function describeCard(view: PanelViewV2): CardText {
  const player = view.player;
  const session = view.session;
  const base: CardText = {
    mode: "status",
    statusText: "",
    currentIndex: -1,
    moveName: "",
    pose: "stand",
    timerText: "",
    extraText: "",
    nextText: "",
    paceLine: "",
    progressText: "",
    primary: { command: "next", label: cardContent.next, ariaLabel: cardContent.nextLabel },
    sessionText: session ? cardContent.sessionPosition(session.position + 1, session.total) : "",
    sessionNextText: session?.nextTitle ? `${cardContent.nextPrefix} ${session.nextTitle}` : "",
    paceMode: player?.mode ?? DEFAULT_MODE,
    speed: player?.speed ?? DEFAULT_SPEED,
    voiceWord: voiceWords[view.voice] ?? "",
    voiceOn: view.voice === "listening" || view.voice === "heard",
    voiceAvailable: view.voice !== "unavailable",
    showControls: false,
  };

  if (view.status === "off") return { ...base, mode: "off", sessionText: "", sessionNextText: "" };

  // The rest between session videos wins over everything else: the old video is over, the next not open yet.
  if (session && typeof session.restLeft === "number") {
    return {
      ...base,
      mode: "rest",
      pose: "rest",
      moveName: cardContent.restPrefix,
      timerText: `${cardContent.restPrefix} · ${formatTime(session.restLeft)}`,
      nextText: base.sessionNextText,
    };
  }

  if (view.status === "loading") return { ...base, statusText: cardContent.loading };
  if (view.status === "no-captions") return { ...base, statusText: view.message || cardContent.noCaptionsFallback };
  if (view.status === "error") return { ...base, statusText: view.message || cardContent.errorFallback };
  if (view.moves.length === 0) return { ...base, statusText: cardContent.noMoves };

  const withControls = { ...base, showControls: true };
  if (player?.finished) {
    return {
      ...withControls,
      mode: "finished",
      currentIndex: view.moves.length - 1,
      moveName: cardContent.finished,
      pose: "rest",
      paceLine: cardContent.finishedHint,
      nextText: base.sessionNextText,
    };
  }

  // An index outside the list counts as "before the first move" rather than crashing.
  const raw = player ? player.index : -1;
  const currentIndex = Number.isInteger(raw) && raw >= 0 && raw < view.moves.length ? raw : -1;
  const current = currentIndex >= 0 ? view.moves[currentIndex] : undefined;
  const upcoming = view.moves[currentIndex + 1];
  const nextText = upcoming ? `${cardContent.nextPrefix} ${upcoming.name}` : current ? cardContent.lastMove : "";
  const extra = player && player.extraHoldLeft > 0 ? `+${formatTime(player.extraHoldLeft)}` : "";
  const shared = {
    ...withControls,
    currentIndex,
    moveName: current ? current.name : cardContent.beforeFirstMove,
    pose: current ? matchPose(current.name) : ("stand" as PoseId),
    nextText,
    extraText: extra,
  };

  const paused = player?.phase === "holding" || player?.phase === "waiting";
  if (current && paused) {
    const waiting = player?.phase === "waiting";
    return {
      ...shared,
      mode: "hold",
      timerText: `${cardContent.waitingPrefix} · ${formatTime(player?.holdSeconds ?? 0)}`,
      primary: waiting
        ? { command: "go", label: cardContent.go, ariaLabel: cardContent.goLabel }
        : { command: "next", label: cardContent.next, ariaLabel: cardContent.nextLabel },
    };
  }

  return {
    ...shared,
    mode: "playing",
    paceLine: current ? playingLines[base.paceMode] : "",
    progressText: current ? cardContent.progress(currentIndex + 1, view.moves.length) : "",
  };
}

/**
 * Which optional controls the card draws. A control whose feature does not exist yet is left out of
 * the card entirely, so nothing on screen does nothing. All default to false.
 */
export interface CardFeatures {
  /** The small Back / Wait / +15 s / Skip row. */
  extraCommands: boolean;
  /** The Wait for me / Flow / Just play control. */
  paceModes: boolean;
  /** The 0.75x / 1x / 1.25x control. */
  speed: boolean;
  /** The voice dot in the header and the mic toggle in the footer. */
  voice: boolean;
  /** The "Video 2 of 3 · Next: ..." line. */
  session: boolean;
}

export const NO_FEATURES: CardFeatures = {
  extraCommands: false,
  paceModes: false,
  speed: false,
  voice: false,
  session: false,
};

/** Fills in every feature the caller left out as false. */
export function resolveFeatures(features: Partial<CardFeatures> = {}): CardFeatures {
  return { ...NO_FEATURES, ...features };
}

/** Which parts of the card are visible right now, from the words and the features it was mounted with. */
export interface CardParts {
  actions: boolean;
  tools: boolean;
  session: boolean;
  sessionNext: boolean;
  settings: boolean;
  paceGroup: boolean;
  speedGroup: boolean;
  voice: boolean;
  footer: boolean;
  movesBtn: boolean;
  mic: boolean;
}

export function cardParts(text: CardText, features: CardFeatures): CardParts {
  const on = text.mode !== "off";
  const commands = text.mode === "hold" || text.mode === "playing";
  const isStatus = text.mode === "status";
  const settings = text.showControls && (features.paceModes || features.speed);
  const mic = features.voice && (text.showControls || isStatus);
  return {
    actions: commands,
    tools: commands && features.extraCommands,
    // Session progress is hidden during rest, whose screen already names the next video.
    session: features.session && text.sessionText !== "" && text.mode !== "rest",
    sessionNext: features.session && text.sessionNextText !== "" && text.mode !== "finished",
    settings,
    paceGroup: settings && features.paceModes,
    speedGroup: settings && features.speed,
    voice: features.voice && on && text.voiceWord !== "",
    footer: text.showControls || mic,
    movesBtn: text.showControls,
    mic,
  };
}

/** How a row of the move list looks: done (sand), current (blush) or still to come. */
export function rowState(index: number, currentIndex: number, finished: boolean): "done" | "current" | "todo" {
  if (finished) return "done";
  if (index === currentIndex) return "current";
  return index < currentIndex ? "done" : "todo";
}

/** The acknowledgement of the last command, remembered between renders. */
export interface AckState {
  /** What was last acknowledged, as "command@speed", so a second "slower" (new speed) shows again. */
  key: string;
  text: string;
  /** Time (ms) after which the text is hidden. */
  until: number;
}

export const NO_ACK: AckState = { key: "", text: "", until: 0 };

/**
 * Starts a new acknowledgement when the last command changed. The contract gives no counter, so
 * the same command twice in a row (Again, Again) is acknowledged only once; slower and faster
 * still show again because the speed in the key changes.
 */
export function updateAck(prev: AckState, command: Command | undefined, speed: Speed, now: number): AckState {
  if (!command) return prev.key === "" ? prev : NO_ACK;
  const key = `${command}@${speed}`;
  if (key === prev.key) return prev;
  return { key, text: commandAcks[command](speed), until: now + cardSettings.ackMs };
}

/** The acknowledgement to show right now, or "" once it has run out. */
export function ackText(state: AckState, now: number): string {
  return now < state.until ? state.text : "";
}

/**
 * The drawer is owned by the card. A value the caller passes in is followed only when it changes,
 * so a caller that keeps passing an old value does not fight the user's own clicks.
 */
export function resolveDrawer(
  own: boolean,
  lastPassed: boolean | undefined,
  passed: boolean | undefined,
): { open: boolean; lastPassed: boolean | undefined } {
  if (passed !== undefined && passed !== lastPassed) return { open: passed, lastPassed: passed };
  return { open: own, lastPassed };
}
