// Pure decisions for the features wired onto the card in issue #27: the "+15 s" action, the class rest, the quiet
// notice, practice counting and the "changed moves" count. No DOM and no chrome.*, so all of it is unit tested.
import type { PreferenceAction, PreferenceView } from "./preference-view";
import { featureFlags } from "../../shared/flags";
import type { VersionStep, VideoVersion } from "../edit";
import type { CardOptions } from "./edit-view";
import { sessionContent, wiringContent, wiringSettings } from "./content";
import type { SessionProgress } from "../../shared/types";
import type { CardMoment } from "./moment-view";
import type { TimelineInput } from "./timeline-view";
import type { CardText } from "./view-v2";

/** A short answer under a notice, as a quiet text button. */
export type NoticeAnswer = "useShared" | "keepMine" | "undo" | "restart" | "useNewCut" | "keepMyCut" | "startVideo";

/** One quiet line on the card ("Link copied", "Use the shared version?"), with answers when it asks something. */
export interface CardNotice {
  text: string;
  answers: { answer: NoticeAnswer; label: string }[];
}

/** A class the video can be added to. */
export interface ClassChoice {
  id: string;
  name: string;
}

/** What the user did on the card besides commands, edits and the switches. */
export type CardAction =
  | { type: "share" }
  /** Opens the list of classes under "Add to class". */
  | { type: "pickClass" }
  /** Adds the video to this class; null makes a new class. */
  | { type: "addToClass"; classId: string | null }
  | { type: "mood"; mood: string }
  | { type: "answer"; answer: NoticeAnswer }
  /** During the rest between class videos. */
  | { type: "rest"; what: "skip" | "stop" }
  /** The saved-preference line, and "Remove saved preference" in ⋯ (preference-view.ts). */
  | { type: "preference"; what: PreferenceAction | "remove" }
  /** The list icon opened or closed the move list; the choice is remembered. */
  | { type: "list"; open: boolean }
  /** × on the one-time tip at the top of the list. */
  | { type: "dismissHint" }
  /** My Week: save this video to the Library (no date); schedule it on a day; open My Week (on a day, at an entry). */
  | { type: "saveToLibrary" }
  | { type: "schedule"; date: string }
  | { type: "viewWeek"; date?: string; entry?: string }
  | { type: "openWeek" }
  /** The gear's Settings link: the options page (where a Gemini key is added). */
  | { type: "openSettings" }
  /** "Save and cut" in the no-moves line's key field. The key goes straight to storage; it is never shown or logged. */
  | { type: "saveGeminiKey"; key: string };

/** What the card draws for the features of issue #27 (added to the view it is given). */
export interface CardExtras {
  /** True when "+15 s" can do something now. */
  canLonger?: boolean;
  notice?: CardNotice;
  /** Music moods for the mood choice, with the chosen one. */
  moods?: { id: string; label: string }[];
  mood?: string;
  /** True while the music waits for a click or key (the browser keeps the page silent until then). */
  musicWaiting?: boolean;
  /** The open "Add to class" list, or undefined when it is closed. */
  classChoices?: ClassChoice[];
  /** During the rest between class videos: "Next video in 0:30: Hips". */
  restLine?: string;
  /** The calm "Next" moment during a jump, or the "Skipping…" line (moment-view.ts). */
  moment?: CardMoment;
  /** Time still to play and the whole play order's time, speed applied (seconds), for the progress line. */
  timeLeft?: { left: number; total: number };
  /** An ad is playing: before the practice has started ("start") or in the middle of it ("middle"). */
  ad?: AdMoment;
  /** YouTube's player shows its own error screen ("Something went wrong"): the card says so in one plain line. */
  playerError?: boolean;
  /** The timeline: each part's playing length in my order and where the video is (timeline-view.ts). */
  timeline?: TimelineInput;
  /** A first cut is on the card while a better one is being made: the card shows "Cutting into moves". */
  cutting?: boolean;
  /** The saved-preference line under the buttons (preference-view.ts); undefined: no line. */
  preference?: PreferenceView;
  /** A preference is saved for this video: "Remove saved preference" shows in ⋯. */
  preferenceSaved?: boolean;
}

/** When an ad plays, relative to the practice. */
export type AdMoment = "start" | "middle";

/**
 * Which ad the card should speak of, or undefined for none. No ad line once my version has finished (an ad after
 * the end holds nothing up). Pure.
 */
export function adMoment(adPlaying: boolean, finished: boolean, hasPlayed: boolean): AdMoment | undefined {
  if (!adPlaying || finished) return undefined;
  return hasPlayed ? "middle" : "start";
}

/**
 * The ad line during a My Week session's first video, with the plain note that this may happen before each video.
 * Other videos and plain practice keep the line as it is. Pure.
 */
