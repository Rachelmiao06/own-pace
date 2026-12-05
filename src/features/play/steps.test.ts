import { describe, expect, it } from "vitest";
import type { PlaySegment } from "./link";
import { clock, firstStep, minutes, partStarts, progressAt, secondsLeft, stepAt } from "./steps";

const seg = (start: number, end: number, speed = 1, name = `${start}`): PlaySegment => ({ start, end, speed, name });
// Intro (0-45) removed; 45-68, 68-109 at 0.85×, 109-166, then 45-68 again.
const SEGS = [seg(45, 68), seg(68, 109, 0.85), seg(109, 166), seg(45, 68)];

describe("firstStep", () => {
  it("starts at the first kept part, never at 0", () => {
    expect(firstStep(SEGS)).toEqual({ kind: "go", index: 0, seek: true, to: 45, speed: 1 });
    expect(firstStep([])).toEqual({ kind: "end" });
  });
});

describe("stepAt", () => {
  it("stays inside a part", () => {
    expect(stepAt(SEGS, 0, 45)).toEqual({ kind: "stay" });
    expect(stepAt(SEGS, 0, 60)).toEqual({ kind: "stay" });
    expect(stepAt(SEGS, 1, 67.2)).toEqual({ kind: "stay" }); // just after a seek, the time can lag a little
  });

  it("plays on without a seek when the next part follows, and sets its speed", () => {
    expect(stepAt(SEGS, 0, 67.9)).toEqual({ kind: "go", index: 1, seek: false, to: 68, speed: 0.85 });
    expect(stepAt(SEGS, 1, 109)).toEqual({ kind: "go", index: 2, seek: false, to: 109, speed: 1 });
  });

  it("seeks back for a repeat and ends after the last part", () => {
    expect(stepAt(SEGS, 2, 166)).toEqual({ kind: "go", index: 3, seek: true, to: 45, speed: 1 });
    expect(stepAt(SEGS, 3, 68)).toEqual({ kind: "end" });
  });

  it("follows the user's own scrubbing", () => {
    // Into a later part: play on from there, no seek.
    expect(stepAt(SEGS, 0, 120)).toEqual({ kind: "go", index: 2, seek: false, to: 120, speed: 1 });
    // Into the removed Intro: on to the next kept part after it.
    expect(stepAt(SEGS, 1, 10)).toEqual({ kind: "go", index: 3, seek: true, to: 45, speed: 1 });
    // Past everything: done.
    expect(stepAt(SEGS, 1, 500)).toEqual({ kind: "end" });
  });
});

describe("time left", () => {
  it("is real seconds at the part's speed", () => {
    expect(secondsLeft(seg(68, 109, 0.85), 68)).toBeCloseTo(48.24, 1);
    expect(secondsLeft(seg(0, 10), 12)).toBe(0);
    expect(secondsLeft(seg(20, 30), 0)).toBe(10);
  });

  it("reads as m:ss and minutes", () => {
    expect(clock(245)).toBe("4:05");
    expect(clock(0.4)).toBe("0:01");
    expect(clock(0)).toBe("0:00");
    expect(minutes(10)).toBe(1);
    expect(minutes(14 * 60 + 20)).toBe(14);
  });
});

describe("timeline", () => {
  const parts = [seg(0, 60), seg(60, 77, 0.85), seg(100, 120)];
  it("puts a tick where each part starts, in real time", () => {
    expect(partStarts(parts).map((x) => +x.toFixed(3))).toEqual([0, 0.6, 0.8]);
    expect(partStarts([])).toEqual([]);
  });
  it("fills with what has played", () => {
    expect(progressAt(parts, 0, 0)).toBe(0);
    expect(progressAt(parts, 0, 30)).toBeCloseTo(0.3);
    expect(progressAt(parts, 1, 68.5)).toBeCloseTo(0.7);
    expect(progressAt(parts, 2, 120)).toBe(1);
    expect(progressAt(parts, 3, 0)).toBe(1);
  });
});
