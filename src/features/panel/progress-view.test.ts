import { describe, expect, it } from "vitest";
import { describeProgress, secondsLeft, timeLeftText, totalSeconds, type TimedPart } from "./progress-view";

// Three parts: 2 min, 4 min (played at 0.75×, so 5:20), 3 min.
const parts: TimedPart[] = [
  { start: 0, end: 120, speed: 1 },
  { start: 300, end: 540, speed: 0.75 },
  { start: 600, end: 780, speed: 1 },
];

describe("totalSeconds", () => {
  it("adds every part at its own speed", () => {
    expect(totalSeconds(parts)).toBe(120 + 320 + 180);
    expect(totalSeconds([])).toBe(0);
  });

  it("counts a speed that is not above 0 as normal speed", () => {
    expect(totalSeconds([{ start: 0, end: 60, speed: 0 }])).toBe(60);
  });
});

describe("secondsLeft", () => {
  it("is the rest of this part plus every later part, speed applied", () => {
    // 30 s into the first part: 90 s of it, then 320 and 180.
    expect(secondsLeft(parts, 0, 30)).toBe(90 + 320 + 180);
    // Halfway through the slow part: 120 s of video at 0.75× is 160 s, then 180.
    expect(secondsLeft(parts, 1, 420)).toBe(160 + 180);
  });

  it("keeps the time inside the part (a jump not landed yet, or a hold at its end)", () => {
    expect(secondsLeft(parts, 1, 100)).toBe(320 + 180);
    expect(secondsLeft(parts, 2, 900)).toBe(0);
  });

  it("adds the extra hold already asked for", () => {
    expect(secondsLeft(parts, 2, 600, 15)).toBe(195);
  });

  it("is everything before the first part and nothing past the end", () => {
    expect(secondsLeft(parts, -1, 0)).toBe(620);
    expect(secondsLeft(parts, 3, 0)).toBe(0);
  });
});

describe("timeLeftText", () => {
  it("rounds to whole minutes", () => {
    expect(timeLeftText(18 * 60)).toBe("about 18 min left");
    expect(timeLeftText(18 * 60 + 29)).toBe("about 18 min left");
    expect(timeLeftText(18 * 60 + 31)).toBe("about 19 min left");
    expect(timeLeftText(60)).toBe("about 1 min left");
  });

  it("says under a minute, and nothing when nothing is left", () => {
    expect(timeLeftText(59)).toBe("under a minute left");
    expect(timeLeftText(0)).toBe("");
    expect(timeLeftText(Number.NaN)).toBe("");
  });
});

describe("describeProgress", () => {
  it("says which move of how many, the time left and how full the bar is", () => {
    const words = describeProgress(3, 12, 18 * 60, 24 * 60);
    expect(words.position).toBe("Move 4 of 12");
    expect(words.left).toBe("about 18 min left");
    expect(words.fraction).toBeCloseTo(0.25);
  });

  it("falls back to moves done for the bar when the time is not known", () => {
    const words = describeProgress(3, 12);
    expect(words.left).toBe("");
    expect(words.fraction).toBeCloseTo(0.25);
  });

  it("keeps the bar between empty and full", () => {
    expect(describeProgress(0, 3, 900, 600).fraction).toBe(0);
    expect(describeProgress(2, 3, -5, 600).fraction).toBe(1);
  });

  it("says nothing when no move is playing", () => {
    expect(describeProgress(-1, 3, 100, 600)).toEqual({ position: "", left: "", fraction: 0 });
    expect(describeProgress(3, 3, 0, 600).position).toBe("");
  });
});
