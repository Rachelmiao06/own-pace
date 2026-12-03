// The timeline under the move name (docs/design/reading-cutting-ready.png): one track the width of the card, a tick
// where each part of my version starts, the played part in the timeline colours and a playhead. The same track is
// the loading state: Reading (nothing cut yet, a band slides along it), Cutting (a first cut is on the card while a
// better one is made; its ticks appear) and Ready (the track is navigation: a part can be clicked). Pure, no DOM.

/** Where the card is in getting the moves. */
export type CutStage = "reading" | "cutting" | "ready";

/**
 * Reading while the video is read and nothing is cut; Ready as soon as any cut is on the card. While the Gemini cut is
 * still being made the quick cut is already usable (Ready, buttons on, playing) and the better cut arrives as the
 * quiet "Better moves are ready" swap (Rachel, 2026-12-03, friction report F03). "cutting" is no longer returned; the
 * type keeps it so the timeline's ticks-appearing style stays available.
 */
export function cutStage(status: string): CutStage {
  return status === "loading" ? "reading" : "ready";
}

/** What the controller passes for the timeline: each part's playing length in my order, and where the video is. */
export interface TimelineInput {
  /** Seconds each part plays in my version, in play order, speed applied. */
  lengths: number[];
  /** The part playing now, -1 before the first. */
  index: number;
  /** Seconds of the current part already played, speed applied. */
  into: number;
}

/** One part on the track, as shares of the track's width (0 to 1). */
export interface TimelinePart {
  left: number;
  width: number;
}

export interface TimelineGeometry {
  parts: TimelinePart[];
  /** A tick where each part after the first starts. */
  ticks: number[];
  /** How far the playhead is (0 to 1): everything before it is drawn as played. */
  played: number;
  /** Seconds left in the current part, 0 when none plays. */
  moveLeft: number;
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const usable = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

/** The parts, ticks and playhead for a timeline. Parts with no length take no room. Pure. */
export function timelineGeometry(input: TimelineInput): TimelineGeometry {
  const lengths = input.lengths.map(usable);
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total === 0) return { parts: lengths.map(() => ({ left: 0, width: 0 })), ticks: [], played: 0, moveLeft: 0 };
  const parts: TimelinePart[] = [];
  let at = 0;
  for (const length of lengths) {
    parts.push({ left: at / total, width: length / total });
    at += length;
  }
  const ticks = parts.slice(1).map((p) => p.left);
  const index = Number.isInteger(input.index) && input.index >= 0 && input.index < lengths.length ? input.index : -1;
  if (index < 0) return { parts, ticks, played: 0, moveLeft: 0 };
  const into = clamp(usable(input.into), 0, lengths[index]);
  return { parts, ticks, played: clamp(parts[index].left + into / total, 0, 1), moveLeft: lengths[index] - into };
}

/** The part under a point on the track (a share of its width), for a click; -1 when there is none. Pure. */
export function partAt(parts: TimelinePart[], fraction: number): number {
  if (!Number.isFinite(fraction)) return -1;
  const x = clamp(fraction, 0, 1);
  for (let i = parts.length - 1; i >= 0; i -= 1) if (parts[i].width > 0 && x >= parts[i].left) return i;
  return -1;
}

/** "0:24": the countdown's digits, whole seconds rounded up so it never shows 0:00 while a part still plays. Pure. */
export function countdown(seconds: number): string {
  const whole = Math.max(0, Math.ceil(usable(seconds)));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
