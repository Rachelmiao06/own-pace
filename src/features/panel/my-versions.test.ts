import { afterEach, describe, expect, it, vi } from "vitest";
import { stubStorage } from "../classes/fake-storage.test-helper";
import { wiringSettings } from "./content";
import { cleanVersionEntry, readMyVersions, recordMyVersion, type MyVersionEntry } from "./my-versions";

afterEach(() => vi.unstubAllGlobals());

const entry = (videoId: string, updatedAt: number, extra: Partial<MyVersionEntry> = {}): MyVersionEntry => ({
  videoId,
  title: "Morning flow",
  author: "Someone",
  durationSeconds: 1200,
  changed: 2,
  seconds: 900,
  updatedAt,
  ...extra,
});

describe("my versions list", () => {
  it("keeps one entry per video, the most recently saved first", async () => {
    stubStorage();
    await recordMyVersion(entry("aaaaaaaaaaa", 1));
    await recordMyVersion(entry("bbbbbbbbbbb", 3));
    await recordMyVersion(entry("aaaaaaaaaaa", 5, { changed: 4 }));
    const list = await readMyVersions();
    expect(list.map((e) => [e.videoId, e.changed])).toEqual([
      ["aaaaaaaaaaa", 4],
      ["bbbbbbbbbbb", 2],
    ]);
  });

  it("keeps a known title when a later save has none", async () => {
    stubStorage();
    await recordMyVersion(entry("aaaaaaaaaaa", 1));
    await recordMyVersion(entry("aaaaaaaaaaa", 2, { title: "", author: "", durationSeconds: 0 }));
    expect((await readMyVersions())[0]).toMatchObject({ title: "Morning flow", author: "Someone", durationSeconds: 1200 });
  });

  it("reads another format, a broken entry or failing storage as empty, and never throws", async () => {
    const data = stubStorage({ [wiringSettings.myVersionsKey]: { format: 99, entries: {} } });
    expect(await readMyVersions()).toEqual([]);
    data[wiringSettings.myVersionsKey] = { format: 1, entries: { x: { videoId: "short" }, y: entry("ccccccccccc", 1) } };
    expect((await readMyVersions()).map((e) => e.videoId)).toEqual(["ccccccccccc"]);
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("down")) } } });
    expect(await readMyVersions()).toEqual([]);
  });

  it("tidies an entry: only an 11-character id, numbers never negative", () => {
    expect(cleanVersionEntry({ videoId: "bad" })).toBeNull();
    expect(cleanVersionEntry({ videoId: "aaaaaaaaaaa", changed: -3, seconds: "x" })).toMatchObject({
      title: "",
      changed: 0,
      seconds: 0,
    });
  });
});

describe("forgetting a video (its preference was removed)", () => {
  it("takes only that video out of the list", async () => {
    const { forgetMyVersion } = await import("./my-versions");
    stubStorage();
    await recordMyVersion(entry("aaaaaaaaaaa", 1));
    await recordMyVersion(entry("bbbbbbbbbbb", 2));
    await forgetMyVersion("aaaaaaaaaaa");
    await forgetMyVersion("zzzzzzzzzzz");
    expect((await readMyVersions()).map((e) => e.videoId)).toEqual(["bbbbbbbbbbb"]);
  });
});
