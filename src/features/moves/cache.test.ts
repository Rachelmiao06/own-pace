import { afterEach, describe, expect, it, vi } from "vitest";
import { clearPendingCut, loadCut, loadPendingCut, readCachedCut, saveCut, savePendingCut, type CachedCut } from "./cache";
import { cacheSettings } from "./content";

/** A stand-in for chrome.storage.local, for these tests only. */
function stubStorage(initial: Record<string, unknown> = {}, fail = false): Record<string, unknown> {
  const data: Record<string, unknown> = structuredClone(initial);
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => {
          if (fail) throw new Error("storage unavailable");
          return key in data ? { [key]: structuredClone(data[key]) } : {};
        },
        set: async (items: Record<string, unknown>) => {
          if (fail) throw new Error("storage unavailable");
          Object.assign(data, structuredClone(items));
        },
        remove: async (key: string) => {
          if (fail) throw new Error("storage unavailable");
          delete data[key];
        },
      },
    },
  });
  return data;
}

const cut: CachedCut = {
  list: {
    source: "chapters",
    moves: [
      { name: "Introduction", start: 0, end: 70, kind: "talk" },
      { name: "Downward dog", start: 70, end: 300 },
    ],
  },
  title: "Morning yoga",
  author: "A teacher",
  duration: 300,
};

afterEach(() => vi.unstubAllGlobals());

describe("cut cache", () => {
  it("gives back what was saved for the same video, and nothing for another", async () => {
    const data = stubStorage();
    await saveCut("abcdefghijk", cut);
    expect(Object.keys(data)).toEqual(["ownPace.cut.abcdefghijk"]);
    // What is saved is stamped with the cutting method that made it.
    expect(await loadCut("abcdefghijk")).toEqual({ ...cut, method: cacheSettings.method });
    expect(await loadCut("zzzzzzzzzzz")).toBeNull();
  });

  it("remembers a Gemini cut with pieces filled from the quick cut as partial, and only then", async () => {
    stubStorage();
    const ai = { ...cut, list: { ...cut.list, source: "ai" as const } };
    await saveCut("abcdefghijk", { ...ai, partial: true });
    expect((await loadCut("abcdefghijk"))?.partial).toBe(true);
    await saveCut("abcdefghijk", ai);
    expect(await loadCut("abcdefghijk")).not.toHaveProperty("partial");
    await savePendingCut("abcdefghijk", { ...ai, partial: true });
    expect((await loadPendingCut("abcdefghijk"))?.partial).toBe(true);
  });

  it("returns null instead of throwing when storage fails, and saving fails quietly", async () => {
    stubStorage({}, true);
    await expect(saveCut("abcdefghijk", cut)).resolves.toBeUndefined();
    expect(await loadCut("abcdefghijk")).toBeNull();
  });

  it("refuses entries from another format, with an unknown source, or with broken moves", () => {
    const stored = { format: 1, source: "chapters", moves: cut.list.moves, title: "T", duration: 300 };
    expect(readCachedCut(stored)?.list.moves).toHaveLength(2);
    expect(readCachedCut({ ...stored, format: 99 })).toBeNull();
    expect(readCachedCut({ ...stored, source: "magic" })).toBeNull();
    expect(readCachedCut({ ...stored, moves: [] })).toBeNull();
    expect(readCachedCut({ ...stored, moves: [{ name: "A", start: 10, end: 5 }] })).toBeNull();
    expect(readCachedCut({ ...stored, moves: [{ name: 3, start: 0, end: 5 }] })).toBeNull();
    expect(readCachedCut(null)).toBeNull();
    expect(readCachedCut("text")).toBeNull();
  });

  it("keeps only known fields of a move", () => {
    const stored = { format: 1, source: "ai", moves: [{ name: "A", start: 0, end: 5, kind: "odd", extra: 1 }], title: "T", duration: 5 };
    expect(readCachedCut(stored)?.list.moves).toEqual([{ name: "A", start: 0, end: 5 }]);
  });
});

describe("a cut waiting for the user's yes", () => {
  it("is kept apart from the cut in use, remembers 'Keep mine', and can be forgotten", async () => {
    const data = stubStorage();
    await saveCut("abcdefghijk", cut);
    const better: CachedCut = { ...cut, list: { ...cut.list, source: "ai" } };
    await savePendingCut("abcdefghijk", better);
    expect(Object.keys(data).sort()).toEqual(["ownPace.cut.abcdefghijk", "ownPace.cutNew.abcdefghijk"]);
    expect((await loadPendingCut("abcdefghijk"))?.list.source).toBe("ai");
    expect((await loadPendingCut("abcdefghijk"))?.declined).toBeUndefined();
    expect((await loadCut("abcdefghijk"))?.list.source).toBe("chapters");

    await savePendingCut("abcdefghijk", { ...better, declined: true });
    expect((await loadPendingCut("abcdefghijk"))?.declined).toBe(true);

    await clearPendingCut("abcdefghijk");
    expect(await loadPendingCut("abcdefghijk")).toBeNull();
  });

  it("never throws when storage fails", async () => {
    stubStorage({}, true);
    expect(await loadPendingCut("abcdefghijk")).toBeNull();
    await expect(savePendingCut("abcdefghijk", cut)).resolves.toBeUndefined();
    await expect(clearPendingCut("abcdefghijk")).resolves.toBeUndefined();
  });
});
