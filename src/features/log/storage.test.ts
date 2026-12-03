import { afterEach, describe, expect, it, vi } from "vitest";
import { logSettings } from "./content";
import { clearPractice, readPractice, recordPractice, sameSitting } from "./storage";
import type { PracticeEntry } from "./types";

const KEY = "ownPace.practice";
afterEach(() => vi.unstubAllGlobals());

/** A stand-in for chrome.storage.local backed by a plain object. Values are copied, as Chrome does. */
function stubStorage(initial: Record<string, unknown> = {}, failGet = false): Record<string, unknown> {
  const data: Record<string, unknown> = structuredClone(initial);
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => {
          if (failGet) throw new Error("storage is down");
          return key in data ? { [key]: structuredClone(data[key]) } : {};
        },
        set: async (items: Record<string, unknown>) => void Object.assign(data, structuredClone(items)),
        remove: async (key: string) => void delete data[key],
      },
    },
  });
  return data;
}

const practice = (startedAt: number, overrides: Partial<PracticeEntry> = {}): PracticeEntry => ({
  videoId: "vid" + startedAt,
  title: "Morning flow",
  author: "Yoga with someone",
  startedAt,
  minutes: 20,
  movesDone: 8,
  movesTotal: 10,
  ...overrides,
});

describe("practice log", () => {
  it("is empty when nothing is saved", async () => {
    stubStorage();
    expect(await readPractice()).toEqual([]);
  });

  it("reads back what was recorded, under one key", async () => {
    const data = stubStorage();
    await recordPractice(practice(1000));
    expect(Object.keys(data)).toEqual([KEY]);
    expect(await readPractice()).toEqual([practice(1000)]);
  });

  it("keeps the newest first, even when recorded out of order", async () => {
    stubStorage();
    await recordPractice(practice(2000));
    await recordPractice(practice(3000));
    await recordPractice(practice(1000));
    expect((await readPractice()).map((e) => e.startedAt)).toEqual([3000, 2000, 1000]);
  });

  it("drops the oldest beyond the cap", async () => {
    stubStorage();
    const cap = logSettings.maxEntries;
    for (let i = 1; i <= cap + 3; i++) await recordPractice(practice(i));
    const log = await readPractice();
    expect(log).toHaveLength(cap);
    expect(log[0].startedAt).toBe(cap + 3);
    expect(log[cap - 1].startedAt).toBe(4);
  });

  it("does not lose a practice when two are recorded at once", async () => {
    stubStorage();
    await Promise.all([recordPractice(practice(1)), recordPractice(practice(2)), recordPractice(practice(3))]);
    expect(await readPractice()).toHaveLength(3);
  });

  it("returns the saved log from recordPractice", async () => {
    stubStorage();
    await recordPractice(practice(1));
    expect((await recordPractice(practice(2))).map((e) => e.startedAt)).toEqual([2, 1]);
  });

  it("clears everything", async () => {
    const data = stubStorage();
    await recordPractice(practice(1));
    await clearPractice();
    expect(data).toEqual({});
    expect(await readPractice()).toEqual([]);
  });

  it("tidies counts: whole moves, done never above total, missing author becomes empty", async () => {
    stubStorage();
    const noAuthor: Partial<PracticeEntry> = practice(1, { movesDone: 12.4, movesTotal: 9.6 });
    delete noAuthor.author;
    await recordPractice(noAuthor as PracticeEntry);
    expect(await readPractice()).toEqual([{ ...practice(1), author: "", movesDone: 10, movesTotal: 10 }]);
  });

  it("refuses a practice it cannot use, and saves nothing", async () => {
    const data = stubStorage();
    await expect(recordPractice(practice(1, { videoId: "" }))).rejects.toThrow();
    await expect(recordPractice(practice(1, { minutes: -5 }))).rejects.toThrow();
    await expect(recordPractice(practice(1, { startedAt: Number.NaN }))).rejects.toThrow();
    expect(data).toEqual({});
  });

  it("still records after a refused practice", async () => {
    stubStorage();
    await recordPractice(practice(1, { videoId: "" })).catch(() => undefined);
    await recordPractice(practice(2));
    expect(await readPractice()).toHaveLength(1);
  });

  it("skips broken saved entries and reads the rest", async () => {
    stubStorage({ [KEY]: { format: 1, entries: [practice(2), { videoId: 5 }, null, practice(1)] } });
    expect((await readPractice()).map((e) => e.startedAt)).toEqual([2, 1]);
  });

  it("reads a log of another format or shape as empty", async () => {
    stubStorage({ [KEY]: { format: 99, entries: [practice(1)] } });
    expect(await readPractice()).toEqual([]);
    stubStorage({ [KEY]: "nonsense" });
    expect(await readPractice()).toEqual([]);
  });

  it("reads as empty when storage fails, and does not overwrite the log when recording", async () => {
    const data = stubStorage({ [KEY]: { format: 1, entries: [practice(1)] } }, true);
    expect(await readPractice()).toEqual([]);
    await expect(recordPractice(practice(2))).rejects.toThrow("storage is down");
    expect(data).toEqual({ [KEY]: { format: 1, entries: [practice(1)] } });
  });
});

describe("one sitting, one entry (the double entries of the QA run, E33)", () => {
  const minute = 60000;
  const start = 1_800_000_000_000;

  it("joins a practice of the same video right after the last one: switched off and on again", async () => {
    stubStorage();
    // 2 minutes, switched off; switched on again a moment later and practised 1 more minute.
    await recordPractice(practice(start, { videoId: "yoga", minutes: 2, movesDone: 1, movesTotal: 25 }));
    const log = await recordPractice(practice(start + 2 * minute + 5000, { videoId: "yoga", minutes: 1, movesDone: 6, movesTotal: 25 }));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ videoId: "yoga", startedAt: start, minutes: 3, movesDone: 6, movesTotal: 25 });
  });

  it("keeps two entries for another video, or for the same video later the same day", async () => {
    stubStorage();
    await recordPractice(practice(start, { videoId: "yoga", minutes: 20 }));
    await recordPractice(practice(start + 21 * minute, { videoId: "hiit", minutes: 15 }));
    const log = await recordPractice(practice(start + 3 * 60 * minute, { videoId: "yoga", minutes: 20 }));
    expect(log.map((e) => e.videoId)).toEqual(["yoga", "hiit", "yoga"]);
  });

  it("only looks at the newest entry, and never joins backwards in time", () => {
    const last = practice(start, { videoId: "yoga", minutes: 5, movesDone: 9, movesTotal: 10 });
    // Ten minutes after the last one ended is still the same sitting; eleven is not.
    expect(sameSitting(last, practice(start + 15 * minute, { videoId: "yoga", minutes: 4, movesDone: 3, movesTotal: 10 }))).toMatchObject({ minutes: 9, movesDone: 9 });
    expect(sameSitting(last, practice(start + 16 * minute + 1, { videoId: "yoga" }))).toBeNull();
    expect(sameSitting(last, practice(start - minute, { videoId: "yoga" }))).toBeNull();
    // The moves done never go above the newer total (the list was edited in between).
    expect(sameSitting(last, practice(start + 6 * minute, { videoId: "yoga", movesDone: 2, movesTotal: 6 }))?.movesDone).toBe(6);
  });
});