export function sessionAdLine(line: string, ad: AdMoment | undefined, session: { label?: string; position: number } | undefined, note: string): string {
  return line && ad && session?.label && session.position === 0 ? `${line} ${note}` : line;
}

/** The session's own primary button: its words, its spoken label and what a click does ("skip": next video). */
export interface SessionButton {
  text: string;
  label: string;
  rest: "skip" | "week" | "";
}

/**
 * A My Week session's primary button, or null for the card's usual one. "Back to My Week" after the last video,
 * "Opening <title>…" while the next one opens, and "Next video: <title>" after the last kept move. When the video
 * can't play (`stuck`: YouTube's error screen, or the card could not start on it) the button shows at once, and on
 * the last video it reads "Skip this video", so a session never dead-ends. Pure.
 */
export function sessionButton(sess: SessionProgress | undefined, atEnd: boolean, stuck: boolean): SessionButton | null {
  if (!sess) return null;
  if (sess.done) return { text: sessionContent.backToWeek, label: sessionContent.backToWeekLabel, rest: "week" };
  if (sess.opening) return { text: sessionContent.opening(sess.opening), label: sessionContent.opening(sess.opening), rest: "" };
  if (sess.nextVideo && sess.nextTitle && (atEnd || stuck))
    return { text: sessionContent.nextVideo(sess.nextTitle), label: sessionContent.nextVideoLabel(sess.nextTitle), rest: "skip" };
  if (stuck) return { text: sessionContent.skipVideo, label: sessionContent.skipVideoLabel, rest: "skip" };
  return null;
}

/** The card's one plain line during an ad, or "" when none plays. Pure. */
export function adLine(ad: AdMoment | undefined): string {
  if (ad === "start") return wiringContent.adBeforeStart;
  if (ad === "middle") return wiringContent.adInMiddle;
  return "";
}

// --- Hidden extras (src/shared/flags.ts) -----------------------------------------------------
// Music, sharing, classes, the practice log and Hold longer are built but hidden. These say what the card may
// still do, from the flags; the controller asks them, so "hidden" is one tested rule and not scattered ifs.

type Flags = typeof featureFlags;

/** False for a card action that belongs to a hidden extra: it then does nothing. Undo and the cut's questions always pass. */
export function actionAllowed(action: CardAction, flags: Flags = featureFlags): boolean {
  if (action.type === "share") return flags.share;
  // "rest" (Skip rest / Next video, Stop) also drives a My Week session, which is never hidden; it does nothing
  // without a running class or session.
  if (action.type === "pickClass" || action.type === "addToClass") return flags.classes;
  if (action.type === "mood") return flags.music;
  if (action.type === "answer" && (action.answer === "useShared" || action.answer === "keepMine")) return flags.share;
  return true;
}

/** The switches under "⋯": Wait for me, Mirror video, Spoken cues, and Music only while the music is not hidden. */
export function shownOptions(all: Required<CardOptions>, flags: Flags = featureFlags): CardOptions {
  const { music, ...rest } = all;
  return flags.music ? { ...rest, music } : rest;
}

/**
 * The keys' handlers for the segment player. With Hold longer hidden there is no `longer`, and keys.ts then leaves
 * the L key to YouTube.
 */
export function keyHandlers<T extends { longer(): void }>(player: () => T, flags: Flags = featureFlags): { longer?: () => void } {
  return flags.holdLonger ? { longer: () => player().longer() } : {};
}

/** The parts of the player state "+15 s" depends on. */
export interface LongerInput {
  index: number;
  phase: string;
  finished: boolean;
  extraSeconds: number;
}

/**
 * True when "+15 s" would add time now: a part is playing (or counting down the extra it already has), Wait for me
 * is off (every part already waits as long as you like) and it is not the last part (the video stops there anyway).
 */
export function canLonger(state: LongerInput, waitForMe: boolean, total: number, flags: Flags = featureFlags): boolean {
  if (!flags.holdLonger || waitForMe || state.finished || state.index < 0 || state.index >= total - 1) return false;
  return state.phase === "playing" || (state.phase === "holding" && state.extraSeconds > 0);
}

/** What the card shows differently because of the extras, worked out from its words and the extras. */
export interface ExtraWords {
  /** The card's timer line; empty in the countdown Hold longer made, where the badge counts down instead. */
  timerText: string;
  /** Show the timer row: there is a timer, or extra time ("Holding 12 s longer") to show. */
  timerRow: boolean;
  /** The rest between class videos: its line, and Skip rest / Stop instead of Next / Again. */
  rest: boolean;
  restLine: string;
  /** Show Hold longer next to Repeat move and Next move. */
  longer: boolean;
}

