// The decisions for playing "my version": an ordered list of segments, with no DOM. Given what just
// happened, the segments and the previous state, what is the new state and what should be done to
// the video. segment-player.ts is the thin wiring. (tracker.ts is the same idea for today's
// time-ordered move list; the two are kept apart on purpose, see README.)
import type { PlayerState } from "../../shared/types";
import { cueSettings, cueText, longerSettings, playbackSettings, segmentSettings, shortSkipSettings } from "./content";
import type { ShortSkipMode } from "./content";

/**
 * One stretch of video to play, in play order. Segments can be out of time order and can repeat the
 * same stretch. Kept here (not imported from the edit feature) so the two features stay apart; the
 * edit feature's `Segment` has these fields and more, so it can be passed in as it is.
 */
export interface PlaySegment {
  name: string;
  /** Seconds from the start of the video. */
  start: number;
  end: number;
  /** Playback speed for this segment, 1 = normal. */
  speed: number;
}

/** What other features see. `index` is the position in the play order, not a move index. */
export interface SegmentPlayerState extends PlayerState {
  /** True once the last segment has ended (the video is paused there). */
  finished: boolean;
  /**
   * Extra hold from "longer", in whole seconds. While the segment plays: how much is waiting for its
   * end. During that hold: how much is left of the countdown (a UI can show "+0:12"). 0 when none.
   */
  extraSeconds: number;
  /**
   * True while a short removed stretch before the current segment is passed through instead of jumped
   * over (see `shortSkipSettings`): with "fast" it plays fast and quiet, so a card can say "Skipping…".
   * `index` is already the segment it is heading for.
   */
  skipping: boolean;
  /**
   * For about a second after a real jump starts: the move it is going to, and until when (Date.now()
   * milliseconds), so a card can show a calm "Next: <move>" while YouTube loads. null otherwise.
   */
  transition: { next: string; until: number } | null;
  /**
   * True while YouTube plays an ad in the video element. Nothing is done to the video then (no jump, no speed
   * change, no cue) and commands are not taken; a card should say so in plain words.
   */
  ad: boolean;
}

/** SegmentPlayerState plus what the decisions have to remember between events. */
export interface SegmentState extends Omit<SegmentPlayerState, "transition" | "ad"> {
  /** True from a "seeking" event until its "seeked"; ticks in between belong to the new place. */
  seeking: boolean;
  /** Where our own last seek was aimed, until its "seeked" arrives. null when none is pending. */
  ownSeekTo: number | null;
  /** True once the "Next: ..." cue was given for the coming end of this segment (or its extra hold). */
  cued: boolean;
}

/** Something that happened: a report from the video element, or a command from the user. */
export type SegmentEvent =
  | { type: "tick"; time: number; rate?: number }
  | { type: "seeking" }
  | { type: "seeked"; time: number }
  | { type: "play"; time: number }
  | { type: "second"; time?: number }
  | { type: "switched" }
  | { type: "next"; time: number; paused: boolean }
  | { type: "again"; time: number; paused: boolean }
  | { type: "jumpTo"; index: number; time: number }
  | { type: "longer" }
  | { type: "waitForMe"; on: boolean; time: number };

/** What the wiring should do to the video, in order. */
export type SegmentAction =
  | { type: "pause" }
  | { type: "play" }
  | { type: "seek"; time: number }
  | { type: "rate"; speed: number }
  /**
   * Chime and say `text` (the wiring skips it when muted or during an ad). `jump`: the video is about to jump, so
   * the cue is always given; without it the video just plays on, and the cue is given only after a quiet stretch
   * (`cueSettings.quietMs`).
   */
  | { type: "cue"; text: string; jump: boolean };

export interface SegmentResult {
  state: SegmentState;
  actions: SegmentAction[];
}

/** The settings a decision needs. */
export interface SegmentConfig {
  segments: PlaySegment[];
  waitForMe: boolean;
  /** What to do with a short removed stretch. Defaults to `shortSkipSettings.mode`. */
  shortSkip?: ShortSkipMode;
}

const unchanged = (state: SegmentState): SegmentResult => ({ state, actions: [] });

function playingAt(index: number, ownSeekTo: number | null = null): SegmentState {
  return {
    index,
    phase: "playing",
    holdSeconds: 0,
    finished: false,
    extraSeconds: 0,
    skipping: false,
    seeking: false,
    ownSeekTo,
    cued: false,
  };
}

