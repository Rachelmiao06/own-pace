import { describe, expect, it } from "vitest";
import { speedAfterKey, speedFromSlider, speedSliderView } from "./speed-view";

describe("speedSliderView", () => {
  it("shows the value and a reset link when the speed is not 1×", () => {
    expect(speedSliderView(0.85)).toEqual({ speed: 0.85, text: "0.85×", showReset: true });
    expect(speedSliderView(1.5)).toEqual({ speed: 1.5, text: "1.5×", showReset: true });
  });

  it("hides the reset link at 1×", () => {
    expect(speedSliderView(1)).toEqual({ speed: 1, text: "1×", showReset: false });
  });

  it("shows a clamped, clean value for anything odd", () => {
    expect(speedSliderView(3).text).toBe("1.5×");
    expect(speedSliderView(0.8500000001).text).toBe("0.85×");
    expect(speedSliderView(NaN)).toMatchObject({ speed: 1, showReset: false });
  });
});

describe("speedFromSlider (a drag)", () => {
  it("rounds a drag position to the speed step", () => {
    expect(speedFromSlider(0.83)).toBe(0.85);
    expect(speedFromSlider(0.71)).toBe(0.7);
    expect(speedFromSlider(1.22)).toBe(1.2);
    expect(speedFromSlider(0.5)).toBe(0.5);
    expect(speedFromSlider(1.5)).toBe(1.5);
  });

  it("snaps gently to 1× near the middle", () => {
    for (const raw of [0.96, 0.97, 0.99, 1, 1.01, 1.03, 1.04]) expect(speedFromSlider(raw)).toBe(1);
  });

  it("still lets 0.95× and 1.05× be reached by drag", () => {
    expect(speedFromSlider(0.94)).toBe(0.95);
    expect(speedFromSlider(0.95)).toBe(0.95);
    expect(speedFromSlider(1.05)).toBe(1.05);
    expect(speedFromSlider(1.06)).toBe(1.05);
  });

  it("clamps what the range cannot give anyway", () => {
    expect(speedFromSlider(0.2)).toBe(0.5);
    expect(speedFromSlider(4)).toBe(1.5);
    expect(speedFromSlider(NaN)).toBe(1);
  });
});

describe("speedAfterKey", () => {
  it("moves one step with the arrow keys", () => {
    expect(speedAfterKey(1, "ArrowLeft")).toBe(0.95);
    expect(speedAfterKey(1, "ArrowDown")).toBe(0.95);
    expect(speedAfterKey(0.85, "ArrowRight")).toBe(0.9);
    expect(speedAfterKey(0.85, "ArrowUp")).toBe(0.9);
  });

  it("does not snap, so 0.95× and 1.05× are one press from 1×", () => {
    expect(speedAfterKey(0.95, "ArrowRight")).toBe(1);
    expect(speedAfterKey(1, "ArrowRight")).toBe(1.05);
  });

  it("stops at the ends", () => {
    expect(speedAfterKey(0.5, "ArrowLeft")).toBe(0.5);
    expect(speedAfterKey(1.5, "ArrowRight")).toBe(1.5);
  });

  it("goes to the slowest and fastest with Home and End", () => {
    expect(speedAfterKey(1, "Home")).toBe(0.5);
    expect(speedAfterKey(1, "End")).toBe(1.5);
  });

  it("leaves other keys alone", () => {
    expect(speedAfterKey(1, " ")).toBeNull();
    expect(speedAfterKey(1, "Tab")).toBeNull();
    expect(speedAfterKey(1, "k")).toBeNull();
  });

  it("walks every step from 0.5× to 1.5× with clean values", () => {
    const seen: number[] = [0.5];
    let speed = 0.5;
    for (let i = 0; i < 25; i++) {
      speed = speedAfterKey(speed, "ArrowRight") ?? speed;
      if (speed !== seen.at(-1)) seen.push(speed);
    }
    expect(seen).toHaveLength(21);
    expect(seen.map(String).every((s) => s.length <= 4)).toBe(true);
    expect(seen.at(-1)).toBe(1.5);
  });
});
