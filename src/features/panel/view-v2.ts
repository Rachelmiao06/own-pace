// Pure decisions for the v2 card: turns a PanelViewV2 into the exact words and flags it shows.
// No DOM here, so all of it is unit tested in node.
import type { Command, Move, PaceMode, PanelViewV2, Speed } from "../../shared/types";
import { cardContent, cardSettings, commandAcks, sessionContent, voiceWords } from "./content";
import { formatTime } from "./view";

/** How a move looks in the list: done, current or still to come. */
export type RowState = "done" | "current" | "todo";

/** What the header says about the video. Every field is "" when it is not known. */
export interface CardHeader {
  /** The YouTube cover, only for a valid 11-character video id. */
  thumbUrl: string;
  /** The video's length on the cover's badge, "20:00". */
  badge: string;
  /** The video's title, in bold (the creator's name when the title is not known). */
  title: string;
  /** "Action Jacquelyn · 12 min", muted: the creator (when the title is shown above) and my version's length. */
  meta: string;
}

/**
 * The header line under the creator: length and move count, whichever are known. The length is my version's
 * (`timeLeft.total`: removed parts out, copies in, each part at its speed) once that is known, so the header and
 * the "about 12 min left" line under the move never disagree; the cover's badge keeps the video's own length.
 */
export function describeHeader(view: PanelViewV2 & { timeLeft?: { total: number } }): CardHeader {
  const id = view.videoId && /^[\w-]{11}$/.test(view.videoId) ? view.videoId : "";
  const length = typeof view.duration === "number" && view.duration > 0 ? view.duration : 0;
  const mine = view.timeLeft && view.timeLeft.total > 0 ? view.timeLeft.total : length;
  // As on the reference card: the title in bold, "Creator · 12 min" under it. Without a title the creator is the
  // bold line and only the length is under it. The timeline shows the parts.
  const title = (view.videoTitle ?? "").trim();
  const author = view.author?.trim() ?? "";
  const parts = [title ? author : "", mine ? cardContent.lengthLabel(mine) : ""].filter((part) => part !== "");
  return {
    thumbUrl: id ? cardContent.thumbnailUrl(id) : "",
    badge: length ? formatTime(length) : "",
    title: title || author,
    meta: parts.join(cardContent.metaSeparator),
  };
}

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
  header: CardHeader;
  /** How many moves the video has (for the list's open/close button). */
  moveCount: number;
  /** "Waiting for you · 0:12" or "Rest · 0:24"; empty otherwise. */
  timerText: string;
  /** Extra hold still to run, "Holding 15 s longer" (counting down); empty when none. */
  extraText: string;
  /** "Next: Downward dog", "Last move", or empty. Shown only on the rest and finished screens. */
  nextText: string;
  /** The quiet line under "Class done"; empty otherwise. */
  paceLine: string;
  /** "Move 3 of 12" while playing; empty otherwise. The time left and the bar come from progress-view.ts. */
  progressText: string;
  /**
   * The Next action. At a hold it is the wide pink button, "Next: Low lunge" (Go on after "wait");
   * while playing it is a quiet "Next".
   */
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

