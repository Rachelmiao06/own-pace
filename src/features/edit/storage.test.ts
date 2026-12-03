import { afterEach, describe, expect, it, vi } from "vitest";
import type { Move } from "../../shared/types";
import { createVersion, moveStep, removeMove, setRepeat, setSpeed } from "./engine";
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

const edited = () => moveStep(setSpeed(setRepeat(removeMove(createVersion("vid1", moves), 0), 1, 2), 2, 1.25), 2, 0);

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
    await saveVersion(setRepeat(setSpeed(createVersion("vid1", moves), 2, 0.75), 1, 3));
    const newCut: Move[] = [moves[0], { name: "Plank", start: 40, end: 60 }, moves[2]];
    const result = await loadVersion("vid1", newCut);
    expect(result.fromSaved).toBe(true);
    expect(result.dropped).toEqual([{ move: moves[1], removed: false, repeat: 3, speed: 1 }]);
    expect(result.added).toEqual([newCut[1]]);
    expect(result.version.steps.map((s) => `${s.move.name}@${s.speed}x${s.repeat}`)).toEqual([
      "Cat cow@1x1",
      "Plank@1x1",
      "Child's pose@0.75x1",
    ]);
  });
});

describe("unreadable saved data never crashes", () => {
  it.each([
    ["a string", "hello"],
    ["null", null],
    ["another format", { format: 99, videoId: "vid1", steps: [] }],
    ["no step list", { format: 1, videoId: "vid1" }],
  ])("ignores %s and gives the plain cut with a note", async (_label, value) => {
    stubStorage({ [KEY]: value });
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(false);
    expect(result.version).toEqual(createVersion("vid1", moves));
    expect(result.problem).toBeTypeOf("string");
  });

  it("skips broken steps and falls back to defaults for values that are not allowed", async () => {
    stubStorage({
      [KEY]: {
        format: 1,
        videoId: "vid1",
        steps: [
          { move: moves[0], removed: true, repeat: 7, speed: 3 },
          { move: { name: "Downward dog", start: "40", end: 70 } },
          "junk",
          { move: moves[2], removed: false, repeat: 2, speed: 1.25 },
        ],
      },
    });
    const result = await loadVersion("vid1", moves);
    expect(result.fromSaved).toBe(true);
    expect(result.version.steps).toEqual([
      { move: moves[0], removed: true, repeat: 1, speed: 1 },
      { move: moves[1], removed: false, repeat: 1, speed: 1 },
      { move: moves[2], removed: false, repeat: 2, speed: 1.25 },
    ]);
    expect(result.added).toEqual([moves[1]]);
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
