import { describe, expect, it } from "vitest";
import type { CaptionLine, VideoData } from "../../shared/types";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { movesFromChapters } from "./chapters";
import { findCue, movesFromCaptions } from "./heuristic";
import { inOrder, mergeShortMoves, withEndTimes } from "./timing";

/** Captions every 10 seconds: line n starts at n * 10. */
function captions(texts: string[]): CaptionLine[] {
  return texts.map((text, index) => ({ index, start: index * 10, text }));
}

function video(overrides: Partial<VideoData> = {}): VideoData {
  return { videoId: "v1", title: "Morning yoga", duration: 600, captions: [], chapters: [], ...overrides };
}

const sixtyLines = captions(Array.from({ length: 60 }, (_, i) => `line ${i}`));

describe("mergeShortMoves", () => {
  it("merges a short move into the one before it", () => {
    const result = mergeShortMoves(
      [{ name: "A", start: 0 }, { name: "B", start: 60 }, { name: "C", start: 65 }, { name: "D", start: 120 }],
      200,
      15,
    );
    expect(result).toEqual([{ name: "A", start: 0 }, { name: "C", start: 65 }, { name: "D", start: 120 }]);
  });

  it("merges a short first move into the next, which keeps its name", () => {
    const result = mergeShortMoves([{ name: "Hi", start: 0 }, { name: "Cat cow", start: 5 }, { name: "C", start: 80 }], 200, 15);
    expect(result).toEqual([{ name: "Cat cow", start: 0 }, { name: "C", start: 80 }]);
  });

  it("merges a short last move into the one before it", () => {
    const result = mergeShortMoves([{ name: "A", start: 0 }, { name: "B", start: 100 }, { name: "Bye", start: 195 }], 200, 15);
    expect(result.map((m) => m.name)).toEqual(["A", "B"]);
  });

  it("handles several short moves in a row and never returns an empty list", () => {
    const result = mergeShortMoves([{ name: "A", start: 0 }, { name: "B", start: 3 }, { name: "C", start: 6 }], 10, 15);
    expect(result).toHaveLength(1);
  });
});

describe("withEndTimes", () => {
  it("ends each move at the next start and the last at the video's end; first starts at 0", () => {
    expect(withEndTimes([{ name: "A", start: 4 }, { name: "B", start: 50 }], 120)).toEqual([
      { name: "A", start: 0, end: 50 },
      { name: "B", start: 50, end: 120 },
    ]);
  });
});

describe("inOrder", () => {
  it("sorts and drops repeats and starts outside the video", () => {
    const result = inOrder(
      [{ name: "B", start: 50 }, { name: "A", start: 0 }, { name: "B2", start: 50 }, { name: "Late", start: 999 }, { name: "Neg", start: -1 }],
      120,
    );
    expect(result.map((m) => m.name)).toEqual(["A", "B"]);
  });
});

describe("buildPrompt", () => {
  it("numbers every caption line and gives no timestamps", () => {
    const data = video({ captions: [{ index: 0, start: 1.5, text: "welcome\nback" }, { index: 1, start: 73.2, text: "step your right foot forward" }] });
    const { system, user } = buildPrompt(data);
    expect(user).toContain("0: welcome back");
    expect(user).toContain("1: step your right foot forward");
    expect(user).toContain("Morning yoga");
    expect(user).not.toContain("73");
    expect(user).not.toContain("1.5");
    expect(system).toContain("line");
    expect(system.toLowerCase()).toContain("do not give times");
  });
});

describe("movesFromReply", () => {
  it("looks start times up from line numbers and sets end times", () => {
    const reply = { moves: [{ name: "Intro", line: 0 }, { name: "Cat cow", line: 6 }, { name: "Final rest", line: 50 }] };
    expect(movesFromReply(reply, sixtyLines, 600)).toEqual([
      { name: "Intro", start: 0, end: 60 },
      { name: "Cat cow", start: 60, end: 500 },
      { name: "Final rest", start: 500, end: 600 },
    ]);
  });

  it("drops unknown lines, lines that do not go up, empty names and wrong types", () => {
    const reply = {
      moves: [
        { name: "Intro", line: 0 },
        { name: "Ghost", line: 999 },
        { name: "Lunge", line: 10 },
        { name: "Backwards", line: 5 },
        { name: "Same", line: 10 },
        { name: "  ", line: 20 },
        { name: "Text line", line: "30" },
        null,
        { name: "Rest", line: 40 },
      ],
    };
    expect(movesFromReply(reply, sixtyLines, 600).map((m) => m.name)).toEqual(["Intro", "Lunge", "Rest"]);
  });

  it("merges moves shorter than about 15 seconds", () => {
    const reply = { moves: [{ name: "Intro", line: 0 }, { name: "Blink", line: 6 }, { name: "Lunge", line: 7 }, { name: "Rest", line: 40 }] };
    expect(movesFromReply(reply, sixtyLines, 600).map((m) => m.name)).toEqual(["Intro", "Lunge", "Rest"]);
  });

  it("throws when the reply is unusable, so the caller can fall back", () => {
    expect(() => movesFromReply(null, sixtyLines, 600)).toThrow();
    expect(() => movesFromReply({ moves: "no" }, sixtyLines, 600)).toThrow();
    expect(() => movesFromReply({ moves: [] }, sixtyLines, 600)).toThrow();
    expect(() => movesFromReply({ moves: [{ name: "Only one", line: 0 }] }, sixtyLines, 600)).toThrow();
  });
});

