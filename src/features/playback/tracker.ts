// The move-tracking decisions, with no DOM: given what just happened, the moves and the previous
// state, what is the new state and what should be done to the video. player.ts is the thin wiring.
import type { Move, PlayerState } from "../../shared/types";
import { playbackSettings } from "./content";

/** PlayerState plus what the tracker has to remember between events. */
export interface TrackerState extends PlayerState {
  /**
   * Index of a move whose end we must NOT pause at, or -1. Set when the user leaves a hold: the video
   * is still just before that boundary, and without this it would be paused again at once.
   * Cleared as soon as playback reaches another move or the user seeks.
   */
  skipPauseFor: number;
  /**
   * True from a "seeking" event until its "seeked". The browser fires timeupdate with the new time
   * BEFORE seeked, and that tick must not be judged against the move the user just left.
   */
  seeking?: boolean;
}

/** Something that happened: a report from the video element, or a command from the user. */
export type TrackerEvent =
  /** Playback moved forward (timeupdate, or our own timer near a boundary). */
  | { type: "tick"; time: number }
  /** A seek started, whoever started it. */
  | { type: "seeking" }
  /** A seek finished, whoever started it. */
  | { type: "seeked"; time: number }
  /** The video started playing, whoever started it. */
  | { type: "play" }
  /** One second passed. */
  | { type: "second" }
  /** YouTube replaced the <video> element; the old one's events (such as its "seeked") will never come. */
  | { type: "switched" }
  | { type: "next"; paused: boolean }
  | { type: "again"; paused: boolean }
  | { type: "jumpTo"; index: number };

/** What the wiring should do to the video, in order. */
export type VideoAction = { type: "pause" } | { type: "play" } | { type: "seek"; time: number };

export interface TrackerResult {
  state: TrackerState;
  actions: VideoAction[];
}

export function initialState(moves: Move[], time: number): TrackerState {
  return { index: indexAt(moves, time), phase: "playing", holdSeconds: 0, skipPauseFor: -1 };
}

/** The move playing at `time`: the last one that has started. -1 before the first. Moves must be in time order. */
export function indexAt(moves: Move[], time: number): number {
  let found = -1;
  for (let i = 0; i < moves.length; i++) {
    if (time >= moves[i].start - playbackSettings.startToleranceSeconds) found = i;
    else break;
  }
  return found;
}

/** Where move `index` hands over to the next one, or null for the last move (the video just plays out). */
function boundaryOf(moves: Move[], index: number): number | null {
  if (index < 0 || index >= moves.length - 1) return null;
  return Math.min(moves[index].end, moves[index + 1].start);
}

/** The time to pause at for move `index`: a little before its boundary. null when it has no pause. */
export function pauseTimeOf(moves: Move[], index: number): number | null {
  const boundary = boundaryOf(moves, index);
  if (boundary === null) return null;
  const start = moves[index].start;
  // A move shorter than the lead would otherwise pause the instant it starts; pause halfway instead.
  return Math.max(boundary - playbackSettings.pauseLeadSeconds, (start + boundary) / 2);
}

/**
 * Milliseconds of real time until the current move's pause point, so the wiring can set a timer and
 * not wait for the next timeupdate (which can be 250 ms late). null when no pause is coming.
 */
export function msUntilPause(state: TrackerState, moves: Move[], time: number, playbackRate: number): number | null {
  if (state.phase !== "playing" || state.skipPauseFor === state.index) return null;
  const pauseTime = pauseTimeOf(moves, state.index);
  if (pauseTime === null || !(playbackRate > 0)) return null;
  return Math.max(0, ((pauseTime - time) / playbackRate) * 1000);
}

function playing(index: number, skipPauseFor = -1): TrackerState {
  return { index, phase: "playing", holdSeconds: 0, skipPauseFor };
}

const unchanged = (state: TrackerState): TrackerResult => ({ state, actions: [] });

export function step(state: TrackerState, moves: Move[], event: TrackerEvent): TrackerResult {
  switch (event.type) {
    case "tick": {
      // The video is paused during a hold; a stray tick must not end it.
      if (state.phase === "holding") return unchanged(state);
      // Mid-seek the time already belongs to the new place; "seeked" will sort out the move.
      if (state.seeking) return unchanged(state);

      const pauseTime = pauseTimeOf(moves, state.index);
      const boundary = boundaryOf(moves, state.index);
      if (
        pauseTime !== null &&
        boundary !== null &&
        state.skipPauseFor !== state.index &&
        event.time >= pauseTime &&
        // A little past the boundary still counts (late timer); far past it does not.
        event.time < boundary + playbackSettings.lateGraceSeconds
      ) {
        return { state: { ...state, phase: "holding", holdSeconds: 0 }, actions: [{ type: "pause" }] };
      }

      const index = indexAt(moves, event.time);
      // Reaching another move also drops the "do not pause" mark: it only ever covers one boundary.
      return index === state.index ? unchanged(state) : unchanged(playing(index));
    }

    case "seeking":
      return unchanged({ ...state, seeking: true });

    case "seeked":
      // The user scrubbed (or our own seek landed): trust the new position. A seek ends a hold,
      // because the user is no longer waiting at the end of that move.
      return unchanged(playing(indexAt(moves, event.time)));

    case "play":
      // Play during a hold came from YouTube's own controls (our own play happens after the hold
      // has already ended). Follow it, and do not pause again at the boundary we are sitting on.
      return state.phase === "holding" ? unchanged(playing(state.index, state.index)) : unchanged(state);

    case "switched":
      // A seek started on the old element never finishes on the new one; without this, no pause would fire.
      return state.seeking ? unchanged({ ...state, seeking: false }) : unchanged(state);

    case "second":
      return state.phase === "holding" ? unchanged({ ...state, holdSeconds: state.holdSeconds + 1 }) : unchanged(state);

    case "next": {
      if (state.phase === "holding") {
        // Play on from where we stopped, straight into the next move.
        return { state: playing(state.index, state.index), actions: [{ type: "play" }] };
      }
      // Paused by hand in the middle of a move: "next" just carries on. Space is the only key the
      // user has, so it must be able to resume, not only skip.
      if (event.paused) return { state, actions: [{ type: "play" }] };

      const target = state.index + 1;
      // Nothing after the last move (or no moves at all): let the video play out.
      if (target >= moves.length) return unchanged(state);
      return { state: playing(target), actions: [{ type: "seek", time: moves[target].start }, { type: "play" }] };
    }

    case "again": {
      // Before the first move there is nothing to replay; only make sure the video is running.
      if (state.index < 0 || state.index >= moves.length) {
        return { state, actions: event.paused ? [{ type: "play" }] : [] };
      }
      return {
        state: playing(state.index),
        actions: [{ type: "seek", time: moves[state.index].start }, { type: "play" }],
      };
    }

    case "jumpTo": {
      if (!Number.isInteger(event.index) || event.index < 0 || event.index >= moves.length) return unchanged(state);
      return {
        state: playing(event.index),
        actions: [{ type: "seek", time: moves[event.index].start }, { type: "play" }],
      };
    }
  }
}

/** The part of the state other features see. */
export function publicState(state: TrackerState): PlayerState {
  return { index: state.index, phase: state.phase, holdSeconds: state.holdSeconds };
}
