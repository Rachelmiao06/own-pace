import { describe, expect, it } from "vitest";
import { classWatchUrl } from "./links";
import { addVideo, createClass } from "./model";
import {
  currentItem,
  formatClock,
  isLastItem,
  nextItem,
  nextVideoLine,
  previousItem,
  resumeRun,
  runUrl,
  startRun,
  upNext,
} from "./run";
import type { WorkoutClass } from "./types";

const t0 = new Date("2026-12-02T10:00:00Z");
const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
const C = "ccccccccccc";

function classOf(...items: [string, string][]): WorkoutClass {
  let cls = createClass("c1", "Morning", t0);
  for (const [id, title] of items) {
    const result = addVideo(cls, id, { title }, t0);
    if (result.ok) cls = result.cls;
  }
  return cls;
}

const cls = classOf([A, "Warm up"], [B, "Hips"], [C, "Cool down"]);

describe("next, previous, last", () => {
  it("starts at the first video, or not at all for an empty class", () => {
    expect(startRun(cls)).toEqual({ classId: "c1", index: 0 });
    expect(startRun(classOf())).toBeNull();
  });

  it("steps forward and back and knows the last video", () => {
    const first = startRun(cls)!;
    const second = nextItem(cls, first)!;
    const third = nextItem(cls, second)!;
    expect([first.index, second.index, third.index]).toEqual([0, 1, 2]);
    expect(nextItem(cls, third)).toBeNull();
    expect(isLastItem(cls, first)).toBe(false);
    expect(isLastItem(cls, third)).toBe(true);
    expect(previousItem(cls, third)).toEqual(second);
    expect(previousItem(cls, first)).toBeNull();
    expect(currentItem(cls, second)?.title).toBe("Hips");
  });

  it("treats a run that does not fit the class as nowhere", () => {
    const past = { classId: "c1", index: 5 };
    const other = { classId: "c2", index: 0 };
    expect(currentItem(cls, past)).toBeNull();
    expect(nextItem(cls, past)).toBeNull();
    expect(previousItem(cls, past)).toBeNull();
    expect(isLastItem(cls, other)).toBe(true);
    expect(runUrl(cls, other)).toBeNull();
  });
});

describe("up next", () => {
  it("gives the next run, its address and the line for the card", () => {
    expect(upNext(cls, { classId: "c1", index: 0 })).toEqual({
      run: { classId: "c1", index: 1 },
      url: `https://www.youtube.com/watch?v=${B}#unrush-class=c1&i=1`,
      item: cls.items[1],
      restSeconds: 30,
      line: "Next video in 0:30: Hips",
    });
    expect(upNext(cls, { classId: "c1", index: 2 })).toBeNull();
  });

  it("shows the video id while the title is not known, and counts down", () => {
    const untitled = classOf([A, "x"], [B, ""]);
    expect(nextVideoLine(4.2, untitled.items[1])).toBe(`Next video in 0:05: ${B}`);
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(-3)).toBe("0:00");
  });
});

describe("resume after YouTube navigation", () => {
  const load = async (id: string) => (id === "c1" ? cls : null);

  it("resumes from the address fragment", async () => {
    const url = classWatchUrl(B, { classId: "c1", index: 1 });
    expect(await resumeRun(url, load)).toEqual({ cls, run: { classId: "c1", index: 1 }, from: "address" });
    expect(await resumeRun({ href: url }, load)).not.toBeNull();
  });

  it("falls back to the saved run when YouTube dropped the fragment", async () => {
    const url = `https://www.youtube.com/watch?v=${C}`;
    expect(await resumeRun(url, load, { classId: "c1", index: 2 })).toEqual({
      cls,
      run: { classId: "c1", index: 2 },
      from: "saved",
    });
  });

  it("does not resume when the open video is not the one at that place", async () => {
    expect(await resumeRun(`https://www.youtube.com/watch?v=${A}#unrush-class=c1&i=1`, load)).toBeNull();
    expect(await resumeRun(`https://www.youtube.com/watch?v=${A}`, load, { classId: "c1", index: 1 })).toBeNull();
  });

  it("does not resume a deleted class, a place past the end, or a page with no video", async () => {
    expect(await resumeRun(classWatchUrl(A, { classId: "gone", index: 0 }), load)).toBeNull();
    expect(await resumeRun(classWatchUrl(A, { classId: "c1", index: 9 }), load)).toBeNull();
    expect(await resumeRun("https://www.youtube.com/#unrush-class=c1&i=0", load)).toBeNull();
    expect(await resumeRun(`https://www.youtube.com/watch?v=${A}`, load)).toBeNull();
  });
});