export function extraWords(text: CardText, extras: CardExtras): ExtraWords {
  const rest = text.mode === "rest" && typeof extras.restLine === "string" && extras.restLine !== "";
  const longerHold = text.mode === "hold" && text.extraText !== "";
  const timerText = longerHold || rest ? "" : text.timerText;
  const longer = (text.mode === "playing" || longerHold) && extras.canLonger === true;
  return {
    timerText,
    timerRow: timerText !== "" || (!rest && text.extraText !== ""),
    rest,
    restLine: rest ? (extras.restLine ?? "") : "",
    longer,
  };
}

/** The notice that asks whether to use a shared version. Without a version of my own, "No thanks" keeps the original. */
export function sharedNotice(haveMine: boolean): CardNotice {
  return {
    text: wiringContent.sharedAsk,
    answers: [
      { answer: "useShared", label: wiringContent.sharedYes },
      { answer: "keepMine", label: haveMine ? wiringContent.sharedKeepMine : wiringContent.sharedNo },
    ],
  };
}

/** A better cut is ready for a video the user has changed: it is only used after a yes. */
export function newCutNotice(coarserMoves?: number): CardNotice {
  if (coarserMoves !== undefined) {
    return {
      text: wiringContent.coarserAsk(coarserMoves),
      answers: [
        { answer: "useNewCut", label: wiringContent.coarserYes },
        { answer: "keepMyCut", label: wiringContent.coarserNo },
      ],
    };
  }
  return {
    text: wiringContent.newCutAsk,
    answers: [
      { answer: "useNewCut", label: wiringContent.newCutYes },
      { answer: "keepMyCut", label: wiringContent.newCutNo },
    ],
  };
}

/** A notice that only says something ("Link copied"). */
export const plainNotice = (text: string): CardNotice => ({ text, answers: [] });

// --- Practice counting -----------------------------------------------------------------------

/** Playing time and progress of one practice, counted once a second. */
export interface PracticeCount {
  /** Milliseconds the video actually played (not paused, not in a hold). */
  playedMs: number;
  /** When it was last counted (ms), or null before the first count. */
  lastAt: number | null;
  /** When the playing started (ms), or null before it did. */
  startedAt: number | null;
  /** Highest part reached in the play order, -1 before the first. */
  maxIndex: number;
}

export const NEW_PRACTICE: PracticeCount = { playedMs: 0, lastAt: null, startedAt: null, maxIndex: -1 };

/** One count: adds the time since the last one when the video was playing (a long gap counts as `maxTickGapMs`). */
export function countPractice(prev: PracticeCount, now: number, playing: boolean, index: number): PracticeCount {
  const gap = prev.lastAt === null ? 0 : Math.min(Math.max(0, now - prev.lastAt), wiringSettings.maxTickGapMs);
  return {
    playedMs: prev.playedMs + (playing ? gap : 0),
    lastAt: now,
    startedAt: prev.startedAt ?? (playing ? now : null),
    maxIndex: Math.max(prev.maxIndex, index),
  };
}

/** What goes into the practice log, or null when this practice is too short to log. */
export interface PracticeSummary {
  startedAt: number;
  minutes: number;
  movesDone: number;
  movesTotal: number;
}

/**
 * The practice to log when it ends: `finished` when the version played to its end, otherwise because FitQ was
 * switched off or the page changed. Moves done: all of them when finished, else the parts before the furthest one
 * reached. Minutes are whole, at least 1.
 */
export function practiceSummary(count: PracticeCount, finished: boolean, total: number, flags: Flags = featureFlags): PracticeSummary | null {
  // With the practice log hidden nothing is recorded.
  if (!flags.practiceLog) return null;
  const seconds = count.playedMs / 1000;
  const min = finished ? wiringSettings.minPracticeSecondsWhenFinished : wiringSettings.minPracticeSecondsWhenStopped;
  if (seconds < min || count.startedAt === null) return null;
  return {
    startedAt: count.startedAt,
    minutes: Math.max(1, Math.round(seconds / 60)),
    movesDone: finished ? total : Math.min(total, Math.max(0, count.maxIndex)),
    movesTotal: total,
  };
}

// --- "My versions" ---------------------------------------------------------------------------

const isTalk = (step: VersionStep): boolean => step.move.kind === "talk";

/**
 * How many steps of my version differ from a fresh one: copies, a speed other than 1, a part skipped (with
 * `skipTalk`, one that is not talk, or talk put back), and moves that are no longer in their place in time order.
 */
export function changedCount(version: VideoVersion, skipTalk = false): number {
  const originals = version.steps.filter((step) => step.copyOf === null);
  const inTime = [...originals].sort((a, b) => a.move.start - b.move.start);
  const moved = new Set(originals.filter((step, i) => inTime[i] !== step).map((step) => step.id));
  return version.steps.filter(
    (step) => step.copyOf !== null || step.speed !== 1 || step.removed !== (skipTalk && isTalk(step)) || moved.has(step.id),
  ).length;
}

