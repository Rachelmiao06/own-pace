import { afterEach, describe, expect, it, vi } from "vitest";
import type { Move } from "../../shared/types";
import { createVersion, duplicateStep, moveStep, playOrder, removeMove, setRounds, setSpeed } from "./engine";
import { loadVersion, resetVersion, saveVersion } from "./storage";

const moves: Move[] = [
  { name: "Cat cow", start: 10, end: 40 },
  { name: "Downward dog", start: 40, end: 70 },
  { name: "Child's pose", start: 70, end: 100 },
];
const KEY = "ownPace.version.vid1";

afterEach(() => vi.unstubAllGlobals());

/** A stand-in for chrome.storage.local backed by a plain object. Values are copied, as Chrome does. */
function stubStorage(initial: Record<string, unknown> = {}): Record<string, unknown> {
  const data: Record<string, unknown> = structuredClone(initial);
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => (key in data ? { [key]: structuredClone(data[key]) } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(data, structuredClone(items)),
        remove: async (key: string) => void delete data[key],
      },
    },
  });
  return data;
}

// Cat cow removed, Downward dog copied (copy at 1.25), then the copy moved first.
const edited = () =>
  moveStep(setSpeed(duplicateStep(removeMove(createVersion("vid1", moves), 0), 1), 2, 1.25), 2, 0);

describe("save and load", () => {
  it("gives the plain cut when nothing is saved", async () => {
    stubStorage();
    const result = await loadVersion("vid1", moves);
    expect(result).toEqual({ version: createVersion("vid1", moves), dropped: [], added: [], fromSaved: false });
  });

  it("reads back exactly what was saved", async () => {
    const data = stubStorage();
    await saveVersion(edited());
    expect(Object.keys(data)).toEqual([KEY]);
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(true);
    expect(result.version).toEqual(edited());
    expect(result.dropped).toEqual([]);
    expect(result.added).toEqual([]);
  });

  it("keeps each video's version apart", async () => {
    stubStorage();
    await saveVersion(edited());
    expect((await loadVersion("other", moves)).fromSaved).toBe(false);
  });

  it("saving again replaces the earlier version", async () => {
    stubStorage();
    await saveVersion(edited());
    await saveVersion(createVersion("vid1", moves));
    expect((await loadVersion("vid1", moves)).version).toEqual(createVersion("vid1", moves));
  });
});

describe("reset", () => {
  it("forgets the saved version and returns the plain cut", async () => {
    const data = stubStorage();
    await saveVersion(edited());
    expect(await resetVersion("vid1", moves)).toEqual(createVersion("vid1", moves));
    expect(data).toEqual({});
    expect((await loadVersion("vid1", moves)).fromSaved).toBe(false);
  });
});

describe("a move list that changed after saving", () => {
  it("keeps what still matches and reports what was dropped and added", async () => {
    stubStorage();
    await saveVersion(duplicateStep(setSpeed(createVersion("vid1", moves), 2, 0.75), 1));
    const newCut: Move[] = [moves[0], { name: "Plank", start: 40, end: 60 }, moves[2]];
    const result = await loadVersion("vid1", newCut);
    expect(result.fromSaved).toBe(true);
    expect(result.dropped).toEqual([
      { id: "s1", move: moves[1], removed: false, speed: 1, copyOf: null },
      { id: "s3", move: moves[1], removed: false, speed: 1, copyOf: "s1" },
    ]);
    expect(result.added).toEqual([newCut[1]]);
    expect(result.version.steps.map((s) => `${s.id} ${s.move.name}@${s.speed}`)).toEqual([
      "s0 Cat cow@1",
      "s4 Plank@1",
      "s2 Child's pose@0.75",
    ]);
  });
});

