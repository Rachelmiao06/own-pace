import { describe, expect, it } from "vitest";
import { atRest, clampAbs, springEasing, stepSpring, type SpringConfig, type SpringState } from "./spring";

const bouncy: SpringConfig = { stiffness: 400, damping: 18, mass: 1 };
const critical: SpringConfig = { stiffness: 400, damping: 40, mass: 1 };

function run(config: SpringConfig, ms: number, from = 0, to = 1): { end: SpringState; peak: number } {
  let state: SpringState = { value: from, velocity: 0 };
  let peak = from;
  for (let t = 0; t < ms; t += 16) {
    state = stepSpring(state, to, config, 16);
    peak = Math.max(peak, state.value);
  }
  return { end: state, peak };
}

describe("spring", () => {
  it("comes to rest on its target", () => {
    const { end } = run(bouncy, 2000);
    expect(atRest(end, 1)).toBe(true);
  });

  it("a soft one overshoots a little, a critically damped one never does", () => {
    expect(run(bouncy, 1000).peak).toBeGreaterThan(1.05);
    expect(run(bouncy, 1000).peak).toBeLessThan(1.4);
    expect(run(critical, 1000).peak).toBeLessThanOrEqual(1.0001);
  });

  it("keeps its speed when the target moves mid-way", () => {
    const moving = stepSpring({ value: 0.5, velocity: 4 }, 0, bouncy, 0);
    expect(moving.velocity).toBe(4);
    const next = stepSpring({ value: 0.5, velocity: 4 }, 0, bouncy, 16);
    // Still travelling up for a moment although the target is now below.
    expect(next.value).toBeGreaterThan(0.5);
  });

  it("stays stable on a very long frame", () => {
    const after = stepSpring({ value: 0, velocity: 0 }, 1, bouncy, 500);
    expect(Number.isFinite(after.value)).toBe(true);
    expect(Math.abs(after.value)).toBeLessThan(2);
  });

  it("is a CSS linear() easing that starts at 0, ends at 1 and overshoots in between", () => {
    const { easing, durationMs } = springEasing(bouncy);
    expect(easing.startsWith("linear(0, ")).toBe(true);
    expect(easing.endsWith(", 1)")).toBe(true);
    const points = easing.slice(7, -1).split(", ").map(Number);
    expect(Math.max(...points)).toBeGreaterThan(1);
    expect(durationMs).toBeGreaterThan(200);
    expect(durationMs).toBeLessThan(1500);
  });

  it("clamps both ways", () => {
    expect(clampAbs(5, 3)).toBe(3);
    expect(clampAbs(-5, 3)).toBe(-3);
    expect(clampAbs(1, 3)).toBe(1);
  });
});
