import { describe, expect, it } from "vitest";
import type { CaptionLine, Chapter } from "../../shared/types";
import { movesFromReply, buildPrompt } from "./ai-moves";
import { movesFromChapters } from "./chapters";
import { aiReplySchema } from "./content";
import { movesFromCaptions } from "./heuristic";
import { capMoveCount } from "./move-count";
import { kindFromAi, kindFromChapterTitle, markOpeningAndClosingTalk } from "./talk";
import { mergeShortMoves } from "./timing";

const kinds = (moves: Array<{ kind?: string }>): string[] => moves.map((m) => m.kind ?? "move");

describe("chapters route", () => {
  it("marks Intro, Sponsor and Outro chapters as talk and keeps the rest as moves", () => {
    const chapters: Chapter[] = [
      { title: "Intro", start: 0 },
      { title: "Cat cow", start: 60 },
      { title: "Sponsor: yoga mats", start: 180 },
      { title: "Downward dog", start: 240 },
      { title: "Outro", start: 500 },
    ];
    const moves = movesFromChapters(chapters, 560);
    expect(kinds(moves!)).toEqual(["talk", "move", "talk", "move", "talk"]);
    // Nothing is removed: every chapter is still a part.
    expect(moves!.map((m) => m.name)).toEqual(chapters.map((c) => c.title));
  });

  it("recognises welcome, ad break and thanks for watching", () => {
    expect(kindFromChapterTitle("Welcome!")).toBe("talk");
    expect(kindFromChapterTitle("Ad break")).toBe("talk");
    expect(kindFromChapterTitle("Thanks for watching ♥")).toBe("talk");
    expect(kindFromChapterTitle("Introduction")).toBe("talk");
  });

  it("never marks exercise as talk, even next to a talk word", () => {
    for (const title of ["Final relaxation", "Breathing", "Intro and warm-up", "Welcome breath", "Savasana", "Closing meditation"]) {
      expect(kindFromChapterTitle(title)).toBe("move");
    }
  });

  it("does not match talk words inside other words", () => {
    expect(kindFromChapterTitle("Shoulder adductors")).toBe("move");
    expect(kindFromChapterTitle("Headstand")).toBe("move");
  });

  it("keeps everything as moves if every chapter looked like talk", () => {
    const moves = movesFromChapters([{ title: "Intro", start: 0 }, { title: "Welcome", start: 60 }, { title: "Outro", start: 120 }], 200);
    expect(kinds(moves!)).toEqual(["move", "move", "move"]);
  });
});

describe("AI route", () => {
  const lines: CaptionLine[] = Array.from({ length: 60 }, (_, index) => ({ index, start: index * 10, text: `line ${index}` }));

  it("asks for a kind per move in the schema and the prompt", () => {
    const item = (aiReplySchema.properties.moves.items as { properties: Record<string, unknown>; required: string[] });
    expect(item.properties.kind).toEqual({ type: "string", enum: ["move", "talk"] });
    expect(item.required).toContain("kind");
    expect(buildPrompt({ videoId: "v", title: "t", duration: 600, captions: lines, chapters: [] }).system).toMatch(/"talk"/);
  });

  it("keeps the model's labels", () => {
    const reply = {
      moves: [
        { name: "Welcome", line: 0, kind: "talk" },
        { name: "Cat cow", line: 6, kind: "move" },
        { name: "Sponsor read", line: 20, kind: "talk" },
        { name: "Low lunge", line: 26, kind: "move" },
        { name: "Final rest", line: 45, kind: "move" },
        { name: "Like and subscribe", line: 55, kind: "talk" },
      ],
    };
    expect(kinds(movesFromReply(reply, lines, 600))).toEqual(["talk", "move", "talk", "move", "move", "talk"]);
  });

  it("treats a missing or odd label as a move", () => {
    const reply = { moves: [{ name: "A", line: 0 }, { name: "B", line: 10, kind: "chat" }, { name: "C", line: 30, kind: "talk" }] };
    expect(kinds(movesFromReply(reply, lines, 600))).toEqual(["move", "move", "talk"]);
  });

  it("overrules a talk label on a part named after exercise", () => {
    expect(kindFromAi("talk", "Final relaxation")).toBe("move");
    expect(kindFromAi("talk", "Breathing")).toBe("move");
    expect(kindFromAi("talk", "Welcome")).toBe("talk");
  });
});