describe("old saved data with a repeat count (format 1)", () => {
  it("loads a repeat of N as the move plus N - 1 copies in a row, keeping speed and removed", async () => {
    stubStorage({
      [KEY]: {
        format: 1,
        videoId: "vid1",
        steps: [
          { move: moves[2], removed: false, repeat: 3, speed: 0.75 },
          { move: moves[0], removed: true, repeat: 2, speed: 1 },
          { move: moves[1], removed: false, repeat: 1, speed: 1.25 },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(true);
    expect(result.dropped).toEqual([]);
    expect(result.added).toEqual([]);
    expect(result.version.format).toBe(2);
    expect(result.version.steps).toEqual([
      { id: "s0", move: moves[2], removed: false, speed: 0.75, copyOf: null },
      { id: "s1", move: moves[2], removed: false, speed: 0.75, copyOf: "s0" },
      { id: "s2", move: moves[2], removed: false, speed: 0.75, copyOf: "s0" },
      { id: "s3", move: moves[0], removed: true, speed: 1, copyOf: null },
      { id: "s4", move: moves[0], removed: true, speed: 1, copyOf: "s3" },
      { id: "s5", move: moves[1], removed: false, speed: 1.25, copyOf: null },
    ]);
  });

  it("reads a bad or missing repeat as once, and a huge one as at most three times", async () => {
    stubStorage({
      [KEY]: {
        format: 1,
        videoId: "vid1",
        steps: [
          { move: moves[0], repeat: 0 },
          { move: moves[1], repeat: "2" },
          { move: moves[2], repeat: 1e9, speed: 7 },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.version.steps.map((s) => `${s.move.name}@${s.speed}`)).toEqual([
      "Cat cow@1",
      "Downward dog@1",
      "Child's pose@1.5",
      "Child's pose@1.5",
      "Child's pose@1.5",
    ]);
  });

  it("is saved back in the new format", async () => {
    const data = stubStorage({
      [KEY]: { format: 1, videoId: "vid1", steps: [{ move: moves[0], removed: false, repeat: 2, speed: 1 }] },
    });
    await saveVersion((await loadVersion("vid1", moves)).version);
    expect((data[KEY] as { format: number }).format).toBe(2);
    expect((await loadVersion("vid1", moves)).version.steps.map((s) => s.copyOf)).toEqual([null, "s0", null, null]);
  });
});

describe("unreadable saved data never crashes", () => {
  it.each([
    ["a string", "hello"],
    ["null", null],
    ["another format", { format: 99, videoId: "vid1", steps: [] }],
    ["no step list", { format: 2, videoId: "vid1" }],
    ["an old format with no step list", { format: 1, videoId: "vid1" }],
  ])("ignores %s and gives the plain cut with a note", async (_label, value) => {
    stubStorage({ [KEY]: value });
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(false);
    expect(result.version).toEqual(createVersion("vid1", moves));
    expect(result.problem).toBeTypeOf("string");
  });

  it("skips broken steps, clamps a speed out of range and falls back to defaults for values that are not allowed", async () => {
    stubStorage({
      [KEY]: {
        format: 2,
        videoId: "vid1",
        steps: [
          { id: "s0", move: moves[0], removed: true, speed: 3, copyOf: null },
          { id: "s1", move: { name: "Downward dog", start: "40", end: 70 } },
          "junk",
          { id: "s2", move: moves[2], removed: false, speed: 1.25, copyOf: null },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(true);
    expect(result.version.steps).toEqual([
      { id: "s0", move: moves[0], removed: true, speed: 1.5, copyOf: null },
      { id: "s3", move: moves[1], removed: false, speed: 1, copyOf: null },
      { id: "s2", move: moves[2], removed: false, speed: 1.25, copyOf: null },
    ]);
    expect(result.added).toEqual([moves[1]]);
  });

  it("gives missing or repeated ids new ones, and makes a copy of a missing original a move of its own", async () => {
    stubStorage({
      [KEY]: {
        format: 2,
        videoId: "vid1",
        steps: [
          { id: "s0", move: moves[0], speed: 1, copyOf: null },
          { id: "s0", move: moves[0], speed: 1.25, copyOf: "s0" },
          { move: moves[1], speed: 1, copyOf: null },
          { id: "s7", move: moves[2], speed: 1, copyOf: "s9" },
          { id: 5, move: moves[1], speed: 1, copyOf: 42 },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.version.steps.map((s) => `${s.id}<${s.copyOf} ${s.move.name}`)).toEqual([
      "s0<null Cat cow",
      "s8<s0 Cat cow",
      "s9<null Downward dog",
      "s7<null Child's pose",
    ]);
    // The second Downward dog is a move of its own with nothing in the cut left for it.
    expect(result.dropped.map((s) => s.id)).toEqual(["s10"]);
    expect(new Set(result.version.steps.map((s) => s.id)).size).toBe(4);
  });

  it("gives the plain cut when chrome.storage itself fails", async () => {
    vi.stubGlobal("chrome", {
      storage: { local: { get: async () => Promise.reject(new Error("quota")) } },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(false);
    expect(result.problem).toContain("quota");
  });
});

describe("speed from the slider", () => {
  it("loads the old three speeds (0.75, 1, 1.25) unchanged", async () => {
    stubStorage({
      [KEY]: {
        format: 2,
        videoId: "vid1",
        steps: [
          { id: "s0", move: moves[0], removed: false, speed: 0.75, copyOf: null },
          { id: "s1", move: moves[1], removed: false, speed: 1, copyOf: null },
          { id: "s2", move: moves[2], removed: false, speed: 1.25, copyOf: null },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.version.steps.map((s) => s.speed)).toEqual([0.75, 1, 1.25]);
  });

  it("saves and loads any speed in the range", async () => {
    stubStorage();
    let version = setSpeed(createVersion("vid1", moves), 0, 0.85);
    version = setSpeed(version, 1, 0.5);
    version = setSpeed(version, 2, 1.45);
    await saveVersion(version);
    const result = await loadVersion("vid1", moves);
    expect(result.version).toEqual(version);
  });

  it("clamps a saved speed outside the range, rounds an off-step one, and reads a non-number as 1", async () => {
    stubStorage({
      [KEY]: {
        format: 2,
        videoId: "vid1",
        steps: [
          { id: "s0", move: moves[0], removed: false, speed: 0.2, copyOf: null },
          { id: "s1", move: moves[1], removed: false, speed: 0.87, copyOf: null },
          { id: "s2", move: moves[2], removed: false, speed: "fast", copyOf: null },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.version.steps.map((s) => s.speed)).toEqual([0.5, 0.85, 1]);
  });
});

describe("saved preference", () => {
  it("reads it as it was saved (not checked against a cut), or null when there is none or it is broken", async () => {
    const { loadSaved } = await import("./storage");
    const data = stubStorage();
    expect(await loadSaved("vid1")).toBeNull();
    await saveVersion(edited());
    expect(await loadSaved("vid1")).toEqual(edited());
    data[KEY] = { format: 9, steps: [] };
    expect(await loadSaved("vid1")).toBeNull();
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("down")) } } });
    expect(await loadSaved("vid1")).toBeNull();
  });

  it("an auto-saved version from before (format 2, no new fields) is read as a saved preference", async () => {
    const { loadSaved } = await import("./storage");
    stubStorage({ [KEY]: { format: 2, videoId: "vid1", steps: [{ id: "s0", move: moves[0], removed: true, speed: 0.75, copyOf: null }] } });
    expect((await loadSaved("vid1"))?.steps[0]).toMatchObject({ removed: true, speed: 0.75 });
  });

  it("keeps a talk mark, and removing it forgets it", async () => {
    const { loadSaved, removeSaved } = await import("./storage");
    const data = stubStorage();
    await saveVersion(createVersion("vid1", [{ name: "Welcome", start: 0, end: 10, kind: "talk" }, ...moves]));
    expect((await loadSaved("vid1"))?.steps[0].move.kind).toBe("talk");
    await removeSaved("vid1");
    expect(KEY in data).toBe(false);
    expect(await loadSaved("vid1")).toBeNull();
  });
});

describe("speed for new videos", () => {
  it("is 1 until set, clamped when saved, and 1 when storage fails", async () => {
    const { loadNewVideoSpeed, saveNewVideoSpeed } = await import("./storage");
    stubStorage();
    expect(await loadNewVideoSpeed()).toBe(1);
    await saveNewVideoSpeed(0.9);
    expect(await loadNewVideoSpeed()).toBe(0.9);
    await saveNewVideoSpeed(3);
    expect(await loadNewVideoSpeed()).toBe(1.5);
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("down")) } } });
    expect(await loadNewVideoSpeed()).toBe(1);
  });
});

describe("rounds in saved data", () => {
  it("saves and reads back rounds", async () => {
    stubStorage();
    const v = setRounds(edited(), 2, 3);
    await saveVersion(v);
    const result = await loadVersion("vid1", moves);
    expect(result.version).toEqual(v);
    expect(playOrder(moves, result.version).segments.filter((s) => s.stepId === v.steps[2].id)).toHaveLength(3);
  });

  it("a preference saved before rounds (format 2, copies moved and at their own speed) loads and plays the same", async () => {
    // Exactly what the extension stored before this change: no rounds field anywhere.
    const old = {
      format: 2,
      videoId: "vid1",
      steps: [
        { id: "s3", move: { name: "Downward dog", start: 40, end: 70 }, removed: false, speed: 1.25, copyOf: "s1" },
        { id: "s0", move: { name: "Cat cow", start: 10, end: 40 }, removed: true, speed: 1, copyOf: null },
        { id: "s1", move: { name: "Downward dog", start: 40, end: 70 }, removed: false, speed: 1, copyOf: null },
        { id: "s4", move: { name: "Downward dog", start: 40, end: 70 }, removed: false, speed: 0.85, copyOf: "s1" },
        { id: "s2", move: { name: "Child's pose", start: 70, end: 100 }, removed: false, speed: 1, copyOf: null },
      ],
    };
    stubStorage({ [KEY]: old });
    const { version, fromSaved } = await loadVersion("vid1", moves);
    expect(fromSaved).toBe(true);
    expect(version.steps).toEqual(old.steps);
    expect(playOrder(moves, version).segments.map((s) => [s.stepId, s.speed, s.start])).toEqual([
      ["s3", 1.25, 40],
      ["s1", 1, 40],
      ["s4", 0.85, 40],
      ["s2", 1, 70],
    ]);
  });

  it("reads bad rounds as 1", async () => {
    stubStorage({
      [KEY]: { format: 2, videoId: "vid1", steps: [{ id: "s0", move: moves[0], removed: false, speed: 1, copyOf: null, rounds: "x" }] },
    });
    const { version } = await loadVersion("vid1", moves);
    expect("rounds" in version.steps[0]).toBe(false);
  });
});
