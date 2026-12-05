// Small pure helpers shared by the card (panel-v2.ts, view-v2.ts). No DOM here, so all of it is unit tested.
import type { Move } from "../../shared/types";

/** Seconds as m:ss (or h:mm:ss past an hour). Bad input shows as 0:00 instead of "NaN". */
export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/**
 * A short fingerprint of the move list. render() is called about once a second,
 * so the list is rebuilt only when this changes.
 */
export function movesSignature(moves: Move[]): string {
  return moves.map((m) => `${m.start}|${m.name}`).join("\n");
}

/**
 * Where a dragged edge ends up: where it started plus the drag, kept between 0 and `max`
 * so the panel cannot be dropped outside the window. Pure.
 */
export function dragTo(start: number, delta: number, max: number): number {
  return Math.min(Math.max(start + delta, 0), Math.max(max, 0));
}

/**
 * The fullscreen timer's new size while its bottom-right corner is dragged: one factor for the whole timer, so it
 * keeps its shape. The axis the pointer moved most (relative to the timer's width or height) decides, so the corner
 * stays under the pointer along that axis whichever way the user pulls (a wide, short timer would barely grow from a
 * downward pull if only the width counted). Kept between `min` and `max`, and small enough that the timer still fits
 * in `room` (the player's size). Pure.
 */
export function scaleFromCorner(
  from: number,
  drag: { dx: number; dy: number },
  box: { width: number; height: number },
  room: { width: number; height: number },
  min: number,
  max: number,
): number {
  if (box.width <= 0 || box.height <= 0) return from;
  const byWidth = (box.width + drag.dx) / box.width;
  const byHeight = (box.height + drag.dy) / box.height;
  const factor = Math.abs(byWidth - 1) >= Math.abs(byHeight - 1) ? byWidth : byHeight;
  const fits = Math.min(room.width / box.width, room.height / box.height);
  const upper = Math.max(min, Math.min(max, from * fits));
  return Math.min(upper, Math.max(min, from * factor));
}