export function describeCard(view: PanelViewV2 & { playerError?: boolean }): CardText {
  const player = view.player;
  const session = view.session;
  const base: CardText = {
    mode: "status",
    statusText: "",
    currentIndex: -1,
    moveName: "",
    header: describeHeader(view),
    moveCount: view.moves.length,
    timerText: "",
    extraText: "",
    nextText: "",
    paceLine: "",
    progressText: "",
    primary: { command: "next", label: cardContent.next, ariaLabel: cardContent.nextLabel },
    sessionText: session ? (session.label ?? cardContent.sessionPosition(session.position + 1, session.total)) : "",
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
      moveName: cardContent.restPrefix,
      timerText: `${cardContent.restPrefix} · ${formatTime(session.restLeft)}`,
      nextText: base.sessionNextText,
    };
  }

  if (view.status === "loading") return { ...base, statusText: cardContent.loading };
  // A My Week session whose video YouTube can't play: say so plainly; the card's "Next video" goes on from here.
  if ((view.status === "error" || view.status === "no-captions") && view.playerError && session && !session.done)
    return { ...base, statusText: sessionContent.cantPlay };
  if (view.status === "no-captions") return { ...base, statusText: view.message || cardContent.noCaptionsFallback };
  if (view.status === "error") return { ...base, statusText: view.message || cardContent.errorFallback };
  if (view.moves.length === 0) return { ...base, statusText: cardContent.noMoves };

  const withControls = { ...base, showControls: true };
  // A My Week session after its last video: a calm done state ("Workout complete · 42 min").
  if (session?.done) {
    return {
      ...withControls,
      mode: "finished",
      currentIndex: view.moves.length - 1,
      moveName: session.done,
      paceLine: sessionContent.doneHint,
      nextText: "",
      sessionNextText: "",
    };
  }
  if (player?.finished) {
    return {
      ...withControls,
      mode: "finished",
      currentIndex: view.moves.length - 1,
      moveName: cardContent.finished,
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
  const extra = player && player.extraHoldLeft > 0 ? cardContent.holdingLonger(holdAmount(player.extraHoldLeft)) : "";
  const shared = {
    ...withControls,
    currentIndex,
    moveName: current ? current.name : cardContent.beforeFirstMove,
    nextText,
    extraText: extra,
  };

  const paused = player?.phase === "holding" || player?.phase === "waiting";
  if (current && paused) {
    const waiting = player?.phase === "waiting";
    const nextUp = upcoming
      ? {
          command: "next" as Command,
          label: `${cardContent.nextPrefix} ${upcoming.name}`,
          ariaLabel: cardContent.nextToLabel(upcoming.name),
        }
      : { command: "next" as Command, label: cardContent.next, ariaLabel: cardContent.nextLabel };
    return {
      ...shared,
      mode: "hold",
      timerText: `${cardContent.waitingPrefix} · ${formatTime(player?.holdSeconds ?? 0)}`,
      primary: waiting ? { command: "go", label: cardContent.go, ariaLabel: cardContent.goLabel } : nextUp,
    };
  }

  return {
    ...shared,
    mode: "playing",
    progressText: current ? cardContent.progress(currentIndex + 1, view.moves.length) : "",
  };
}

/** "15 s" under a minute, "1:15" from a minute on. */
export function holdAmount(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return whole < 60 ? cardContent.seconds(whole) : formatTime(whole);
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
  /** The move list on the card (always there once there are moves). */
  list: boolean;
  tools: boolean;
  session: boolean;
  sessionNext: boolean;
  settings: boolean;
  paceGroup: boolean;
  speedGroup: boolean;
  voice: boolean;
  footer: boolean;
  /** The "All moves" text button under the list; only when there are more moves than fit. */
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
    list: text.showControls,
    tools: commands && features.extraCommands,
    // Session progress is hidden during rest, whose screen already names the next video.
    session: features.session && text.sessionText !== "" && text.mode !== "rest",
    sessionNext: features.session && text.sessionNextText !== "" && text.mode !== "finished",
    settings,
    paceGroup: settings && features.paceModes,
    speedGroup: settings && features.speed,
    voice: features.voice && on && text.voiceWord !== "",
    // The footer now holds only the mic toggle; "All moves" sits under the list.
    footer: mic,
    movesBtn: text.showControls && text.moveCount > cardSettings.compactRows,
    mic,
  };
}

/** How a row of the move list looks: done (check mark), current (pink) or still to come. */
export function rowState(index: number, currentIndex: number, finished: boolean): RowState {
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

/**
 * The "Up next" line while a move plays (#96): the part after `currentIndex` in the play order (`moves` are the
 * order's parts, so a reorder shows at once), or "Last move". Pure.
 */
export function upNextText(moves: Pick<Move, "name">[], currentIndex: number): string {
  if (currentIndex < 0 || currentIndex >= moves.length) return "";
  const next = moves[currentIndex + 1];
  return next ? cardContent.upNext(next.name) : cardContent.lastMove;
}
