import { describe, expect, it } from "vitest";
import type { VideoData } from "../../shared/types";
import sample from "../captions/fixtures/sample-captions.json";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { capMoveCount, targetMoveRange } from "./move-count";

const fixture = sample.videoData as VideoData;

describe("targetMoveRange", () => {
  it("aims a 20-minute class at about 12 to 20 moves", () => {
    expect(targetMoveRange(20 * 60)).toEqual({ min: 12, max: 20 });
  });

  it("scales with length", () => {
    expect(targetMoveRange(10 * 60)).toEqual({ min: 6, max: 10 });
    expect(targetMoveRange(60 * 60)).toEqual({ min: 36, max: 60 });
    expect(targetMoveRange(fixture.duration)).toEqual({ min: 13, max: 22 });
  });

  it("asks for at least 2 moves on very short videos", () => {
    expect(targetMoveRange(75)).toEqual({ min: 2, max: 2 });
    expect(targetMoveRange(150)).toEqual({ min: 2, max: 3 });
    expect(targetMoveRange(5)).toEqual({ min: 2, max: 2 });
  });

  it("falls back to 2 for a missing or broken duration", () => {
    expect(targetMoveRange(0)).toEqual({ min: 2, max: 2 });
    expect(targetMoveRange(Number.NaN)).toEqual({ min: 2, max: 2 });
    expect(targetMoveRange(-10)).toEqual({ min: 2, max: 2 });
  });

  it("never gives a max below its min", () => {
    for (let s = 1; s < 4000; s += 37) {
      const { min, max } = targetMoveRange(s);
      expect(max).toBeGreaterThanOrEqual(min);
    }
  });
});

describe("buildPrompt with a target count", () => {
  it("says the range in plain words", () => {
    const { user } = buildPrompt(fixture);
    expect(user).toContain("Aim for between 13 and 22 moves.");
  });

  it("says a single number when min and max are equal", () => {
    const { user } = buildPrompt({ ...fixture, duration: 75 });
    expect(user).toContain("Aim for 2 moves.");
  });
});

describe("capMoveCount", () => {
  it("leaves lists at or under max alone", () => {
    const starts = [{ name: "A", start: 0 }, { name: "B", start: 50 }];
    expect(capMoveCount(starts, 100, 2)).toEqual(starts);
    expect(capMoveCount(starts, 100, 5)).toEqual(starts);
  });

  it("joins the shortest move with its shorter neighbour, keeping the longer one's name", () => {
    // Lengths: A 100, B 20, C 30, D 200. B is shortest; its shorter neighbour is C (30 < 100).
    const starts = [
      { name: "A", start: 0 },
      { name: "B", start: 100 },
      { name: "C", start: 120 },
      { name: "D", start: 150 },
    ];
    expect(capMoveCount(starts, 350, 3)).toEqual([
      { name: "A", start: 0 },
      { name: "C", start: 100 },
      { name: "D", start: 150 },
    ]);
  });

  it("joins a short first move into the next, and a short last move into the one before", () => {
    const first = [{ name: "Hi", start: 0 }, { name: "Lunge", start: 10 }, { name: "Rest", start: 100 }];
    expect(capMoveCount(first, 200, 2)).toEqual([{ name: "Lunge", start: 0 }, { name: "Rest", start: 100 }]);
    const last = [{ name: "Intro", start: 0 }, { name: "Lunge", start: 100 }, { name: "Bye", start: 190 }];
    expect(capMoveCount(last, 200, 2)).toEqual([{ name: "Intro", start: 0 }, { name: "Lunge", start: 100 }]);
  });
});

describe("movesFromReply with too many moves (sample captions)", () => {
  const { captions, duration } = fixture;

  it("merges an over-split reply down to the target max", () => {
    // Worst case: the model makes every caption line its own move.
    const reply = { moves: captions.map((line) => ({ name: `Move ${line.index}`, line: line.index })) };
    const moves = movesFromReply(reply, captions, duration);
    const { max } = targetMoveRange(duration);

    expect(moves.length).toBe(max);
    expect(moves[0].start).toBe(0);
    expect(moves[moves.length - 1].end).toBe(duration);
    const captionStarts = new Set(captions.map((line) => line.start));
    for (let i = 0; i < moves.length; i += 1) {
      expect(moves[i].end).toBeGreaterThan(moves[i].start);
      if (i > 0) {
        expect(moves[i].start).toBe(moves[i - 1].end);
        expect(captionStarts.has(moves[i].start)).toBe(true);
      }
    }
  });

  it("keeps a reply with fewer than min moves as it is", () => {
    const reply = { moves: [{ name: "Intro", line: 0 }, { name: "Flow", line: 30 }, { name: "Final rest", line: 110 }] };
    const moves = movesFromReply(reply, captions, duration);
    expect(moves.map((m) => m.name)).toEqual(["Intro", "Flow", "Final rest"]);
  });

  it("keeps a reply inside the range unchanged", () => {
    const lines = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 115, 118];
    const reply = { moves: lines.map((line) => ({ name: `Move ${line}`, line })) };
    const moves = movesFromReply(reply, captions, duration);
    expect(moves.map((m) => m.name)).toEqual(lines.map((line) => `Move ${line}`));
  });
});
