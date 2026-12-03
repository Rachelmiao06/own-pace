import { describe, expect, it } from "vitest";
import type { CaptionLine, VideoData } from "../../shared/types";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { movesFromChapters } from "./chapters";
import { captionParts, findCue, findTransition, movesFromCaptions } from "./heuristic";
import { refineChapters } from "./refine";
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
    const lines = captions(Array.from({ length: 60 }, (_, i) => (i % 10 === 0 ? ["come into child's pose", "now into downward dog", "step into a low lunge"][(i / 10) % 3] : "nice and easy")));
    const names = movesFromCaptions(lines, 600).map((m) => m.name);
    expect(names.length).toBeGreaterThan(1);
    for (const name of names) expect(name).not.toMatch(/part \d/i);
  });

  it("does not cut by the clock: a long stretch in one pose stays one part", () => {
    const lines = captions(["come into child's pose", ...Array.from({ length: 40 }, () => "breathe here, nice and easy"), "now step back to downward dog", "", "", ""]);
    const moves = movesFromCaptions(lines, 450);
    expect(moves.map((m) => m.name)).toEqual(["Child's pose", "Downward dog"]);
    expect(moves[0].end - moves[0].start).toBe(410);
  });

  it("shows no list at all when almost no pose is named (a film, a podcast)", () => {
    const chatter = captions(Array.from({ length: 300 }, (_, i) => (i % 9 === 0 ? "next we're going to talk about the weather" : "and so I said to him")));
    expect(movesFromCaptions(chatter, 3000)).toEqual([]);
    const breathing = captions(Array.from({ length: 60 }, () => "inhale slowly and exhale fully, breathe"));
    expect(movesFromCaptions(breathing, 600)).toEqual([]);
    // One pose word in a long video is not a class either.
    const film = captions(Array.from({ length: 300 }, (_, i) => (i === 40 ? "the child ran over the bridge" : "what do you mean")));
    expect(movesFromCaptions(film, 3000)).toEqual([]);
  });

  it("does not cut a video longer than three hours", () => {
    const lines = captions(["come into child's pose", "", "", "now into downward dog", "", "", "step into a low lunge"]);
    expect(movesFromCaptions(lines, 4 * 3600)).toEqual([]);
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

describe("announcements (issue #49)", () => {
  it("hears what comes next, and tells it from chat about the move", () => {
    expect(findTransition("nice job, next up is our side shuffle with the squat")).toMatchObject({ kind: "praise", at: 0, instruction: "Side shuffle with the squat" });
    expect(findTransition("We're gonna roll our head in one direction, big circle")).toMatchObject({ kind: "announce", instruction: "Roll your head in one direction" });
    expect(findTransition("exercise number three is some burpees")?.kind).toBe("plain");
    expect(findTransition("that was circuit one, we have a 30 second rest")?.kind).toBe("rest");
    expect(findTransition("good, now the other side")?.kind).toBe("side");
    expect(findTransition("we're going to feel this in the hips")).toBeNull();
    expect(findTransition("you're gonna love the next video")).toBeNull();
    expect(findTransition("breathe in and out")).toBeNull();
  });

  it("makes a name from the teacher's words only when it says what to do", () => {
    expect(findTransition("you're going to hook your arms behind your knees and press")?.instruction).toBe("Hook your arms behind your knees");
    // A place, a number or one lone word is not a name.
    expect(findTransition("let's begin at the top of the mat")?.instruction).toBeUndefined();
    expect(findTransition("we're going to do 20 seconds of this")?.instruction).toBeUndefined();
    expect(findTransition("let's switch")?.instruction).toBeUndefined();
  });

  it("starts a part on an announcement even when no known pose is named", () => {
    const lines = captions([
      "come into child's pose", "", "", "",
      "good, next we're going to reach side to side", "", "", "", // 40
      "nice job, you're going to hook your arms behind your knees", "", "", "", // 80
      "now step back to downward dog", "", "", // 120
    ]);
    const moves = movesFromCaptions(lines, 150);
    expect(moves.map((m) => m.name)).toEqual(["Child's pose", "Side stretch", "Hook your arms behind your knees", "Downward dog"]);
    // "good, next…": the cut sits on "next", a second into the line.
    expect(moves.map((m) => Math.floor(m.start / 10) * 10)).toEqual([0, 40, 80, 120]);
  });

  it("joins a part nobody can name to the one before, instead of calling it Flow", () => {
    const lines = captions([
      "come into child's pose", "", "", "",
      "nice job", "keep going", "", "", // an announcement with nothing to name
      "now step back to downward dog", "", "", "",
    ]);
    expect(movesFromCaptions(lines, 120).map((m) => m.name)).toEqual(["Child's pose", "Downward dog"]);
  });

  it("names a rest between intervals", () => {
    const lines = captions([
      "starting off with some jumping jacks", "", "", "",
      "nice job, 30 second rest, that was circuit one", "", "",
      "next up burpees, here we go", "", "", "",
    ]);
    expect(movesFromCaptions(lines, 110).map((m) => m.name)).toEqual(["Jumping jacks", "Rest", "Burpees"]);
  });

  it("starts a move where the teacher announces it during the break, so its explanation goes with it", () => {
    // Rachel, 2026-12-03. A short break: the break and the announcement are the start of Burpees, not the end of
    // Jumping jacks. A real rest (the test above) stays a part and Burpees starts at "next up".
    const lines = captions([
      "starting off with some jumping jacks", "", "", "",
      "nice job, take a quick break", // 40
      "next up burpees, chest to the floor and jump", "here we go", "", "", "",
    ]);
    const moves = movesFromCaptions(lines, 100);
    expect(moves.map((m) => m.name)).toEqual(["Jumping jacks", "Burpees"]);
    expect(Math.floor(moves[1].start / 10) * 10).toBe(40);
    const real = movesFromCaptions(captions(["starting off with some jumping jacks", "", "", "", "nice job, 30 second rest, that was circuit one", "", "", "next up burpees, here we go", "", "", ""]), 110);
    expect(real.map((m) => [m.name, Math.floor(m.start / 10) * 10])).toEqual([["Jumping jacks", 0], ["Rest", 40], ["Burpees", 70]]);
  });
});

describe("names (issue #49)", () => {
  it("names a part after the first pose at its cut, not the one mentioned most", () => {
    const lines = captions([
      "come onto all fours and go right into cat cow", "drop the belly", "round the spine", "",
      "in a moment we will peel up to downward dog, downward dog is next, downward dog",
      "", "",
    ]);
    // Downward dog is said three times and gets its own part; the first part is still Cat-cow.
    expect(movesFromCaptions(lines, 70).map((m) => m.name)[0]).toBe("Cat-cow");
  });

  it("finds a pose name broken over the end of a caption line", () => {
    const lines = captions(["hello everyone welcome back", "today is a quick one", "our first exercise is jumping", "jacks out and in", "", "", "next up burpees", "", "", ""]);
    expect(movesFromCaptions(lines, 100).map((m) => m.name)).toEqual(["Welcome", "Jumping jacks", "Burpees"]);
  });
});

describe("talk at the ends (issue #49)", () => {
  it("ends the welcome at the first line that guides a move, however the class is described", () => {
    const lines = captions([
      "hey guys welcome back", // 0
      "today i want to share a quick five minute stretching routine", // 10: 'stretching' is chat here
      "you don't need any equipment for this workout", // 20
      "all right we're first going to roll our head in one direction", // 30
      "", "", "",
      "good, next we're going to reach side to side", "", "", "",
    ]);
    const moves = movesFromCaptions(lines, 110);
    expect(moves[0]).toMatchObject({ name: "Welcome", kind: "talk", start: 0 });
    expect(moves[1].name).toBe("Neck rolls");
    expect(moves[1].start).toBeGreaterThanOrEqual(30);
    expect(moves[1].start).toBeLessThan(35);
  });

  it("starts the closing at the first goodbye line and marks it talk", () => {
    const lines = captions([
      "come into child's pose", "", "", "", "", "",
      "now step back to downward dog", "", "", "", "", "", "", "", "", "",
      "and that is it guys i hope you enjoyed this quick little stretch routine", // 160
      "make sure to give it a thumbs up", "subscribe and i'll see you very soon", "",
    ]);
    const moves = movesFromCaptions(lines, 200);
    expect(moves[moves.length - 1]).toMatchObject({ name: "Closing", kind: "talk", start: 160 });
  });

  it("still calls a long goodbye talk when one body word strays into it", () => {
    const lines = captions([
      "come into child's pose", "", "", "", "", "",
      "now step back to downward dog", "", "", "", "", "", "", "", "", "",
      "and that is it guys i hope you enjoyed this one", // 160
      "perfect if you don't have time to sit down and stretch every day",
      "make sure you subscribe", "and i'll see you very soon bye",
    ]);
    const moves = movesFromCaptions(lines, 200);
    expect(moves[moves.length - 1]).toMatchObject({ name: "Closing", kind: "talk" });
  });

  it("keeps a closing that still guides the breath as a move", () => {
    const lines = captions([
      "come into child's pose", "", "", "", "", "",
      "now step back to downward dog", "", "", "", "", "", "", "", "", "",
      "thank you so much for practicing", "take one last deep breath in", "namaste", "",
    ]);
    const moves = movesFromCaptions(lines, 200);
    expect(moves[moves.length - 1]).toMatchObject({ name: "Closing" });
    expect(moves[moves.length - 1].kind).toBeUndefined();
  });
});

describe("cuts on time (issue #49)", () => {
  it("moves a cut back to the sentence that leads into the move", () => {
    const lines: CaptionLine[] = [
      { index: 0, start: 0, text: "come into child's pose" },
      { index: 1, start: 60, text: "Then step the right toes back and lower the knee." },
      { index: 2, start: 66, text: "Really send your heart forward in your low lunge." },
      { index: 3, start: 120, text: "breathe" },
    ];
    expect(movesFromCaptions(lines, 150).map((m) => [m.name, m.start])).toEqual([["Child's pose", 0], ["Low lunge", 60]]);
  });

  it("places a cue inside a long caption line, not at the line's start", () => {
    const lines: CaptionLine[] = [
      { index: 0, start: 0, text: "starting off with some jumping jacks here we go" },
      // The announcement is in the second half of a ten-second line.
      { index: 1, start: 40, text: "keep going keep going three two one and nice job next up burpees" },
      { index: 2, start: 50, text: "here we go" },
      { index: 3, start: 90, text: "keep it up" },
    ];
    const moves = movesFromCaptions(lines, 120);
    expect(moves.map((m) => m.name)).toEqual(["Jumping jacks", "Burpees"]);
    expect(moves[1].start).toBeGreaterThan(44);
    expect(moves[1].start).toBeLessThan(50);
  });
});

describe("chapters cut again with the captions (issue #49)", () => {
  /** A 6-minute HIIT video: three chapters, the middle one 4 minutes with four exercises in it. */
  const lines = captions([
    "hello everyone welcome back", "today is a quick one", "", // 0-30 chat
    "starting off with some jumping jacks", "", "", "", "", "", // 30
    "nice job, next up burpees", "", "", "", "", "", // 90
    "good, we're going to reach side to side", "", "", "", "", "", // 150
    "nice job, you're going to keep moving", "", "", "", "", "", // 210: nothing to name
    "now mountain climbers, here we go", "", "", "", "", "", // 270
    "great job everyone, that is it, thanks for watching", "", "", // 330
  ]);
  const chapterMoves = movesFromChapters(
    [{ title: "Introduction", start: 0 }, { title: "Circuit one", start: 30 }, { title: "Final burnout", start: 270 }, { title: "Outro", start: 330 }],
    360,
  );

  it("cuts a long chapter where the captions start a named part, and keeps short and talk chapters", () => {
    const moves = refineChapters(chapterMoves ?? [], captionParts(lines, 360), 360);
    expect(moves.map((m) => [m.name, Math.floor(m.start / 10) * 10])).toEqual([
      ["Introduction", 0],
      ["Jumping jacks", 30],
      ["Burpees", 90],
      ["Side stretch", 150],
      ["Final burnout", 270],
      ["Outro", 330],
    ]);
    expect(moves[0].kind).toBe("talk");
    expect(moves[moves.length - 1].kind).toBe("talk");
  });

  it("keeps the chapter's title for the start of a chapter the captions cannot name", () => {
    const quiet = captions(["hello everyone welcome back", "", "", "here we go", "", "", "", "", "", "", "", "", "now mountain climbers", "", "", "", "", "", "next up burpees", "", "", "", "", ""]);
    const chaptered = movesFromChapters([{ title: "Intro", start: 0 }, { title: "Lower body workout", start: 30 }, { title: "Outro", start: 230 }], 240) ?? [];
    expect(refineChapters(chaptered, captionParts(quiet, 240), 240).map((m) => m.name)).toEqual(["Intro", "Lower body workout", "Mountain climbers", "Burpees", "Outro"]);
  });

  it("leaves the chapters alone when the captions are no use", () => {
    const chatter = captions(Array.from({ length: 36 }, () => "and so I said to him"));
    expect(refineChapters(chapterMoves ?? [], captionParts(chatter, 360), 360)).toEqual(chapterMoves);
    expect(refineChapters(chapterMoves ?? [], [], 360)).toEqual(chapterMoves);
  });
});
