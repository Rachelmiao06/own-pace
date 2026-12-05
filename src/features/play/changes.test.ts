import { describe, expect, it } from "vitest";
import { changesOf } from "./changes";
import type { PlayPlan, PlaySegment } from "./link";

const seg = (start: number, end: number, name: string, speed = 1): PlaySegment => ({ start, end, speed, name });
const plan = (segments: PlaySegment[], skipped?: string[]): PlayPlan => ({ videoId: "n0ovhBPs_iM", title: "", edited: true, segments, skipped });

describe("changesOf", () => {
  it("lists skipped moves, speeds, repeats and a changed order", () => {
    const p = plan(
      [seg(45, 68, "Wild Horse's Mane", 0.85), seg(109, 166, "Brush Knee"), seg(68, 109, "White Crane"), seg(45, 68, "Wild Horse's Mane")],
      ["Intro"],
    );
    expect(changesOf(p)).toEqual([
      { kind: "skipped", name: "Intro" },
      { kind: "speed", name: "Wild Horse's Mane", speed: 0.85 },
      { kind: "repeat", name: "Wild Horse's Mane", times: 2 },
      { kind: "order" },
    ]);
  });

  it("is empty for the plain cut, and reads a link without a skipped list", () => {
    expect(changesOf(plan([seg(0, 10, "a"), seg(10, 20, "b")]))).toEqual([]);
  });

  it("does not call a repeat a changed order", () => {
    expect(changesOf(plan([seg(0, 10, "a"), seg(10, 20, "b"), seg(0, 10, "a")]))).toEqual([{ kind: "repeat", name: "a", times: 2 }]);
  });
});
