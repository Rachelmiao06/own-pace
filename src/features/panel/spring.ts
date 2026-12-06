// A tiny damped spring, the one motion language of the edit list (Rachel, 2026-12-05: the drag should feel cute,
// elastic, jelly-like, very smooth). Two uses:
// - stepSpring: a value that chases a target frame by frame and keeps its speed when the target changes mid-way
//   (the rows sliding out of the way, the lifted row's tilt and squash, the drop's settle). Driven by edit-list.ts.
// - springEasing: the same spring as a CSS `linear()` easing and a duration, for motion CSS or the Web Animations
//   API plays on its own (a new copy sliding open, the skip strike, entering and leaving Edit moves).
// Pure: no DOM, unit tested in node. Spring values live in content.ts (`editMotion`).

export interface SpringConfig {
  /** Pull towards the target. Higher is quicker. */
  stiffness: number;
  /** Friction. Lower overshoots and wobbles more; 2·√(stiffness·mass) is the quickest with no overshoot at all. */
  damping: number;
  mass: number;
}

export interface SpringState {
  value: number;
  /** Units per second. */
  velocity: number;
}

/** The longest single integration step (ms): a long frame is cut into steps this short, so the spring stays stable. */
const MAX_STEP_MS = 4;

/**
 * The spring `dtMs` later, pulled towards `target`. Semi-implicit Euler in short steps: stable for any frame length,
 * and the velocity carries over, so a target that moves mid-flight bends the motion instead of restarting it. Pure.
 */
export function stepSpring(state: SpringState, target: number, config: SpringConfig, dtMs: number): SpringState {
  let { value, velocity } = state;
  let left = Math.max(0, Math.min(dtMs, 64));
  while (left > 0) {
    const step = Math.min(MAX_STEP_MS, left) / 1000;
    const force = -config.stiffness * (value - target) - config.damping * velocity;
    velocity += (force / config.mass) * step;
    value += velocity * step;
    left -= MAX_STEP_MS;
  }
  return { value, velocity };
}

/** True once the spring is close enough to its target and slow enough that the eye cannot tell it is still moving. */
export function atRest(state: SpringState, target: number, epsilon = 0.01): boolean {
  return Math.abs(state.value - target) < epsilon && Math.abs(state.velocity) < epsilon * 10;
}

/**
 * The spring from 0 to 1 as a CSS easing: `linear(…)` with a point every `sampleMs`, and how long it runs until it
 * rests (ms). With some overshoot the curve goes past 1 and comes back, which `linear()` draws as it is. Pure.
 */
export function springEasing(config: SpringConfig, sampleMs = 16, maxMs = 1500): { easing: string; durationMs: number } {
  const points: number[] = [0];
  let state: SpringState = { value: 0, velocity: 0 };
  let t = 0;
  while (t < maxMs) {
    state = stepSpring(state, 1, config, sampleMs);
    t += sampleMs;
    points.push(state.value);
    if (atRest(state, 1, 0.002)) break;
  }
  points[points.length - 1] = 1;
  const easing = `linear(${points.map((p) => String(Math.round(p * 1000) / 1000)).join(", ")})`;
  return { easing, durationMs: t };
}

/** A value kept inside ±`limit`. */
export function clampAbs(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}
