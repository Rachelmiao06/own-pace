import watchPage from "./fixtures/watch-page.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubStorage } from "../classes/fake-storage.test-helper";
import { isJustScheduled, markJustScheduled, takeJustScheduled } from "./arrival";
import { scheduleOpenVideo } from "./current";
import { nextDays } from "./dates";

afterEach(() => vi.unstubAllGlobals());
const MIN = 60_000;

describe("isJustScheduled (eval F11)", () => {
  it("is true only for the same entry, recently", () => {
    expect(isJustScheduled({ entry: "o1", at: 1000 }, "o1", 1000 + MIN, 10 * MIN)).toBe(true);
    expect(isJustScheduled({ entry: "o1", at: 1000 }, "o2", 1000 + MIN, 10 * MIN)).toBe(false);
    expect(isJustScheduled({ entry: "o1", at: 1000 }, "o1", 1000 + 11 * MIN, 10 * MIN)).toBe(false);
    expect(isJustScheduled({ entry: "o1", at: 5000 }, "o1", 1000, 10 * MIN)).toBe(false);
    expect(isJustScheduled(undefined, "o1", 1000, 10 * MIN)).toBe(false);
    expect(isJustScheduled({ entry: "o1" }, "o1", 1000, 10 * MIN)).toBe(false);
    expect(isJustScheduled({ entry: "o1", at: 1000 }, undefined, 1000, 10 * MIN)).toBe(false);
  });
});

describe("the just-scheduled mark", () => {
  it("is used once: a second visit from the card's My Week link is quiet", async () => {
    stubStorage();
    await markJustScheduled("o1", 1000);
    expect(await takeJustScheduled("o2", 10 * MIN, 2000)).toBe(false);
    expect(await takeJustScheduled("o1", 10 * MIN, 2000)).toBe(true);
    expect(await takeJustScheduled("o1", 10 * MIN, 3000)).toBe(false);
  });

  it("nothing scheduled: no line", async () => {
    stubStorage();
    expect(await takeJustScheduled("o1", 10 * MIN)).toBe(false);
  });

  it("a schedule from the card leaves the mark for its entry", async () => {
    stubStorage();
    const answer = await scheduleOpenVideo("BPobdbmzY9o", { title: "t", durationSeconds: 0 }, "2026-12-08", async () => watchPage);
    expect(answer.ok).toBe(true);
    expect(await takeJustScheduled(answer.occurrenceId, 10 * MIN)).toBe(true);
  });

  it("storage gone: no line, no throw", async () => {
    vi.stubGlobal("chrome", { storage: { local: { get: () => Promise.reject(new Error("gone")), set: () => Promise.reject(new Error("gone")) } } });
    await expect(markJustScheduled("o1")).resolves.toBeUndefined();
    expect(await takeJustScheduled("o1", 10 * MIN)).toBe(false);
  });
});

describe("nextDays (eval F8)", () => {
  it("is today and the six days after, across a month and a year", () => {
    expect(nextDays("2026-12-06", 7)).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(nextDays("2026-12-29", 7).slice(-2)).toEqual(["2027-01-03", "2027-01-04"]);
    expect(nextDays("2026-12-06", 0)).toEqual([]);
  });
});