describe("movesFromChapters", () => {
  it("turns three or more chapters into moves", () => {
    const chapters = [{ title: "Warm up", start: 0 }, { title: " Flow ", start: 120 }, { title: "Rest", start: 500 }];
    expect(movesFromChapters(chapters, 600)).toEqual([
      { name: "Warm up", start: 0, end: 120 },
      { name: "Flow", start: 120, end: 500 },
      { name: "Rest", start: 500, end: 600 },
    ]);
  });

  it("returns null for fewer than three chapters", () => {
    expect(movesFromChapters([], 600)).toBeNull();
    expect(movesFromChapters([{ title: "A", start: 0 }, { title: "B", start: 100 }], 600)).toBeNull();
  });

  it("sorts chapters and names an untitled one", () => {
    const chapters = [{ title: "Rest", start: 500 }, { title: "", start: 0 }, { title: "Flow", start: 120 }];
    expect(movesFromChapters(chapters, 600)?.map((m) => m.name)).toEqual(["Flow", "Flow", "Rest"]);
  });
});

describe("heuristic", () => {
  it("finds cue phrases as whole words only", () => {
    expect(findCue("and now step your right foot forward")).toEqual({ cue: "now", after: "step your right foot forward" });
    expect(findCue("Let’s come into downward dog.")?.cue).toBe("come into");
    expect(findCue("you know this one")).toBeNull();
    expect(findCue("[Music]")).toBeNull();
  });

  it("starts a move where a new pose is named, and names it after the pose", () => {
    const lines = captions([
      "welcome to class", // 0
      "let's begin in child's pose", // 10
      "breathe here", "relax the hips", "",
      "now come onto all fours for cat cow", // 50
      "inhale drop the belly", "exhale round", "", "",
      "tuck the toes and lift into downward dog", // 100
      "pedal the feet", "", "", "",
    ]);
    const moves = movesFromCaptions(lines, 150);
    expect(moves.map((m) => m.name)).toEqual(["Child's pose", "Cat-cow", "Downward dog"]);
    expect(moves.map((m) => m.start)).toEqual([0, 50, 100]);
    expect(moves[moves.length - 1].end).toBe(150);
  });

  it("never names a move 'Part N'", () => {
    const lines = captions(Array.from({ length: 120 }, (_, i) => (i % 7 === 0 ? "and breathe" : "nice and easy")));
    const names = movesFromCaptions(lines, 1200).map((m) => m.name);
    expect(names.length).toBeGreaterThan(1);
    for (const name of names) expect(name).not.toMatch(/part \d/i);
  });

  it("splits a long stretch with no pose into pieces named from their words", () => {
    const lines = captions(Array.from({ length: 60 }, () => "inhale slowly and exhale fully, breathe"));
    const moves = movesFromCaptions(lines, 600);
    expect(moves.length).toBeGreaterThan(2);
    expect(new Set(moves.map((m) => m.name))).toEqual(new Set(["Breathing"]));
  });

  it("names the same pose on each side, and keeps 'other side' as its own move", () => {
    const lines = captions([
      "step your right foot forward into a low lunge", "", "", "", "",
      "back to downward dog", "", "", "",
      "now the left foot forward into your low lunge", "", "", "", "",
      "switch sides", "", "", "", "", "",
    ]);
    const names = movesFromCaptions(lines, 200).map((m) => m.name);
    expect(names).toEqual(["Low lunge, right side", "Downward dog", "Low lunge, left side", "Low lunge, right side"]);
  });

  it("adds no side to a move that is not done per side", () => {
    const lines = captions([
      "stand in mountain pose, weight in the right foot", "", "", "", "",
      "fold forward into a forward fold", "", "", "",
      "back to mountain pose, now the left foot", "", "", "", "",
    ]);
    expect(movesFromCaptions(lines, 140).map((m) => m.name)).toEqual(["Mountain pose", "Forward fold", "Mountain pose"]);
  });

  it("folds a passing mention shorter than half a minute into the move before", () => {
    const lines = captions([
      "come into child's pose", "", "",
      "this helps before plank later", // 30: a passing mention, then...
      "now step into a low lunge", // 40
      "", "", "", "", "",
    ]);
    const names = movesFromCaptions(lines, 100).map((m) => m.name);
    expect(names).not.toContain("Plank");
    expect(names).toEqual(["Child's pose", "Low lunge"]);
  });

  it("gives the goodbye at the end its own 'Closing' part", () => {
    const lines = captions([
      "come into child's pose", "", "", "", "", "", "", "", "", "",
      "lie down in savasana", "", "", "", "", "", "",
      "thank you so much for practicing with me", "namaste", "",
    ]);
    const names = movesFromCaptions(lines, 200).map((m) => m.name);
    expect(names).toEqual(["Child's pose", "Savasana", "Closing"]);
  });

  it("returns an empty list when the video length is unknown or there are no captions", () => {
    expect(movesFromCaptions([], 0)).toEqual([]);
    expect(movesFromCaptions([], 600)).toEqual([]);
  });
});