/**
 * How the video gets from the end of `from` to the start of `to` when flowing:
 * - "join": `to` starts where `from` ends (within `joinGapSeconds`), so it plays straight on, no seek.
 * - "skip": `to` starts a little later (under `shortSkipSettings.maxSeconds`), so the gap is passed
 *   through (fast and quiet by default) instead of jumped over.
 * - "seek": anything else, a real jump.
 */
export type Transition = "join" | "skip" | "seek";

export function transitionKind(from: PlaySegment, to: PlaySegment, mode: ShortSkipMode = shortSkipSettings.mode): Transition {
  const gap = to.start - from.end;
  if (Math.abs(gap) <= segmentSettings.joinGapSeconds) return "join";
  if (mode !== "seek" && gap > 0 && gap < shortSkipSettings.maxSeconds) return "skip";
  return "seek";
}

const modeOf = (config: SegmentConfig): ShortSkipMode => config.shortSkip ?? shortSkipSettings.mode;

/**
 * Where segment `index` is over: the hold point when waiting (a little early, so the next
 * instruction is not heard), or the jump point when flowing. Flowing into a real jump (`next` given
 * and not joined or passed through), it is `seekLeadSeconds` early, so the fade-out has room.
 */
export function endPointOf(segment: PlaySegment, waitForMe: boolean, next?: PlaySegment, mode?: ShortSkipMode): number {
  let lead = segmentSettings.flowLeadSeconds;
  if (waitForMe) lead = playbackSettings.pauseLeadSeconds;
  else if (next && transitionKind(segment, next, mode) === "seek") lead = segmentSettings.seekLeadSeconds;
  // A segment shorter than the lead would end the instant it starts; end halfway instead.
  return Math.max(segment.end - lead, (segment.start + segment.end) / 2);
}

/** Where the current segment is over, given what comes after it. */
function endOf(state: SegmentState, config: SegmentConfig): number {
  const { segments } = config;
  return endPointOf(segments[state.index], config.waitForMe, segments[state.index + 1], modeOf(config));
}

/**
 * Milliseconds of real time until the current segment ends (or, while passing through a short gap,
 * until the next segment starts), for a precise timer. null when nothing is coming.
 */
export function msUntilEnd(state: SegmentState, config: SegmentConfig, time: number, rate: number): number | null {
  const segment = config.segments[state.index];
  if (!segment || state.phase !== "playing" || state.finished || state.seeking || !(rate > 0)) return null;
  const until = state.skipping ? segment.start : endOf(state, config);
  return Math.max(0, ((until - time) / rate) * 1000);
}

/**
 * Start segment `index`: set its speed and, unless the video is already at its start (two segments
 * that follow each other in the video), seek there. `forceSeek` always goes back to the start.
 */
function goTo(index: number, segments: PlaySegment[], time: number, play: boolean, forceSeek = false): SegmentResult {
  const segment = segments[index];
  const actions: SegmentAction[] = [{ type: "rate", speed: segment.speed }];
  const joins = time >= segment.start - segmentSettings.joinGapSeconds && time <= segment.start + segmentSettings.joinGapSeconds;
  let ownSeekTo: number | null = null;
  if (forceSeek || !joins) {
    actions.push({ type: "seek", time: segment.start });
    ownSeekTo = segment.start;
  }
  if (play) actions.push({ type: "play" });
  return { state: playingAt(index, ownSeekTo), actions };
}

function finish(state: SegmentState): SegmentResult {
  return {
    state: { ...state, phase: "playing", holdSeconds: 0, finished: true, extraSeconds: 0, skipping: false, seeking: false, ownSeekTo: null },
    actions: [{ type: "pause" }],
  };
}

/** Indexes in play order, starting at `from` and wrapping round, so the current pass is preferred. */
function fromCurrent(count: number, from: number): number[] {
  const start = from >= 0 && from < count ? from : 0;
  return Array.from({ length: count }, (_, i) => (start + i) % count);
}

/** The segment that contains `time`, looking from `current` onward first. -1 when none does. */
export function segmentContaining(segments: PlaySegment[], time: number, current: number): number {
  const tolerance = playbackSettings.startToleranceSeconds;
  return fromCurrent(segments.length, current).find((i) => time >= segments[i].start - tolerance && time < segments[i].end) ?? -1;
}

/**
 * For a time in a gap (a removed move): the segment that starts soonest after it in the video. When
 * several start there (a repeated stretch), the first one from `current` onward. -1 when none does.
 */
export function segmentAfter(segments: PlaySegment[], time: number, current: number): number {
  let found = -1;
  for (const i of fromCurrent(segments.length, current)) {
    if (segments[i].start > time && (found < 0 || segments[i].start < segments[found].start)) found = i;
  }
  return found;
}

