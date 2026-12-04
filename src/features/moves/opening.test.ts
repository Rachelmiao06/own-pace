// Eval mode B (docs/evals/2026-12-03-error-analysis.md): the opening part is tagged Intro, on real openings, and a
// real first move never is.
import { describe, expect, it } from "vitest";
import type { CaptionLine, Chapter } from "../../shared/types";
import { markOpeningChapter, movesFromChapters } from "./chapters";
import { captionSamples, chapterSamples } from "./fixtures/languages";
import { openingCaptions, openingChapters } from "./fixtures/openings";
import { captionParts, movesFromCaptions } from "./heuristic";
import { hasTalk } from "./talk";

const firstTwo = (sample: { lines: CaptionLine[]; duration: number }) =>
  captionParts(sample.lines, sample.duration)
    .slice(0, 2)
    .map((part) => ({ name: part.name, start: part.start, kind: part.kind ?? "move" }));

describe("caption route: the opening part at 0:00", () => {
  it("tags Kassandra's welcome (0h7taISrO7c, was 'Flow') and keeps the first move", () => {
    expect(firstTwo(openingCaptions.kassandra)).toEqual([
      { name: "Welcome", start: 0, kind: "talk" },
      { name: "Inhale to reach the arms up", start: expect.closeTo(21, 0), kind: "move" },
    ]);
  });

  it("tags Move With Nicole's welcome (N2MRML-Dk2I, was 'Flow')", () => {
    const [opening, first] = firstTwo(openingCaptions.nicole);
    expect(opening).toEqual({ name: "Welcome", start: 0, kind: "talk" });
    expect(first.kind).toBe("move");
    expect(first.start).toBeCloseTo(21, 0);
  });

  it("tags the Baduanjin opening in Chinese (moYiLzcj89U, '开始'), keeps the name", () => {
    expect(firstTwo(openingCaptions.baduanjin)).toEqual([
      { name: "开始", start: 0, kind: "talk" },
      { name: "预备式", start: 19.5, kind: "move" },
    ]);
  });

  it("tags Boho Beautiful's app ad and welcome (hY_JKb4tQmM captions)", () => {
    const [opening] = firstTwo(openingCaptions.boho);
    expect(opening).toEqual({ name: "Welcome", start: 0, kind: "talk" });
  });

  it("leaves a video that starts with a named pose alone", () => {
    const lines: CaptionLine[] = Array.from({ length: 60 }, (_, index) => ({
      index,
      start: index * 10,
      text: ["come into child's pose", "now into downward dog", "step forward into low lunge", "lie down in savasana"][Math.floor(index / 15)],
    }));
    const moves = movesFromCaptions(lines, 600);
    expect(moves[0]).toMatchObject({ name: "Child's pose", start: 0 });
    expect(hasTalk(moves)).toBe(false);
  });

  it("leaves a long unnamed stretch at 0:00 a move (over two minutes may be real exercise)", () => {
    const lines: CaptionLine[] = [
      ...Array.from({ length: 15 }, (_, index) => ({ index, start: index * 10, text: "move your body and feel the music" })),
      { index: 15, start: 150, text: "come into downward dog" },
      { index: 16, start: 200, text: "step forward into low lunge" },
      { index: 17, start: 250, text: "now child's pose" },
    ];
    const [first] = captionParts(lines, 300);
    expect(first.start).toBe(0);
    expect(first.kind).toBeUndefined();
  });

  it("changes only the unnamed opening in the language samples", () => {
    const firstKinds = Object.values(captionSamples).map((sample) => {
      const [first] = captionParts(sample.lines, sample.duration);
      return `${sample.videoId} ${first.name}:${first.kind ?? "move"}`;
    });
    // The Korean and Japanese excerpts start with a few seconds before the first named pose: now the opening.
    expect(firstKinds).toEqual([
      "a376zRhSXXI Guerrero 1:move",
      "e01Lfv0CD6k Katze-Kuh:move",
      "MhXgVY8wlbE Début:move",
      "Wg8VnUkFkcM 시작:talk",
      "VdOwkFOCExg スタート:talk",
      "moYiLzcj89U 预备式:move",
    ]);
  });
});

