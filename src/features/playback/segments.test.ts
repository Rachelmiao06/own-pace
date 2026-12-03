// The pure decisions for "my version", no video at all.
import { describe, expect, it } from "vitest";
import { cueLine, endPointOf, initialSegmentState, nearestInOrder, segmentAfter, segmentContaining, stepSegments, transitionKind } from "./segments";
import type { PlaySegment } from "./segments";

const seg = (start: number, end: number): PlaySegment => ({ name: "m", start, end, speed: 1 });

describe("segments", () => {
  it("joins back-to-back segments, passes a short forward gap, and jumps otherwise", () => {
    expect(transitionKind(seg(10, 40), seg(40, 60))).toBe("join");
    expect(transitionKind(seg(10, 40), seg(40.4, 60))).toBe("join");
    expect(transitionKind(seg(10, 40), seg(45, 60))).toBe("skip");
    expect(transitionKind(seg(10, 40), seg(50, 60))).toBe("seek");
    expect(transitionKind(seg(10, 40), seg(5, 8))).toBe("seek");
    expect(transitionKind(seg(10, 40), seg(45, 60), "seek")).toBe("seek");
    // Flowing into a real jump ends 0.3 s early, so the fade has room; into a join it runs to the end.
    expect(endPointOf(seg(10, 40), false, seg(70, 80))).toBeCloseTo(39.7);
    expect(endPointOf(seg(10, 40), false, seg(40, 80))).toBe(40);
  });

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

  it("among copies, picks the one nearest in my order; the later one when two are as near", () => {
    const list = [seg(10, 40), seg(50, 60), seg(10, 40), seg(70, 80), seg(10, 40)];
    const squat = (s: PlaySegment): boolean => s.start === 10;
    expect(nearestInOrder(list, 0, squat)).toBe(0);
    expect(nearestInOrder(list, 3, squat)).toBe(4);
    expect(nearestInOrder(list, 1, squat)).toBe(2);
    expect(nearestInOrder(list, 1, (s) => s.start === 999)).toBe(-1);
  });

  it("for a gap, picks the segment that starts soonest after it", () => {
    const list = [seg(70, 100), seg(50, 60), seg(10, 40)];
    expect(segmentAfter(list, 42, 0)).toBe(1);
    expect(segmentAfter(list, 5, 0)).toBe(2);
    expect(segmentAfter(list, 120, 0)).toBe(-1);
  });
});

describe("cueLine", () => {
  const named = (name: string, start: number, end: number): PlaySegment => ({ name, start, end, speed: 1 });

  it("names the next move, says Again for a copy of the same move, nothing after the last", () => {
    const list = [named("Squat", 10, 20), named("Squat", 10, 20), named("Plank", 30, 40)];
    expect(cueLine(list, 0)).toBe("Again: Squat");
    expect(cueLine(list, 1)).toBe("Next: Plank");
    expect(cueLine(list, 2)).toBeNull();
  });
});

describe("stepSegments with extra time", () => {
  const config = { segments: [seg(10, 20), seg(30, 40)], waitForMe: false };

  it("switching wait for me off during a countdown keeps it counting", () => {
    const start = initialSegmentState(config, 10).state;
    const banked = stepSegments(start, config, { type: "longer" }).state;
    const holding = stepSegments(banked, config, { type: "tick", time: 20 }).state;
    expect(holding).toMatchObject({ phase: "holding", extraSeconds: 15 });
    const after = stepSegments(holding, config, { type: "waitForMe", on: false, time: 20 });
    expect(after.state).toMatchObject({ phase: "holding", extraSeconds: 15 });
    expect(after.actions).toEqual([]);
  });

  it("begins where the video is: fresh start, inside a move, in a removed part, past the end, or a given index", () => {
    const list = [seg(40, 70), seg(0, 40), seg(100, 130)];
    const config = { segments: list, waitForMe: false };
    // The video has only just begun: the first move of my order, with a seek.
    expect(initialSegmentState(config, 3)).toMatchObject({ state: { index: 0 }, actions: [{ type: "rate" }, { type: "seek", time: 40 }] });
    // In the middle of a kept move: that move, and the video is not moved.
    const inside = initialSegmentState(config, 20);
    expect(inside.state.index).toBe(1);
    expect(inside.actions).toEqual([{ type: "rate", speed: 1 }]);
    // In a removed part (70 to 100): the next kept move.
    expect(initialSegmentState(config, 85)).toMatchObject({ state: { index: 2 }, actions: [{ type: "rate" }, { type: "seek", time: 100 }] });
    // Past every move: back to the first of my order.
    expect(initialSegmentState(config, 500).state.index).toBe(0);
    // A caller that names the move gets it from its start.
    expect(initialSegmentState(config, 20, 2)).toMatchObject({ state: { index: 2 }, actions: [{ type: "rate" }, { type: "seek", time: 100 }] });
    expect(initialSegmentState({ segments: [], waitForMe: false }, 20).state.finished).toBe(true);
  });

  it("counts a removed intro as not begun: my order starts at its first move, not at the move the video reached", () => {
    // Intro talk 0 to 30 removed; the move at 60 was dragged to first place. The video has played to 40.
    const config = { segments: [seg(60, 90), seg(30, 60), seg(90, 120)], waitForMe: false };
    expect(initialSegmentState(config, 40)).toMatchObject({ state: { index: 0 }, actions: [{ type: "rate" }, { type: "seek", time: 60 }] });
    // Well into the class (past the first kept part's first 15 s), the video is still left where it is.
    expect(initialSegmentState(config, 50)).toMatchObject({ state: { index: 1 }, actions: [{ type: "rate", speed: 1 }] });
  });
});