describe("joining parts", () => {
  it("a short move merged into talk makes the joined part a move", () => {
    const result = mergeShortMoves([{ name: "Welcome", start: 0, kind: "talk" }, { name: "Squat", start: 60 }, { name: "Plank", start: 65 }], 200, 15);
    // "Squat" (5 s) is too short and joins "Welcome", so the joined part is a move: the squat is not hidden.
    expect(result).toEqual([{ name: "Welcome", start: 0 }, { name: "Plank", start: 65 }]);
    const intoTalk = mergeShortMoves([{ name: "Welcome", start: 0, kind: "talk" }, { name: "Squat", start: 60 }, { name: "Bye", start: 190, kind: "talk" }], 200, 15);
    // "Bye" (10 s) joins "Squat", which stays a move.
    expect(intoTalk).toEqual([{ name: "Welcome", start: 0, kind: "talk" }, { name: "Squat", start: 60 }]);
  });

  it("an over-split reply never joins talk with a move", () => {
    // 10 parts, cap 2: clearly over-split, so shortest neighbours are joined, but never across kinds.
    const starts = [
      { name: "Hi", start: 0, kind: "talk" as const },
      ...Array.from({ length: 8 }, (_, i) => ({ name: `M${i}`, start: 20 + i * 20 })),
      { name: "Bye", start: 180, kind: "talk" as const },
    ];
    const result = capMoveCount(starts, 200, 2);
    expect(kinds(result)).toEqual(["talk", "move", "talk"]);
  });
});

describe("rough-guess route", () => {
  /** Captions every 10 seconds. */
  const at = (texts: string[]): CaptionLine[] => texts.map((text, index) => ({ index, start: index * 10, text }));

  it("marks an obvious welcome and goodbye as talk", () => {
    const captions = at([
      "hi everyone and welcome back to my channel",
      "today is a short morning class",
      "grab some water and let's get going",
      "", "",
      "next come onto your hands and knees",
      "lift your hips up and back",
      "keep your arms long", "", "",
      "now step your right foot forward into a low lunge",
      "press into your feet", "", "",
      "now come down onto your back for a moment in savasana",
      "", "",
      "and that's it for today",
      "thanks so much for watching",
      "please subscribe and I'll see you next time",
    ]);
    const moves = movesFromCaptions(captions, 200);
    expect(kinds(moves)[0]).toBe("talk");
    expect(kinds(moves)[moves.length - 1]).toBe("talk");
    expect(kinds(moves).slice(1, -1).every((k) => k === "move")).toBe(true);
  });

  it("keeps a welcome that also guides a breath as a move", () => {
    const moves = [
      { name: "Start", start: 0, end: 60 },
      { name: "Cat cow", start: 60, end: 120 },
      { name: "Final relaxation", start: 120, end: 180 },
    ];
    const captions = at([
      "welcome everyone", "close your eyes", "take a deep breath in", "", "", "",
      "next hands and knees", "", "", "", "", "",
      "now lie down and relax", "let your body rest", "breathe slowly", "thanks for watching", "", "",
    ]);
    expect(kinds(markOpeningAndClosingTalk(moves, captions))).toEqual(["move", "move", "move"]);
  });

  it("marks nothing without a greeting or a goodbye, or with fewer than three parts", () => {
    const three = [
      { name: "A", start: 0, end: 30 },
      { name: "B", start: 30, end: 60 },
      { name: "C", start: 60, end: 90 },
    ];
    const chat = at(["so today is a nice day", "", "", "", "", "", "", "", ""]);
    expect(kinds(markOpeningAndClosingTalk(three, chat))).toEqual(["move", "move", "move"]);
    const greeting = at(["welcome everyone", "", "", "", "", "", "thanks for watching", "", ""]);
    expect(kinds(markOpeningAndClosingTalk(three.slice(0, 2), greeting))).toEqual(["move", "move"]);
  });
});
