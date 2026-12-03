// The pure decisions for "my version", no video at all.
import { describe, expect, it } from "vitest";
import { endPointOf, segmentAfter, segmentContaining } from "./segments";
import type { PlaySegment } from "./segments";

const seg = (start: number, end: number): PlaySegment => ({ name: "m", start, end, speed: 1 });

describe("segments", () => {
  it("ends right at the end when flowing, a little early when waiting, halfway for a very short one", () => {
    expect(endPointOf(seg(10, 40), false)).toBe(40);
    expect(endPointOf(seg(10, 40), true)).toBeCloseTo(39.7);
    expect(endPointOf(seg(10, 10.2), true)).toBeCloseTo(10.1);
  });

  it("finds the segment holding a time, preferring the current pass of a repeated stretch", () => {
    const list = [seg(10, 40), seg(50, 60), seg(10, 40)];
    expect(segmentContaining(list, 20, 0)).toBe(0);
    expect(segmentContaining(list, 20, 2)).toBe(2);
    expect(segmentContaining(list, 20, 1)).toBe(2);
    expect(segmentContaining(list, 45, 0)).toBe(-1);
  });

  it("for a gap, picks the segment that starts soonest after it", () => {
    const list = [seg(70, 100), seg(50, 60), seg(10, 40)];
    expect(segmentAfter(list, 42, 0)).toBe(1);
    expect(segmentAfter(list, 5, 0)).toBe(2);
    expect(segmentAfter(list, 120, 0)).toBe(-1);
  });
});
