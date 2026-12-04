import { describe, expect, it } from "vitest";
import { chapterDoubt, genericTitle, movesFromChapters, tooLongPart } from "./chapters";
import { captionSamples, chapterSamples } from "./fixtures/languages";
import { captionParts, movesFromCaptions } from "./heuristic";
import { captionLanguage } from "./language";
import { fineChapters } from "./moves";

const names = (lang: string): string[] => {
  const s = captionSamples[lang];
  return movesFromCaptions(s.lines, s.duration).map((m) => m.name);
};

describe("captionLanguage (real captions)", () => {
  it.each(["es", "de", "fr", "ko", "ja", "zh"])("tells %s", (lang) => {
    expect(captionLanguage(captionSamples[lang].lines)).toBe(lang);
  });

  it("keeps English captions English, so the English cut is unchanged", () => {
    const english = [
      "Welcome back to the channel, today we have a twenty minute stretch.",
      "Start in a comfortable seat and take a deep breath in.",
      "Now come onto your hands and knees for cat cow.",
      "From here we're going to step back to downward dog.",
      "Bend your knees and walk your hands to your feet.",
    ].map((text, index) => ({ index, start: index * 10, text }));
    expect(captionLanguage(english)).toBe("en");
  });

  it("says English when there is nothing to tell from", () => {
    expect(captionLanguage([])).toBe("en");
    expect(captionLanguage([{ index: 0, start: 0, text: "[Music]" }])).toBe("en");
  });
});

describe("the caption cut in other languages (real captions)", () => {
  it("Spanish: warriors, triangle and both sides of the tree, in Spanish", () => {
    expect(names("es")).toEqual(["Guerrero 1", "Guerrero 2", "Triángulo", "Guerrero 1", "Guerrero 2", "Árbol", "Árbol, otro lado"]);
  });

  it("German: the vinyasa and the standing poses, in German", () => {
    const got = names("de");
    expect(got.slice(0, 4)).toEqual(["Katze-Kuh", "Herabschauender Hund", "Seitstütz", "Planke"]);
    expect(got).toContain("Krieger 2");
    expect(got).toContain("Dreieck");
    expect(got).toContain("Halbmond");
  });

  it("French: child's pose, downward dog, lunge, warrior", () => {
    expect(names("fr")).toEqual(["Début", "Posture de l'enfant", "Chien tête en bas", "Fente", "Guerrier"]);
  });

  it("Korean: the twist on both sides, then butterfly and child's pose", () => {
    expect(names("ko")).toEqual(["시작", "트위스트", "트위스트 (반대쪽)", "나비 자세", "아기 자세"]);
  });

  it("Japanese: katakana names keep their voicing marks (プランク)", () => {
    expect(names("ja")).toEqual(["スタート", "ダウンドッグ", "ねじり", "プランク"]);
  });

  it("Chinese: each Baduanjin form is its own part, named as the teacher says it", () => {
    expect(names("zh")).toEqual(["预备式", "两手托天理三焦", "左右开弓似射雕", "调理脾胃须单举", "五劳七伤往后瞧", "摇头摆尾去心火"]);
  });

  it("gives parts the rest of the cut understands (named after poses, so goodEnough passes)", () => {
    for (const lang of ["es", "de", "fr", "ko", "ja", "zh"]) {
      const s = captionSamples[lang];
      const parts = captionParts(s.lines, s.duration);
      expect(parts.filter((p) => p.source === "pose").length, lang).toBeGreaterThanOrEqual(2);
      expect(parts.every((p, i) => i === 0 || p.start > parts[i - 1].start), lang).toBe(true);
    }
  });

  it("joins starts closer together than 20 s and never cuts by the clock", () => {
    const s = captionSamples.de;
    const moves = movesFromCaptions(s.lines, s.duration);
    for (let i = 1; i < moves.length; i += 1) expect(moves[i].start - moves[i - 1].start).toBeGreaterThanOrEqual(20);
  });

  it("calls a rest by the language's word, and the goodbye talk", () => {
    const lines = [
      { index: 0, start: 0, text: "hola y bienvenidos a esta clase" },
      { index: 1, start: 20, text: "empezamos en cuatro patas y hacemos el gato y la vaca" },
      { index: 2, start: 80, text: "ahora descansamos un momento" },
      { index: 3, start: 120, text: "subimos al perro boca abajo" },
      { index: 4, start: 200, text: "bajamos a la postura del niño" },
      { index: 5, start: 280, text: "muchas gracias por practicar conmigo nos vemos" },
    ];
    const moves = movesFromCaptions(lines, 300);
    expect(moves.map((m) => [m.name, m.kind ?? "move"])).toEqual([
      ["Bienvenida", "talk"],
      ["Gato-vaca", "move"],
      ["Descanso", "move"],
      ["Perro boca abajo", "move"],
      ["Postura del niño", "move"],
      ["Despedida", "talk"],
    ]);
  });
});

