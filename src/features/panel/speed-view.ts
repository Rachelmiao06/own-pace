// Pure decisions for the speed slider in an open row of the edit list: what a drag position or a key means, and
// what the slider shows. No DOM, so it is unit tested in node. The DOM is in edit-list.ts; words and settings in
// content.ts; the range and step come from the edit feature (any speed it accepts, see clampSpeed).
import { clampSpeed, editSettings } from "../edit";
import { editCardSettings, editContent } from "./content";

/** What the slider in an open row shows for a speed. */
export interface SpeedSliderView {
  /** The speed, clamped and rounded (see clampSpeed). */
  speed: number;
  /** The value next to the slider and read out by screen readers: "0.85×". */
  text: string;
  /** True when the speed is not 1×, so the small "Reset to 1×" link shows. */
  showReset: boolean;
}

export function speedSliderView(speed: number): SpeedSliderView {
  const value = clampSpeed(speed);
  return { speed: value, text: editContent.speed(value), showReset: value !== editSettings.defaultSpeed };
}

/**
 * The speed a drag position on the slider means. The slider moves finer than the speed step so it feels smooth;
 * the result is rounded to the step, and anything within `speedSnap` of 1× snaps to 1× (a gentle pull to normal
 * speed that still lets 0.95× and 1.05× be reached by drag).
 */
export function speedFromSlider(raw: number): number {
  // The tiny extra keeps 1.04 inside the pull despite float noise (1.04 - 1 is 0.04000000000000004).
  if (Number.isFinite(raw) && Math.abs(raw - editSettings.defaultSpeed) <= editCardSettings.speedSnap + 1e-9) {
    return editSettings.defaultSpeed;
  }
  return clampSpeed(raw);
}

/**
 * The speed after a key on the slider, or null for a key the slider does not use. Arrow keys move one step (left
 * and down slower, right and up faster), Home and End go to the slowest and fastest. Keys never snap, so every
 * step is reachable.
 */
export function speedAfterKey(speed: number, key: string): number | null {
  const { speedStep, minSpeed, maxSpeed } = editSettings;
  const now = clampSpeed(speed);
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return clampSpeed(now - speedStep);
    case "ArrowRight":
    case "ArrowUp":
      return clampSpeed(now + speedStep);
    case "Home":
      return minSpeed;
    case "End":
      return maxSpeed;
    default:
      return null;
  }
}
