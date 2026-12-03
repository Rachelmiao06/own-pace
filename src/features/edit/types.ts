// Types for "my version" of a video. Used only inside src/features/edit/ for now.

import type { Move } from "../../shared/types";

/** One move in my version, in my play order. */
export interface VersionStep {
  /**
   * Stable id of this step within its version ("s0", "s1", ...), so a list can key and drag rows even when two
   * steps are the same move. A copy gets a new id; ids are never reused while the step is in the list.
   */
  id: string;
  /** The move as the cutter gave it (name, start, end). */
  move: Move;
  /** Removed moves stay in the list so they can be brought back, but are never played. */
  removed: boolean;
  /** Playback speed: one of `editSettings.speedSteps`. */
  speed: number;
  /**
   * Null for a move from the cut. For a copy made with `duplicateStep`, the id of the original step it was copied
   * from (a copy of a copy points at the same original). Used only so reset can take copies out and reconcile can
   * keep or drop a copy together with its move; otherwise a copy is a step like any other.
   */
  copyOf: string | null;
  /**
   * How many rounds this row plays back to back at its speed (the card's "− 2 rounds +"). Missing means 1, so every
   * version saved before rounds existed plays exactly as it did. A copy row has its own rounds.
   */
  rounds?: number;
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
  /** Id of the step this segment comes from, so the caller can highlight that row. */
  stepId: string;
  /**
   * Counting only steps of the same move that play, in play order: 1 for the first time this move plays, 2 for the
   * second, and so on. With `copies`, lets a list show "2 of 3".
   */
  copyNumber: number;
  /** How many times this move plays in the whole play order (1 when it has no copies, or they are all removed). */
  copies: number;
  /** Which round of its row this is (1-based) and how many rounds the row plays. 1 and 1 for a single round. */
  round: number;
  rounds: number;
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
