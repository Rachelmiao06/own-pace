import { afterEach, describe, expect, it, vi } from "vitest";
import { stubStorage } from "../classes/fake-storage.test-helper";
import { weekSettings } from "./content";
import { isWeekChange, loadWeek, saveCutStatuses, saveDeleteSession, saveNewSession, saveRemoveFromTray, saveToTray } from "./store";

const facts = (id: string) => ({
  videoId: id.padEnd(11, "x"),
  title: `Video ${id}`,
  channel: "Teacher",
  durationSeconds: 300,
  thumbnailUrl: "",
});
const now = () => new Date("2026-12-03T10:00:00Z");

afterEach(() => vi.unstubAllGlobals());

describe("week store", () => {
  it("saves the tray under one key and reads it back after a reload", async () => {
    const data = stubStorage();
    const result = await saveToTray([facts("a"), facts("b")], now);
    expect(result.added).toHaveLength(2);
    expect(Object.keys(data)).toEqual([weekSettings.storageKey]);
    // A "reload": a fresh read of the same storage.
    const week = await loadWeek();
    expect(week.unscheduled).toEqual(["axxxxxxxxxx", "bxxxxxxxxxx"]);
    expect(week.sources.axxxxxxxxxx.thumbnailUrl).toBe("https://i.ytimg.com/vi/axxxxxxxxxx/mqdefault.jpg");
  });

  it("does not add a video twice, also when two adds run at once", async () => {
    stubStorage();
    const [first, second] = await Promise.all([saveToTray([facts("a")], now), saveToTray([facts("a")], now)]);
    expect(first.added).toEqual(["axxxxxxxxxx"]);
    expect(second.already).toEqual(["axxxxxxxxxx"]);
    expect((await loadWeek()).unscheduled).toEqual(["axxxxxxxxxx"]);
  });

  it("removes from the tray and marks cut", async () => {
    stubStorage();
    await saveToTray([facts("a"), facts("b")], now);
    await saveCutStatuses({ bxxxxxxxxxx: "cut" });
    await saveRemoveFromTray("axxxxxxxxxx");
    const week = await loadWeek();
    expect(week.unscheduled).toEqual(["bxxxxxxxxxx"]);
    expect(week.sources.bxxxxxxxxxx.cutStatus).toBe("cut");
  });

  it("saves a new session and deletes it again", async () => {
    stubStorage();
    const { session } = await saveNewSession([facts("a"), facts("b")], "Core", { now, newId: () => "s1" });
    expect((await loadWeek()).sessions.s1).toEqual(session);
    await saveDeleteSession("s1");
    const week = await loadWeek();
    expect(week.sessions).toEqual({});
    expect(week.unscheduled).toEqual(["axxxxxxxxxx", "bxxxxxxxxxx"]);
  });

  it("reads an empty week when storage fails or holds junk", async () => {
    stubStorage({ [weekSettings.storageKey]: "junk" });
    expect((await loadWeek()).unscheduled).toEqual([]);
    vi.stubGlobal("chrome", { storage: { local: { get: () => Promise.reject(new Error("gone")) } } });
    expect((await loadWeek()).unscheduled).toEqual([]);
  });

  it("tells a My Week change from other storage changes", () => {
    expect(isWeekChange({ [weekSettings.storageKey]: {} })).toBe(true);
    expect(isWeekChange({ "ownPace.cut.x": {} })).toBe(false);
  });
});