describe("chapter checks (real chapters)", () => {
  const doubt = (id: string): string | null => chapterDoubt(chapterSamples[id].chapters, chapterSamples[id].duration);

  it.each([
    ["VdOwkFOCExg", "動画紹介 / レッスン / レッスン解説 / 告知"],
    ["Z46Q04AfAWQ", "intro / warm up / main workout / cool down"],
    ["_1vWvGfR0yc", "Warm Up / Workout (27 min) / Cool Down"],
    ["3qiBpMkaAMw", "Introduction and warm up / Circuit one / Intermission / Circuit two / Cool down"],
    ["BwKKhqZWkEQ", "Introduction / Warm-up / Standing HIIT Workout / Cool down"],
  ])("does not use %s (%s)", (id) => {
    expect(doubt(id)).not.toBeNull();
    expect(fineChapters(chapterSamples[id].chapters, chapterSamples[id].duration)).toBe(false);
  });

  it.each([
    ["L_xrDAtykMI", "creator chapters, one per move"],
    ["f3EiRou9p3o", "25 bilingual Korean chapters"],
    ["-Lqg9xZU9CA", "25 bilingual Chinese chapters"],
    ["vNyJuQuuMC8", "YouTube's 12 automatic chapters"],
    ["L0Ji6oTAovo", "6 coarse automatic chapters the captions split"],
    ["5RlayY0zT-E", "8 Spanish automatic chapters"],
  ])("keeps %s (%s)", (id) => {
    expect(doubt(id)).toBeNull();
  });

  it("says why in plain words, never with a chapter title", () => {
    expect(doubt("_1vWvGfR0yc")).toMatch(/^two chapters cover \d+% of the video$/);
    const generic = chapterDoubt(
      [
        { title: "Intro", start: 0 },
        { title: "Warm up", start: 30 },
        { title: "Round 1", start: 300 },
        { title: "Round 2", start: 600 },
        { title: "Round 3", start: 900 },
        { title: "Cool down", start: 1200 },
      ],
      1500,
    );
    expect(generic).toBe("only 0 of 6 chapter titles name a move");
  });

  it("keeps fine chapters whatever their titles: 'Exercise 1, Exercise 2…' every 50 s are moves", () => {
    const chapters = Array.from({ length: 12 }, (_, i) => ({ title: `Exercise ${i + 1}`, start: i * 50 }));
    expect(chapterDoubt(chapters, 600)).toBeNull();
  });

  it("keeps a long named hold: 'Sleeping Swan 3 minutes each side' (10 min) in a silent yin class", () => {
    const yin = [
      { title: "Welcome to Loving Silence Yin Yoga", start: 0 },
      { title: "Class Begins in Constructive Rest for 2 minutes", start: 32 },
      { title: "Supported Fish 3 minutes", start: 171 },
      { title: "Sleeping Swan 3 minutes each side", start: 505 },
      { title: "Reclined Twist 2.5 minutes each side", start: 1100 },
      { title: "Dragon Pose 2.5 minutes each side", start: 1507 },
      { title: "Caterpillar Pose 2 minutes", start: 2020 },
      { title: "Corpse Pose 2 minutes", start: 2155 },
    ];
    expect(chapterDoubt(yin, 2321)).toBeNull();
    expect(tooLongPart(movesFromChapters(yin, 2321) ?? [])).toBeNull();
  });

  it("keeps a dance tutorial's 'Part 1 Explanation / Part 1 Practice' chapters", () => {
    const parts = [0, 191, 235, 371, 415, 587, 631, 775].map((start, i) => ({ title: `Part ${Math.floor(i / 2) + 1} ${i % 2 ? "Practice" : "Explanation"}`, start }));
    expect(chapterDoubt(parts, 819)).toBeNull();
  });

  it("keeps long holds: three 5-minute yin poses are moves", () => {
    const chapters = [
      { title: "Butterfly", start: 0 },
      { title: "Dragon", start: 300 },
      { title: "Sphinx", start: 600 },
    ];
    expect(chapterDoubt(chapters, 900)).toBeNull();
  });

  it("genericTitle: only titles that say where in the class you are", () => {
    for (const title of ["Intro", "Warm-up", "Main Workout", "Circuit one", "Cool down and conclusion", "Round 2", "レッスン解説", "热身", "Calentamiento", "Aufwärmen", "Échauffement", "본운동"]) {
      expect(genericTitle(title), title).toBe(true);
    }
    for (const title of ["Child Pose", "SQUAT TWIST 스쿼트 트위스트", "左側腰伸展 Side Stretch-L", "Downward dog", "Postura del niño"]) {
      expect(genericTitle(title), title).toBe(false);
    }
  });

  it("tooLongPart: one part much longer than the rest, after the captions had their go", () => {
    const s = chapterSamples._1vWvGfR0yc;
    const moves = movesFromChapters(s.chapters, s.duration);
    expect(moves).not.toBeNull();
    expect(tooLongPart(moves ?? [])).toMatch(/^one part is \d+ min, the others about \d+ s$/);
    const fine = movesFromChapters(chapterSamples.L_xrDAtykMI.chapters, chapterSamples.L_xrDAtykMI.duration);
    expect(tooLongPart(fine ?? [])).toBeNull();
  });
});

describe("readableScript (issue 111)", () => {
  const lines = (texts: string[]) => texts.map((text, index) => ({ index, start: index * 5, text }));
  it("Latin, Japanese, Korean and Chinese captions are readable; Hindi, Thai and Russian are not", async () => {
    const { readableScript } = await import("./language");
    expect(readableScript(lines(["Breathe in and lift your arms up", "Now step back into downward dog"]))).toBe(true);
    expect(readableScript(lines(["はい、それでは始めていきましょう。両手を上に", "息を吸いながら"]))).toBe(true);
    expect(readableScript(lines(["천천히 워밍업입니다 천천히 삼십초", "다음 동작입니다"]))).toBe(true);
    expect(readableScript(lines(["अब अपने हाथों को ऊपर उठाइए और गहरी सांस लीजिए", "धीरे धीरे नीचे आइए"]))).toBe(false);
    expect(readableScript(lines(["หายใจเข้าลึกๆ แล้วยกแขนขึ้น", "ค่อยๆ ลดแขนลง"]))).toBe(false);
    expect(readableScript(lines(["Сделайте глубокий вдох и поднимите руки", "Медленно опустите"]))).toBe(false);
    expect(readableScript(lines(["[Music]"]))).toBe(true);
  });
});
