// How many moves a video of a given length should have, and a guard for when the AI gives too many.
// Telling the model an explicit target count, derived from the video length, is the over-splitting guard
// described in "Auto-generate video chapters with Whisper + an LLM without hallucinated timestamps"
// (dev.to/masonwritescode, https://dev.to/masonwritescode/auto-generate-video-chapters-with-whisper-an-llm-without-hallucinated-timestamps-1oej).
// Idea only, no code taken; the article states no licence.
import { moveCountSettings } from "./content";
import type { MoveStart } from "./timing";

export interface MoveRange {
  min: number;
  max: number;
}

/**
 * The number of moves to aim for. Pure.
 * Fewest moves = length / long average move; most moves = length / short average move.
 * Never below `fewestMoves` (an intro and a final rest at least), and max is never below min.
 */
export function targetMoveRange(durationSeconds: number): MoveRange {
  const { fewestMoves, longAverageMoveSeconds, shortAverageMoveSeconds } = moveCountSettings;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return { min: fewestMoves, max: fewestMoves };
  const min = Math.max(fewestMoves, Math.floor(durationSeconds / longAverageMoveSeconds));
  const max = Math.max(min, Math.ceil(durationSeconds / shortAverageMoveSeconds));
  return { min, max };
}

/**
 * Merges moves until there are at most `max`. Pure. `starts` must be sorted by time.
 * Each round takes the shortest move and joins it with its shorter neighbour. The joined move starts
 * at the earlier start and keeps the name of the longer of the two, so a long "Final rest" is not renamed
 * after a short move just before it. Fewer than `max` moves are left alone.
 */
export function capMoveCount(starts: MoveStart[], duration: number, max: number): MoveStart[] {
  const moves = starts.map((m) => ({ ...m }));
  const limit = Math.max(1, Math.floor(max));
  const length = (i: number): number => (i + 1 < moves.length ? moves[i + 1].start : duration) - moves[i].start;

  while (moves.length > limit) {
    let shortest = 0;
    for (let i = 1; i < moves.length; i += 1) {
      if (length(i) < length(shortest)) shortest = i;
    }
    // Join with the shorter neighbour; the first move can only join the next, the last only the previous.
    let other: number;
    if (shortest === 0) other = 1;
    else if (shortest === moves.length - 1) other = shortest - 1;
    else other = length(shortest - 1) <= length(shortest + 1) ? shortest - 1 : shortest + 1;

    const first = Math.min(shortest, other);
    const name = length(other) > length(shortest) ? moves[other].name : moves[shortest].name;
    moves.splice(first, 2, { name, start: moves[first].start });
  }
  return moves;
}
