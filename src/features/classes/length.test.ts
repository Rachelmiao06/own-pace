import { describe, expect, it } from "vitest";
import { createVersion, duplicateStep, removeMove, setRounds, setSpeed } from "../edit";
import type { VideoVersion } from "../edit";
import { classLength, estimateClassLength, versionSeconds } from "./length";
import { addVideo, createClass, setRest } from "./model";
import type { VideoInfo, WorkoutClass } from "./types";

const t0 = new Date("2026-12-02T10:00:00Z");
const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
const C = "ccccccccccc";

const moves = [
  { name: "Squats", start: 0, end: 60 },
  { name: "Lunges", start: 60, end: 120 },
  { name: "Plank", start: 120, end: 150 },
];

// Squats removed, Lunges copied (both at 1x), Plank at 0.75x: 60 + 60 + 30 / 0.75 = 160 s.
const edited = (): VideoVersion => setSpeed(duplicateStep(removeMove(createVersion(A, moves), 0), 1), 3, 0.75);

function classOf(rest: number, ...items: [string, VideoInfo][]): WorkoutClass {
  let cls = setRest(createClass("c1", "x", t0), rest, t0);
  for (const [id, info] of items) {
    const result = addVideo(cls, id, info, t0);
    if (result.ok) cls = result.cls;
  }
  return cls;
}

describe("versionSeconds", () => {
  it("leaves removed parts out, counts copies and applies speed", () => {
    expect(versionSeconds(createVersion(A, moves))).toBe(150);
    expect(versionSeconds(edited())).toBeCloseTo(160);
  });

  it("counts each round of a row (the card's − N rounds +)", () => {
    // Lunges at 3 rounds: 60 s more each round.
    expect(versionSeconds(setRounds(createVersion(A, moves), 1, 3))).toBe(270);
  });

  it("says nothing for a version with no steps", () => {
    expect(versionSeconds(createVersion(A, []))).toBeNull();
  });
});

describe("classLength", () => {
  it("uses the version when saved, else the video length, plus rests between videos", () => {
    const cls = classOf(30, [A, { durationSeconds: 900 }], [B, { durationSeconds: 600 }], [C, {}]);
    const length = classLength(cls, { [A]: edited(), [B]: null });
    expect(length.items.map((item) => item.from)).toEqual(["version", "video", "unknown"]);
    expect(length.restSeconds).toBe(60);
    expect(length.totalSeconds).toBeCloseTo(160 + 600 + 0 + 60);
    expect(length.incomplete).toBe(true);
  });

  it("is zero for an empty class and has no rest for one video", () => {
    expect(classLength(classOf(30), {}).totalSeconds).toBe(0);
    const one = classLength(classOf(30, [A, { durationSeconds: 100 }]), {});
    expect(one).toEqual({ totalSeconds: 100, restSeconds: 0, items: [{ seconds: 100, from: "video" }], incomplete: false });
  });

  it("falls back to the video length when the saved version has no steps", () => {
    const cls = classOf(0, [A, { durationSeconds: 100 }]);
    expect(classLength(cls, { [A]: createVersion(A, []) }).totalSeconds).toBe(100);
  });
});

describe("estimateClassLength", () => {
  it("asks for each video's version once and treats a failure as none saved", async () => {
    const cls = classOf(0, [A, { durationSeconds: 900 }], [A, { durationSeconds: 900 }], [B, { durationSeconds: 50 }]);
    const asked: string[] = [];
    const length = await estimateClassLength(cls, async (id) => {
      asked.push(id);
      if (id === B) throw new Error("no storage");
      return edited();
    });
    expect(asked).toEqual([A, B]);
    expect(length.totalSeconds).toBeCloseTo(160 + 160 + 50);
  });
});
