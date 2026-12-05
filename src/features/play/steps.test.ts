import { describe, expect, it } from "vitest";
import type { PlaySegment } from "./link";
import { clock, firstStep, minutes, partProgress, secondsLeft, stepAt } from "./steps";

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

describe("a seek with YouTube's own bar on the real tai chi version", () => {
  // From the link of Rachel's phone test: Intro (0-45) removed, then each chapter in order.
  const real = [
    seg(45, 68, 1, "Wild Horse's Mane"),
    seg(68, 109, 0.85, "White Crane"),
    seg(109, 166, 1, "Curve Back Arms"),
    seg(166, 206, 1, "Grasp the Bird's Tail"),
    seg(206, 229, 1, "Wave Hands"),
    seg(489, 626, 1, "Strum the lute"),
    seg(626, 633, 1, "High Pat on House"),
  ];
  it("forward: from Grasp the Bird's Tail to 8:52 lands in Strum the lute, no seek", () => {
    expect(stepAt(real, 3, 532)).toEqual({ kind: "go", index: 5, seek: false, to: 532, speed: 1 });
  });
  it("backward: from Strum the lute to 1:00 lands in Wild Horse's Mane", () => {
    expect(stepAt(real, 5, 60)).toEqual({ kind: "go", index: 0, seek: false, to: 60, speed: 1 });
  });
  it("into a skipped part: jumps on to the next kept move", () => {
    expect(stepAt(real, 3, 20)).toEqual({ kind: "go", index: 0, seek: true, to: 45, speed: 1 });
    expect(stepAt(real, 0, 20)).toEqual({ kind: "go", index: 0, seek: true, to: 45, speed: 1 });
    expect(stepAt(real, 1, 300)).toEqual({ kind: "go", index: 5, seek: true, to: 489, speed: 1 });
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

describe("partProgress", () => {
  it("fills from the part's start to its end", () => {
    const part = seg(60, 80, 0.85);
    expect(partProgress(part, 60)).toBe(0);
    expect(partProgress(part, 65)).toBe(0.25);
    expect(partProgress(part, 90)).toBe(1);
    expect(partProgress(part, 10)).toBe(0);
  });
});