/**
 * The state to begin in, and what to do, when my version is switched on with the video at `time`.
 * - `startIndex` given: that segment, from its start (a caller that knows where to begin).
 * - The video has only just begun (`freshStartSeconds` into the earliest kept part, so a removed talk intro does not
 *   count): the first segment of my order, from its start. Before, a video that had played its 30 s intro and a few
 *   seconds more began in the move there, and the move dragged to first place was skipped (QA 2026-12-03).
 * - Otherwise the video is not moved: it carries on in the segment that holds `time`, at that segment's speed.
 *   In a removed part it goes to the next kept segment; past every segment, to the first one.
 */
export function initialSegmentState(config: SegmentConfig, time: number, startIndex?: number): SegmentResult {
  const { segments } = config;
  if (segments.length === 0) return unchanged({ ...playingAt(-1), finished: true });
  if (startIndex !== undefined) {
    const index = Number.isInteger(startIndex) && startIndex >= 0 && startIndex < segments.length ? startIndex : 0;
    return goTo(index, segments, time, false);
  }
  const earliest = Math.min(...segments.map((segment) => segment.start));
  if (!(time > earliest + segmentSettings.freshStartSeconds)) return goTo(0, segments, time, false);
  const inside = segmentContaining(segments, time, 0);
  if (inside >= 0) return { state: playingAt(inside), actions: [{ type: "rate", speed: segments[inside].speed }] };
  const after = segmentAfter(segments, time, 0);
  return goTo(after >= 0 ? after : 0, segments, time, false);
}

/**
 * Of the segments that pass `fits`, the one nearest to `current` in my order (the later one when two are as near).
 * -1 when none fits. A scrub uses this, so with a copy elsewhere in the order it lands on the step next to where the
 * user was, not on the first copy found, and no move is played twice or left out for it.
 */
export function nearestInOrder(segments: PlaySegment[], current: number, fits: (segment: PlaySegment) => boolean): number {
  let found = -1;
  segments.forEach((segment, i) => {
    if (!fits(segment)) return;
    const d = Math.abs(i - current);
    const best = Math.abs(found - current);
    if (found < 0 || d < best || (d === best && i > found)) found = i;
  });
  return found;
}

/**
 * The user scrubbed to `time`: follow them to the step there, or (in a removed move) to the kept step that starts
 * soonest after it, instead of fighting back. Among copies of that stretch: the one they are on, else the nearest
 * to it in my order.
 */
function follow(state: SegmentState, segments: PlaySegment[], time: number): SegmentResult {
  const tolerance = playbackSettings.startToleranceSeconds;
  const inside = nearestInOrder(segments, state.index, (s) => time >= s.start - tolerance && time < s.end);
  if (inside >= 0) {
    // Still in the same segment: the extra time asked for is kept.
    const extraSeconds = inside === state.index ? state.extraSeconds : 0;
    return { state: { ...playingAt(inside), extraSeconds }, actions: [{ type: "rate", speed: segments[inside].speed }] };
  }
  const soonest = Math.min(...segments.filter((s) => s.start > time).map((s) => s.start));
  const after = nearestInOrder(segments, state.index, (s) => s.start === soonest);
  // Scrubbing into a removed move skips ahead to the next kept one; it does not start playing if paused.
  if (after >= 0) return goTo(after, segments, time, false, true);
  // Past every segment: my version is over. Leave the video alone (no pause) so the scrub is respected.
  return unchanged({ ...state, phase: "playing", holdSeconds: 0, finished: true, extraSeconds: 0, skipping: false, seeking: false, ownSeekTo: null });
}

/**
 * What the cue says before segment `index` ends: the next segment's name, or "Again" when the next
 * one is another copy of the same move, so nobody thinks the video moved on. null after the last.
 */
export function cueLine(segments: PlaySegment[], index: number): string | null {
  const current = segments[index];
  const next = segments[index + 1];
  if (!current || !next) return null;
  return next.name === current.name ? cueText.again(next.name) : cueText.next(next.name);
}

function cue(state: SegmentState, segments: PlaySegment[], jump: boolean): SegmentResult {
  const text = cueLine(segments, state.index);
  if (text === null) return unchanged(state);
  return { state: { ...state, cued: true }, actions: [{ type: "cue", text, jump }] };
}

/**
 * While a segment plays: give the cue once its end is `leadSeconds` of real time away. Not with
 * "wait for me" on (the hold's own announcement names the next move), and not while extra time is
 * waiting (the cue then comes near the end of that hold instead).
 */
