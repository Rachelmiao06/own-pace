// Types for "my version" of a video. Used only inside src/features/edit/ for now.

import type { Move } from "../../shared/types";

/** One move in my version, in my play order. */
export interface VersionStep {
  /** The move as the cutter gave it (name, start, end). */
  move: Move;
  /** Removed moves stay in the list so they can be brought back, but are never played. */
  removed: boolean;
  /** How many times in a row the move plays: one of `editSettings.repeatOptions`. */
  repeat: number;
  /** Playback speed: one of `editSettings.speedSteps`. */
  speed: number;
}

/** My saved version of one video. */
export interface VideoVersion {
  /** `editSettings.formatVersion` at the time it was made. */
  format: number;
  videoId: string;
  /** Every move of the cut, in my play order, removed ones included. */
  steps: VersionStep[];
}

/** One stretch of video to play, in order. */
export interface Segment {
  /** Index of the move in the move list the play order was built from. */
  moveIndex: number;
  name: string;
  /** Seconds from the start of the video. */
  start: number;
  end: number;
  speed: number;
  /** 1 for the first time through, 2 for the first repeat, and so on. */
  pass: number;
  /** The move's repeat count, so the caller can show "2 of 3". */
  passes: number;
}

/** My version checked against the cutter's current move list. */
export interface Reconciled {
  version: VideoVersion;
  /** Saved moves that are not in the current cut any more; their changes are lost. */
  dropped: VersionStep[];
  /** Moves in the current cut that my version did not have; added with no changes. */
  added: Move[];
}

/** What loading a video's saved version gives back. */
export interface LoadResult extends Reconciled {
  /** True when a saved version was found and read. False means `version` is the plain cut. */
  fromSaved: boolean;
  /** Set when something was saved but could not be read; it was ignored. */
  problem?: string;
}
