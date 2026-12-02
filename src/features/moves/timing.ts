// Turns a list of "name + start time" into finished moves. Shared by all three strategies.
import type { Move } from "../../shared/types";

/** A move before its end time is known. */
export interface MoveStart {
  name: string;
  start: number;
}

/**
 * Removes moves shorter than `minSeconds` by merging each into a neighbour:
 * a short move joins the move before it; a short FIRST move joins the one after it
 * (which then starts earlier and keeps its own name). `starts` must be sorted by time.
 */
export function mergeShortMoves(starts: MoveStart[], duration: number, minSeconds: number): MoveStart[] {
  const moves = starts.map((m) => ({ ...m }));
  let i = 0;
  while (moves.length > 1 && i < moves.length) {
    const end = i + 1 < moves.length ? moves[i + 1].start : duration;
    if (end - moves[i].start >= minSeconds) {
      i += 1;
    } else if (i === 0) {
      moves[1].start = moves[0].start;
      moves.shift();
    } else {
      // Dropping it makes the previous move run on to the next start. Stay on the same
      // position: the move that slid into it still needs checking.
      moves.splice(i, 1);
    }
  }
  return moves;
}

/**
 * Each move ends where the next one starts; the last ends at the end of the video.
 * The first move is pulled back to 0 so every second of the video belongs to a move.
 */
export function withEndTimes(starts: MoveStart[], duration: number): Move[] {
  return starts.map((move, i) => {
    const start = i === 0 ? 0 : move.start;
    const end = i + 1 < starts.length ? starts[i + 1].start : Math.max(duration, start);
    return { name: move.name, start, end };
  });
}

/** Keeps only moves that start inside the video and later than the one before, sorted by time. */
export function inOrder(starts: MoveStart[], duration: number): MoveStart[] {
  const sorted = [...starts].sort((a, b) => a.start - b.start);
  const kept: MoveStart[] = [];
  for (const move of sorted) {
    if (!Number.isFinite(move.start) || move.start < 0 || move.start >= duration) continue;
    if (kept.length > 0 && move.start <= kept[kept.length - 1].start) continue;
    kept.push(move);
  }
  return kept;
}