function cueIfDue(state: SegmentState, config: SegmentConfig, time: number, rate: number): SegmentResult {
  if (state.cued || config.waitForMe || state.extraSeconds > 0 || !(rate > 0)) return unchanged(state);
  const left = (endOf(state, config) - time) / rate;
  if (left > cueSettings.leadSeconds) return unchanged(state);
  const current = config.segments[state.index];
  const next = config.segments[state.index + 1];
  if (!next) return unchanged(state);
  const jump = transitionKind(current, next, modeOf(config)) !== "join";
  // Playing straight on into a part with the same name (the same move, cut in two): nothing to say.
  if (!jump && next.name === current.name) return unchanged({ ...state, cued: true });
  return cue(state, config.segments, jump);
}

/**
 * Flowing off the end of the current segment while the video plays: straight on when the next one
 * follows in the video, through a short gap fast and quiet, or a real jump.
 */
function flowOn(state: SegmentState, config: SegmentConfig, time: number): SegmentResult {
  const { segments } = config;
  const current = segments[state.index];
  const nextIndex = state.index + 1;
  const next = segments[nextIndex];
  const mode = modeOf(config);
  const kind = transitionKind(current, next, mode);
  if (kind === "join") return { state: playingAt(nextIndex), actions: [{ type: "rate", speed: next.speed }] };
  if (kind === "skip") {
    const speed = mode === "fast" ? shortSkipSettings.fastSpeed : current.speed;
    return { state: { ...playingAt(nextIndex), skipping: true }, actions: [{ type: "rate", speed }] };
  }
  return goTo(nextIndex, segments, time, false, true);
}

/** Leave the end of the current segment for the next one (or finish after the last). */
function advance(state: SegmentState, segments: PlaySegment[], time: number, play: boolean): SegmentResult {
  if (state.index + 1 >= segments.length) return finish(state);
  return goTo(state.index + 1, segments, time, play);
}

export function stepSegments(state: SegmentState, config: SegmentConfig, event: SegmentEvent): SegmentResult {
  const { segments, waitForMe } = config;
  if (segments.length === 0) return unchanged(state);

  switch (event.type) {
    case "tick": {
      if (state.phase === "holding" || state.finished || state.seeking || state.index < 0) return unchanged(state);
      const segment = segments[state.index];
      if (state.skipping) {
        // Passing through a short gap: once the segment's start is reached, play it at its own speed.
        if (event.time < segment.start - playbackSettings.startToleranceSeconds) return unchanged(state);
        return { state: { ...state, skipping: false }, actions: [{ type: "rate", speed: segment.speed }] };
      }
      if (event.time < endOf(state, config)) return cueIfDue(state, config, event.time, event.rate ?? 1);
      if (state.index + 1 >= segments.length) return finish(state);
      if (waitForMe) {
        return { state: { ...state, phase: "holding", holdSeconds: 0, extraSeconds: 0 }, actions: [{ type: "pause" }] };
      }
      // Extra time asked for: hold for it, then go on by itself. The cue comes near the end of the hold.
      if (state.extraSeconds > 0) {
        return { state: { ...state, phase: "holding", holdSeconds: 0, cued: false }, actions: [{ type: "pause" }] };
      }
      // Flowing: the video is already playing, so the jump needs no play().
      return flowOn(state, config, event.time);
    }

    case "seeking":
      return unchanged({ ...state, seeking: true });

    case "seeked": {
      const own =
        state.ownSeekTo !== null && Math.abs(event.time - state.ownSeekTo) <= segmentSettings.ownSeekToleranceSeconds;
      if (own) return unchanged({ ...state, seeking: false, ownSeekTo: null });
      // The user scrubbed. A scrub also ends a hold, because they are no longer waiting at that end.
      return follow(state, segments, event.time);
    }

    case "play":
      // Play during a hold came from YouTube's own controls (our own play comes after the hold has
      // ended): take it as "go on".
      return state.phase === "holding" ? advance(state, segments, event.time, true) : unchanged(state);

    case "switched":
      // The old element's "seeked" will never come.
      return unchanged({ ...state, seeking: false, ownSeekTo: null });

    case "second": {
      if (state.phase !== "holding") return unchanged(state);
      const counted = { ...state, holdSeconds: state.holdSeconds + 1 };
      // An open hold ("wait for me") just counts up.
      if (state.extraSeconds <= 0) return unchanged(counted);
      const left = state.extraSeconds - 1;
      if (left <= 0) return advance({ ...counted, extraSeconds: 0 }, segments, event.time ?? Number.NaN, true);
      const counting = { ...counted, extraSeconds: left };
      // After a hold the video starts again, which is as good as a jump for someone not looking.
      return left <= cueSettings.leadSeconds && !state.cued ? cue(counting, segments, true) : unchanged(counting);
    }

    case "longer": {
      // With "wait for me" on, every segment already ends in a hold that lasts as long as needed, so
      // there is nothing to add. After the last segment the video just stays paused, so the same.
      if (waitForMe || state.finished || state.index < 0 || state.index + 1 >= segments.length) return unchanged(state);
      const extraSeconds = Math.min(state.extraSeconds + longerSettings.stepSeconds, longerSettings.maxSeconds);
      if (extraSeconds === state.extraSeconds) return unchanged(state);
      // A new end time: the cue is given again for it.
      return unchanged({ ...state, extraSeconds, cued: false });
    }

    case "waitForMe": {
      if (state.phase === "holding") {
        // Switched on during a countdown: the hold now waits as long as needed.
        if (event.on) return unchanged({ ...state, extraSeconds: 0 });
        // Switched off during a countdown: it keeps counting and goes on by itself.
        if (state.extraSeconds > 0) return unchanged(state);
        // Switched off during an open hold: nobody is waiting any more, go on as if Space was pressed.
        return advance(state, segments, event.time, true);
      }
      // Switched on while playing: the coming hold is open-ended, so extra time asked for is dropped.
      return event.on ? unchanged({ ...state, extraSeconds: 0 }) : unchanged(state);
    }

    case "next": {
      if (state.phase === "holding") return advance(state, segments, event.time, true);
      if (state.finished) return unchanged(state);
      // Paused by hand mid-segment: "next" just carries on, as in today's player.
      if (event.paused) return { state, actions: [{ type: "play" }] };
      return advance(state, segments, event.time, true);
    }

    case "again": {
      if (state.index < 0) return { state, actions: event.paused ? [{ type: "play" }] : [] };
      return goTo(state.index, segments, event.time, true, true);
    }

    case "jumpTo": {
      if (!Number.isInteger(event.index) || event.index < 0 || event.index >= segments.length) return unchanged(state);
      return goTo(event.index, segments, event.time, true, true);
    }
  }
}

