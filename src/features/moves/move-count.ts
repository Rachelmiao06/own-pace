// How many moves a video of a given length should have, and a guard for when the AI gives too many.
// Telling the model an explicit target count, derived from the video length, is the over-splitting guard
// described in "Auto-generate video chapters with Whisper + an LLM without hallucinated timestamps"
// (dev.to/masonwritescode, https://dev.to/masonwritescode/auto-generate-video-chapters-with-whisper-an-llm-without-hallucinated-timestamps-1oej).
// Idea only, no code taken; the article states no licence.
import { moveCountSettings } from "./content";
import { joinedKind } from "./talk";
import { talkOnly, type MoveStart } from "./timing";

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
 * Merges moves down to `max`, but only when the reply is clearly over-split: more than
 * `overSplitFactor` times `max` moves. Below that the list is left alone, so real short moves are kept. Pure.
 * `starts` must be sorted by time.
 * Each round takes the shortest move and joins it with its shorter neighbour. The joined move starts
 * at the earlier start and keeps the name of the longer of the two, so a long "Final rest" is not renamed
 * after a short move just before it. Two moves that differ only by side ("..., right side" and
 * "..., left side") are never joined, because the pause between the sides is the point; if no other
 * join is possible the list stays above `max`. A talk part and a move are never joined either, so a
 * sponsor read stays its own part and a real move is never hidden inside talk.
 */
export function capMoveCount(starts: MoveStart[], duration: number, max: number): MoveStart[] {
  const moves = starts.map((m) => ({ ...m }));
  const limit = Math.max(1, Math.floor(max));
  if (moves.length <= limit * moveCountSettings.overSplitFactor) return moves;
  const length = (i: number): number => (i + 1 < moves.length ? moves[i + 1].start : duration) - moves[i].start;

  while (moves.length > limit) {
    const pair = nextJoin(moves, length);
    if (!pair) break;
    const [shortest, other] = pair;
    const first = Math.min(shortest, other);
    const name = length(other) > length(shortest) ? moves[other].name : moves[shortest].name;
    const kind = joinedKind(moves[first].kind, moves[first + 1].kind);
    moves.splice(first, 2, { name, start: moves[first].start, ...talkOnly(kind) });
  }
  return moves;
}

/** The shortest move that can be joined, and the neighbour to join it with; null when none can. */
function nextJoin(moves: MoveStart[], length: (i: number) => number): [number, number] | null {
  const bySize = moves.map((_, i) => i).sort((a, b) => length(a) - length(b) || a - b);
  for (const i of bySize) {
    // Shorter neighbour first; on a tie the one before. The first move has only a next, the last only a previous.
    const neighbours = [i - 1, i + 1].filter((j) => j >= 0 && j < moves.length);
    neighbours.sort((a, b) => length(a) - length(b) || a - b);
    const other = neighbours.find(
      (j) => !isSidePair(moves[i].name, moves[j].name) && (moves[i].kind === "talk") === (moves[j].kind === "talk"),
    );
    if (other !== undefined) return [i, other];
  }
  return null;
}

const sideWord = /\b(right|left)\b/g;

/** True when two names are the same move on different sides, for example "Low lunge, right side" and "Low lunge, left side". Pure. */
export function isSidePair(a: string, b: string): boolean {
  const sides = (name: string): string[] => name.toLowerCase().match(sideWord) ?? [];
  const rest = (name: string): string =>
    name.toLowerCase().replace(sideWord, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const sa = sides(a);
  const sb = sides(b);
  if (sa.length === 0 || sb.length === 0) return false;
  return sa.join(" ") !== sb.join(" ") && rest(a) === rest(b);
}
