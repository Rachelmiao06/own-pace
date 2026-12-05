// What the play page does at each check of the video's time: stay, go on to the next part (seeking only when it
// does not follow on), or finish. Pure, so the stepping is tested without a player.

import { playSettings } from "./content";
import type { PlaySegment } from "./link";

export type Step =
  /** Keep playing the current part. */
  | { kind: "stay" }
  /** Play part `index` from here on: seek to `to` first when `seek`, and set its speed. */
  | { kind: "go"; index: number; seek: boolean; to: number; speed: number }
  /** The last part is over. */
  | { kind: "end" };

const contains = (seg: PlaySegment, t: number): boolean =>
  t >= seg.start - playSettings.scrubSeconds && t < seg.end - playSettings.endSlackSeconds;

/** The part to start at: the first one, from its start. */
export function firstStep(segments: PlaySegment[]): Step {
  const first = segments[0];
  return first ? { kind: "go", index: 0, seek: true, to: first.start, speed: first.speed } : { kind: "end" };
}

/**
 * The step for video time `t` (seconds) while part `index` plays. At the part's end: the next part (no seek when it
 * starts where this one ends, so the video plays on smoothly), or "end" after the last. A time well outside the part
 * means the user moved the video with YouTube's bar: the page follows them to the part that holds that time (the
 * next such part in the order first), or, in a removed stretch, on to the next part that starts after it.
 */
export function stepAt(segments: PlaySegment[], index: number, t: number): Step {
  const seg = segments[index];
  if (!seg) return { kind: "end" };
  const go = (i: number, seek: boolean): Step => ({
    kind: "go",
    index: i,
    seek,
    to: segments[i].start,
    speed: segments[i].speed,
  });

  if (t >= seg.end - playSettings.endSlackSeconds && t < seg.end + playSettings.scrubSeconds) {
    const next = segments[index + 1];
    if (!next) return { kind: "end" };
    return go(index + 1, Math.abs(next.start - seg.end) > playSettings.joinSeconds);
  }
  if (contains(seg, t)) return { kind: "stay" };

  // Moved with YouTube's bar.
  const order = [...segments.keys()];
  const ahead = [...order.slice(index + 1), ...order.slice(0, index)];
  const holding = ahead.find((i) => t >= segments[i].start && t < segments[i].end - playSettings.endSlackSeconds);
  if (holding !== undefined) return { kind: "go", index: holding, seek: false, to: t, speed: segments[holding].speed };
  const after = ahead.filter((i) => segments[i].start > t).sort((a, b) => segments[a].start - segments[b].start)[0];
  return after === undefined ? { kind: "end" } : go(after, true);
}

/** Real seconds left in a part at video time `t`, at the part's speed. Never below 0. */
export const secondsLeft = (seg: PlaySegment, t: number): number =>
  Math.max(0, (seg.end - Math.max(t, seg.start)) / seg.speed);

/** "4:05" for 245 seconds, rounded up so it reads 0:01 until the part really ends. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds - 0.05));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** "About 14 min" style length: whole minutes, at least 1. */
export const minutes = (seconds: number): number => Math.max(1, Math.round(seconds / 60));

const partSeconds = (seg: PlaySegment): number => (seg.end - seg.start) / seg.speed;

/** Where each part starts in the whole plan, from 0 to 1 in real time (for the timeline's ticks). */
export function partStarts(segments: PlaySegment[]): number[] {
  const total = segments.reduce((sum, seg) => sum + partSeconds(seg), 0);
  let before = 0;
  return segments.map((seg) => {
    const at = total > 0 ? before / total : 0;
    before += partSeconds(seg);
    return at;
  });
}

/** How much of the whole plan has played at video time `t` in part `index`, from 0 to 1 in real time. */
export function progressAt(segments: PlaySegment[], index: number, t: number): number {
  const total = segments.reduce((sum, seg) => sum + partSeconds(seg), 0);
  const seg = segments[index];
  if (!seg || total <= 0) return index >= segments.length && total > 0 ? 1 : 0;
  const before = segments.slice(0, index).reduce((sum, s) => sum + partSeconds(s), 0);
  return Math.min(1, Math.max(0, (before + partSeconds(seg) - secondsLeft(seg, t)) / total));
}