/**
 * The play order changed (an edit) while the video is at `time`: carry on from the same spot in the
 * new list without a jump. It keeps the current segment if it is still there (same stretch and name,
 * nearest to where it was in the order), with its hold, countdown and speed; otherwise it takes the
 * new segment that contains `time`. Only when the spot was removed does it move on, to the next kept
 * segment (a seek), or finish when nothing is left after it.
 */
export function resegment(state: SegmentState, oldSegments: PlaySegment[], config: SegmentConfig, time: number): SegmentResult {
  const { segments } = config;
  if (segments.length === 0) return unchanged({ ...playingAt(-1), finished: true });
  if (state.index < 0) return goTo(0, segments, time, false);
  if (state.finished) return unchanged({ ...state, index: Math.min(state.index, segments.length - 1) });

  const current = oldSegments[state.index];
  const same = (s: PlaySegment): boolean =>
    current !== undefined && s.start === current.start && s.end === current.end && s.name === current.name;
  // The same segment, nearest to its old place in the order (a list with copies keeps the right pass).
  const order = fromCurrent(segments.length, Math.min(state.index, segments.length - 1));
  const kept = order.find((i) => same(segments[i])) ?? -1;

  if (kept >= 0) {
    const segment = segments[kept];
    const actions: SegmentAction[] = [];
    // Passing through the gap before it: keep going, the gap's speed stays. Otherwise its (new) speed.
    if (!state.skipping && current.speed !== segment.speed) actions.push({ type: "rate", speed: segment.speed });
    return { state: { ...state, index: kept }, actions };
  }

  if (!state.skipping) {
    const inside = segmentContaining(segments, time, state.index);
    if (inside >= 0) return { state: playingAt(inside), actions: [{ type: "rate", speed: segments[inside].speed }] };
  }
  const after = segmentAfter(segments, time, state.index);
  if (after >= 0) return goTo(after, segments, time, false, true);
  return finish(state);
}

/** The part of the state other features see. */
export function publicSegmentState(
  state: SegmentState,
  transition: SegmentPlayerState["transition"] = null,
  ad = false,
): SegmentPlayerState {
  return {
    index: state.index,
    phase: state.phase,
    holdSeconds: state.holdSeconds,
    finished: state.finished,
    extraSeconds: state.extraSeconds,
    skipping: state.skipping,
    transition,
    ad,
  };
}