describe("chapter route: the first chapter", () => {
  const kinds = (chapters: Chapter[], duration: number) =>
    (movesFromChapters(chapters, duration) ?? []).slice(0, 3).map((move) => `${move.name}:${move.kind ?? "move"}`);

  it("tags a channel bumper (hY_JKb4tQmM 'Bumper', 19 s)", () => {
    const { chapters, duration } = openingChapters.boho;
    expect(kinds(chapters, duration)).toEqual(["Bumper:talk", "Class Intro:talk", "Class Begins:move"]);
  });

  it("tags 'Workout Structure' (KzPj5l9R7Os, 99 s of explanation)", () => {
    const { chapters, duration } = openingChapters.fitnessBlender;
    expect(kinds(chapters, duration)).toEqual(["Workout Structure:talk", "Toe Touch Sweeps:move", "Squatting Torso Twist w/ Knee:move"]);
  });

  it("tags the title card (ZKG3fSS3688 'Killer HIIT CARDIO Workout', 20 s)", () => {
    const { chapters, duration } = openingChapters.tiffxdan;
    expect(kinds(chapters, duration)).toEqual(["Killer HIIT CARDIO Workout:talk", "Air Squats:move", "Static Lunge Jump Right:move"]);
  });

  it("never tags a real first move, however short", () => {
    for (const title of ["Child's pose", "Air Squats", "Jumping Jacks", "Warm-up", "Warm Up", "Breathing", "Calentamiento", "Aufwärmen", "热身", "워밍업", "Cat cow", "Sun salutation"]) {
      const starts = markOpeningChapter([
        { name: title, start: 0 },
        { name: "Next", start: 20 },
      ]);
      expect(starts[0].kind, title).toBeUndefined();
    }
  });

  it("keeps a long first chapter that names no move (over 60 s, or 120 s with a talk word)", () => {
    expect(markOpeningChapter([{ name: "Bumper", start: 0 }, { name: "Squats", start: 60 }])[0].kind).toBe("talk");
    expect(markOpeningChapter([{ name: "Morning vibes", start: 0 }, { name: "Squats", start: 60 }])[0].kind).toBeUndefined();
    expect(markOpeningChapter([{ name: "Workout Structure", start: 0 }, { name: "Squats", start: 130 }])[0].kind).toBeUndefined();
  });

  it("looks only at a first chapter at 0:00, and only the first", () => {
    expect(markOpeningChapter([{ name: "Bumper", start: 5 }, { name: "Squats", start: 20 }])[0].kind).toBeUndefined();
    const starts = markOpeningChapter([
      { name: "Squats", start: 0 },
      { name: "Bumper", start: 30 },
      { name: "Lunges", start: 40 },
    ]);
    expect(starts.map((s) => s.kind)).toEqual([undefined, undefined, undefined]);
  });

  it("changes only a short, unnamed first chapter in the language samples", () => {
    const firstKinds = Object.entries(chapterSamples).map(([key, sample]) => {
      const first = movesFromChapters(sample.chapters, sample.duration)?.[0];
      return `${key} ${first?.name}:${first?.kind ?? "move"}`;
    });
    expect(firstKinds).toEqual([
      // "Video introduction", 36 s: newly tagged.
      "VdOwkFOCExg 動画紹介:talk",
      "Z46Q04AfAWQ intro:talk",
      "_1vWvGfR0yc Warm Up.:move",
      "3qiBpMkaAMw Introduction and warm up:move",
      "BwKKhqZWkEQ Introduction:talk",
      "L_xrDAtykMI Introduction; aims of the routine and who's appropriate for:talk",
      "f3EiRou9p3o INTRO 인트로:talk",
      // "Stretching", 20 s: a move, unchanged.
      "-Lqg9xZU9CA 拉筋運動:move",
      "vNyJuQuuMC8 Introduction:talk",
      // "Workout introduction" is 229 s: too long to be sure, unchanged.
      "L0Ji6oTAovo Workout introduction:move",
      "5RlayY0zT-E Inicio:move",
    ]);
  });
});

describe("hasTalk", () => {
  it("is true only when a part is talk", () => {
    expect(hasTalk([{ kind: "talk" }, {}])).toBe(true);
    expect(hasTalk([{}, { kind: "move" }])).toBe(false);
    expect(hasTalk([])).toBe(false);
  });
});
