import { describe, expect, it, vi } from "vitest";
import type { CaptionLine, VideoData } from "../../shared/types";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { movesFromChapters } from "./chapters";
import { cueStarts, evenChunks, findCue, movesFromCaptions, nameFromWords } from "./heuristic";
import { splitIntoMoves, type MovesDeps } from "./moves";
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
    expect(movesFromChapters(chapters, 600)?.map((m) => m.name)).toEqual(["Part 2", "Flow", "Rest"]);
  });
});

describe("heuristic", () => {
  it("finds cue phrases as whole words only", () => {
    expect(findCue("and now step your right foot forward")).toEqual({ cue: "now", after: "step your right foot forward" });
    expect(findCue("Let’s come into downward dog.")?.cue).toBe("come into");
    expect(findCue("you know this one")).toBeNull();
    expect(findCue("[Music]")).toBeNull();
  });

  it("names a move from the first few words, without filler", () => {
    expect(nameFromWords("we're going to step your right foot forward and breathe")).toBe("Step your right foot");
    expect(nameFromWords("")).toBe("");
  });

  it("splits on cues, keeps a minimum length, and names 'other side'", () => {
    const lines = captions([
      "welcome to class", // 0
      "now sit tall", // 10: too soon after the start
      "breathe in",
      "breathe out",
      "next come into downward dog", // 40
      "hold it here",
      "now lift a little higher", // 60: too soon after 40
      "good",
      "and switch sides", // 80
    ]);
    expect(cueStarts(lines)).toEqual([
      { name: "Start", start: 0 },
      { name: "Downward dog", start: 40 },
      { name: "Other side", start: 80 },
    ]);
  });

  it("takes the name from the next line when the cue ends the line", () => {
    const lines = captions(["hello", "a", "b", "and from here", "low lunge right foot forward"]);
    expect(cueStarts(lines)[1]).toEqual({ name: "Low lunge right foot", start: 30 });
  });

  it("uses cue moves when cues are frequent enough", () => {
    const lines = captions(["hi", "a", "b", "c", "next cat cow", "a", "b", "c", "now child's pose", "a", "b", "c"]);
    const moves = movesFromCaptions(lines, 120);
    expect(moves.map((m) => m.name)).toEqual(["Start", "Cat cow", "Child's pose"]);
    expect(moves[moves.length - 1].end).toBe(120);
  });

  it("falls back to even chunks of about 60 seconds when cues are too rare", () => {
    const moves = movesFromCaptions(captions(["hello", "breathe", "relax"]), 610);
    expect(moves).toHaveLength(10);
    expect(moves[0]).toEqual({ name: "Part 1", start: 0, end: 61 });
    expect(moves[9].end).toBe(610);
  });

  it("makes even chunks cover the whole video", () => {
    expect(evenChunks(150).map((m) => m.start)).toEqual([0, 50, 100]);
    expect(evenChunks(20)).toHaveLength(1);
  });

  it("returns an empty list when the video length is unknown", () => {
    expect(movesFromCaptions([], 0)).toEqual([]);
  });
});

describe("splitIntoMoves (AI mocked)", () => {
  const goodReply = { moves: [{ name: "Intro", line: 0 }, { name: "Flow", line: 12 }, { name: "Rest", line: 50 }] };
  const chapters = [{ title: "Warm up", start: 0 }, { title: "Flow", start: 120 }, { title: "Rest", start: 500 }];

  function deps(key: string | null, ask: MovesDeps["askForJson"]): MovesDeps {
    return { getApiKey: async () => key, askForJson: ask };
  }

  it("uses the AI when there is a key and captions", async () => {
    const ask = vi.fn(async () => goodReply);
    const result = await splitIntoMoves(video({ captions: sixtyLines, chapters }), deps("k", ask));
    expect(result.source).toBe("ai");
    expect(result.moves.map((m) => m.name)).toEqual(["Intro", "Flow", "Rest"]);
    expect(ask).toHaveBeenCalledOnce();
  });

  it("does not call the AI without a key, and uses chapters", async () => {
    const ask = vi.fn(async () => goodReply);
    const result = await splitIntoMoves(video({ captions: sixtyLines, chapters }), deps(null, ask));
    expect(result.source).toBe("chapters");
    expect(ask).not.toHaveBeenCalled();
  });

  it("does not call the AI when the video has no captions", async () => {
    const ask = vi.fn(async () => goodReply);
    const result = await splitIntoMoves(video({ chapters }), deps("k", ask));
    expect(result.source).toBe("chapters");
    expect(ask).not.toHaveBeenCalled();
  });

  it("falls through to chapters when the AI call fails", async () => {
    const ask = vi.fn(async () => {
      throw new Error("network down");
    });
    const result = await splitIntoMoves(video({ captions: sixtyLines, chapters }), deps("k", ask));
    expect(result.source).toBe("chapters");
    expect(result.aiFailed).toBe(true);
  });

  it("marks aiFailed only when the AI was really asked", async () => {
    const ask = vi.fn(async () => goodReply);
    expect((await splitIntoMoves(video({ captions: sixtyLines, chapters }), deps("k", ask))).aiFailed).toBeUndefined();
    expect((await splitIntoMoves(video({ captions: sixtyLines, chapters }), deps(null, ask))).aiFailed).toBeUndefined();
    expect((await splitIntoMoves(video({ chapters }), deps("k", ask))).aiFailed).toBeUndefined();
  });

  it("falls through to the rough guess when the AI reply is unusable and there are no chapters", async () => {
    const ask = vi.fn(async () => ({ moves: [{ name: "Ghost", line: 999 }] }));
    const result = await splitIntoMoves(video({ captions: sixtyLines }), deps("k", ask));
    expect(result.source).toBe("captions-heuristic");
    expect(result.aiFailed).toBe(true);
    expect(result.moves.length).toBeGreaterThan(1);
  });

  it("falls through when reading the key itself fails", async () => {
    const broken: MovesDeps = {
      getApiKey: async () => {
        throw new Error("storage unavailable");
      },
      askForJson: async () => goodReply,
    };
    const result = await splitIntoMoves(video({ captions: sixtyLines }), broken);
    expect(result.source).toBe("captions-heuristic");
  });
});
