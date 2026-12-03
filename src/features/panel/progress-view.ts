// Pure words for the progress line while a move plays: "Move 4 of 12", "about 18 min left" and how full the slim
// bar is. No DOM here, so all of it is unit tested in node.
import { progressContent } from "./content";

/** One part of the play order, as far as time goes: where it plays in the video and how fast. */
export interface TimedPart {
  start: number;
  end: number;
  /** 1 is normal speed; 0.75 makes the part take longer. Anything not above 0 counts as 1. */
  speed: number;
}

/** How long a part takes to play at its own speed (seconds). */
function playSeconds(part: TimedPart, from = part.start): number {
  const speed = part.speed > 0 ? part.speed : 1;
  const begin = Math.min(Math.max(from, part.start), part.end);
  return Math.max(0, part.end - begin) / speed;
}

/** How long the whole play order takes, speed applied (seconds). */
export function totalSeconds(parts: TimedPart[]): number {
  return parts.reduce((sum, part) => sum + playSeconds(part), 0);
}

/**
 * What is still to play (seconds), speed applied: the rest of the part at `index` from the video's `time`, every part
 * after it, and any extra hold already asked for. Before the first part (index -1) it is the whole order; past the
 * end, nothing.
 */
export function secondsLeft(parts: TimedPart[], index: number, time: number, extraHold = 0): number {
  if (index >= parts.length) return 0;
  if (index < 0) return totalSeconds(parts) + Math.max(0, extraHold);
  const later = parts.slice(index + 1).reduce((sum, part) => sum + playSeconds(part), 0);
  return playSeconds(parts[index], time) + later + Math.max(0, extraHold);
}

/** The progress line under the move name while it plays. */
export interface ProgressWords {
  /** "Move 4 of 12". */
  position: string;
  /** "about 18 min left", "under a minute left"; empty when not known. */
  left: string;
  /** How far through the practice, 0 to 1, by time played. */
  fraction: number;
}

/** "about 18 min left" from seconds; under a minute says so; nothing for no time at all. */
export function timeLeftText(seconds: number): string {
  if (!(seconds > 0)) return "";
  if (seconds < 60) return progressContent.underAMinute;
  return progressContent.minutesLeft(Math.round(seconds / 60));
}

/**
 * The progress line for the move at `index` (of `count`), given the time left and the whole order's time (seconds).
 * Empty words when no move is playing.
 */
export function describeProgress(index: number, count: number, left?: number, total?: number): ProgressWords {
  if (index < 0 || index >= count) return { position: "", left: "", fraction: 0 };
  const known = typeof left === "number" && typeof total === "number" && total > 0;
  const fraction = known ? Math.min(1, Math.max(0, 1 - left / total)) : index / count;
  return {
    position: progressContent.position(index + 1, count),
    left: known ? timeLeftText(left) : "",
    fraction,
  };
}
