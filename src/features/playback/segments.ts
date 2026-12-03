// The decisions for playing "my version": an ordered list of segments, with no DOM. Given what just
// happened, the segments and the previous state, what is the new state and what should be done to
// the video. segment-player.ts is the thin wiring. (tracker.ts is the same idea for today's
// time-ordered move list; the two are kept apart on purpose, see README.)
import type { PlayerState } from "../../shared/types";
import { playbackSettings, segmentSettings } from "./content";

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
}

/** SegmentPlayerState plus what the decisions have to remember between events. */
export interface SegmentState extends SegmentPlayerState {
  /** True from a "seeking" event until its "seeked"; ticks in between belong to the new place. */
  seeking: boolean;
  /** Where our own last seek was aimed, until its "seeked" arrives. null when none is pending. */
  ownSeekTo: number | null;
}

/** Something that happened: a report from the video element, or a command from the user. */
export type SegmentEvent =
  | { type: "tick"; time: number }
  | { type: "seeking" }
  | { type: "seeked"; time: number }
  | { type: "play"; time: number }
  | { type: "second" }
  | { type: "switched" }
  | { type: "next"; time: number; paused: boolean }
  | { type: "again"; time: number; paused: boolean }
  | { type: "jumpTo"; index: number; time: number };

/** What the wiring should do to the video, in order. */
export type SegmentAction =
  | { type: "pause" }
  | { type: "play" }
  | { type: "seek"; time: number }
  | { type: "rate"; speed: number };

export interface SegmentResult {
  state: SegmentState;
  actions: SegmentAction[];
}

/** The settings a decision needs. */
export interface SegmentConfig {
  segments: PlaySegment[];
  waitForMe: boolean;
}

const unchanged = (state: SegmentState): SegmentResult => ({ state, actions: [] });

function playingAt(index: number, ownSeekTo: number | null = null): SegmentState {
  return { index, phase: "playing", holdSeconds: 0, finished: false, seeking: false, ownSeekTo };
}

/**
 * Where segment `index` is over: the hold point when waiting (a little early, so the next
 * instruction is not heard), or the jump point when flowing.
 */
export function endPointOf(segment: PlaySegment, waitForMe: boolean): number {
  const lead = waitForMe ? playbackSettings.pauseLeadSeconds : segmentSettings.flowLeadSeconds;
  // A segment shorter than the lead would end the instant it starts; end halfway instead.
  return Math.max(segment.end - lead, (segment.start + segment.end) / 2);
}

/** Milliseconds of real time until the current segment ends, for a precise timer. null when nothing is coming. */
export function msUntilEnd(state: SegmentState, config: SegmentConfig, time: number, rate: number): number | null {
  const segment = config.segments[state.index];
  if (!segment || state.phase !== "playing" || state.finished || state.seeking || !(rate > 0)) return null;
  return Math.max(0, ((endPointOf(segment, config.waitForMe) - time) / rate) * 1000);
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
    state: { ...state, phase: "playing", holdSeconds: 0, finished: true, seeking: false, ownSeekTo: null },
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

/** The state to begin in, and what to do: start the first segment (or `startIndex`) from its start. */
export function initialSegmentState(config: SegmentConfig, time: number, startIndex = 0): SegmentResult {
  if (config.segments.length === 0) return unchanged({ ...playingAt(-1), finished: true });
  const index = Number.isInteger(startIndex) && startIndex >= 0 && startIndex < config.segments.length ? startIndex : 0;
  return goTo(index, config.segments, time, false);
}

/** The user scrubbed to `time`: follow them to the segment there, or the next one, instead of fighting back. */
function follow(state: SegmentState, segments: PlaySegment[], time: number): SegmentResult {
  const inside = segmentContaining(segments, time, state.index);
  if (inside >= 0) return { state: playingAt(inside), actions: [{ type: "rate", speed: segments[inside].speed }] };
  const after = segmentAfter(segments, time, state.index);
  // Scrubbing into a removed move skips ahead to the next kept one; it does not start playing if paused.
  if (after >= 0) return goTo(after, segments, time, false, true);
  // Past every segment: my version is over. Leave the video alone (no pause) so the scrub is respected.
  return unchanged({ ...state, phase: "playing", holdSeconds: 0, finished: true, seeking: false, ownSeekTo: null });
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
      if (event.time < endPointOf(segment, waitForMe)) return unchanged(state);
      if (state.index + 1 >= segments.length) return finish(state);
      if (waitForMe) return { state: { ...state, phase: "holding", holdSeconds: 0 }, actions: [{ type: "pause" }] };
      // Flowing: the video is already playing, so the jump needs no play().
      return advance(state, segments, event.time, false);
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

    case "second":
      return state.phase === "holding" ? unchanged({ ...state, holdSeconds: state.holdSeconds + 1 }) : unchanged(state);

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

/** The part of the state other features see. */
export function publicSegmentState(state: SegmentState): SegmentPlayerState {
  return { index: state.index, phase: state.phase, holdSeconds: state.holdSeconds, finished: state.finished };
}
