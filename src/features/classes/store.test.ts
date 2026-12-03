import { afterEach, describe, expect, it, vi } from "vitest";
import { classSettings, classText } from "./content";
import { stubStorage } from "./fake-storage.test-helper";
import {
  clearRun,
  deleteClass,
  listClasses,
  loadClass,
  loadRun,
  saveAddVideo,
  saveMoveVideo,
  saveNewClass,
  saveRemoveVideo,
  saveRename,
  saveRest,
  saveRun,
  saveVideoInfo,
} from "./store";

afterEach(() => vi.unstubAllGlobals());

const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
let tick = 0;
const options = () => ({ now: () => new Date(Date.UTC(2026, 11, 2, 10, 0, tick++)) });
const ids = (list: { videoId: string }[]) => list.map((item) => item.videoId);

describe("saving classes", () => {
  it("creates, lists newest first, and loads", async () => {
    const data = stubStorage();
    const first = await saveNewClass("Morning", { ...options(), newId: () => "c1" });
    const second = await saveNewClass("Evening", { ...options(), newId: () => "c2" });
    expect(Object.keys(data[classSettings.storageKey] as object)).toEqual(["c1", "c2"]);
    expect((await listClasses()).map((cls) => cls.id)).toEqual(["c2", "c1"]);
    expect(await loadClass("c1")).toEqual(first);
    expect(await loadClass("c2")).toEqual(second);
    expect(await loadClass("nope")).toBeNull();
  });

  it("gives new classes different ids by default", async () => {
    stubStorage();
    const a = await saveNewClass("a");
    const b = await saveNewClass("b");
    expect(a.id).not.toBe(b.id);
  });

  it("adds, reorders, removes, renames and sets rest, saving each change", async () => {
    stubStorage();
    await saveNewClass("x", { ...options(), newId: () => "c1" });
    expect((await saveAddVideo("c1", `https://www.youtube.com/watch?v=${A}`, { title: "Hips" }, options())).ok).toBe(true);
    await saveAddVideo("c1", `youtu.be/${B}`, {}, options());
    expect(ids((await loadClass("c1"))!.items)).toEqual([A, B]);

    await saveMoveVideo("c1", 1, 0, options());
    expect(ids((await loadClass("c1"))!.items)).toEqual([B, A]);

    await saveVideoInfo("c1", B, { title: "Core" }, options());
    await saveRemoveVideo("c1", 1, options());
    await saveRename("c1", "Tuesday", options());
    await saveRest("c1", 0, options());
    const cls = (await loadClass("c1"))!;
    expect(cls.items).toEqual([{ videoId: B, title: "Core", creator: "", durationSeconds: 0 }]);
    expect(cls.name).toBe("Tuesday");
    expect(cls.restSeconds).toBe(0);
  });

  it("does not save a refused link, and says when the class is gone", async () => {
    const data = stubStorage();
    await saveNewClass("x", { ...options(), newId: () => "c1" });
    const before = structuredClone(data);
    expect(await saveAddVideo("c1", "https://vimeo.com/1")).toEqual({ ok: false, problem: classText.notYouTube });
    expect(data).toEqual(before);
    expect(await saveAddVideo("gone", A)).toEqual({ ok: false, problem: classText.classMissing });
  });

  it("deletes a class and forgets it as the playing class", async () => {
    stubStorage();
    await saveNewClass("x", { newId: () => "c1" });
    await saveNewClass("y", { newId: () => "c2" });
    await saveRun({ classId: "c1", index: 0 });
    await deleteClass("c1");
    expect(await loadClass("c1")).toBeNull();
    expect(await loadClass("c2")).not.toBeNull();
    expect(await loadRun()).toBeNull();
    await deleteClass("nope");
  });

  it("skips saved classes it cannot read and survives broken storage", async () => {
    stubStorage({ [classSettings.storageKey]: { bad: { format: 99, id: "bad", items: [] }, junk: 5 } });
    expect(await listClasses()).toEqual([]);
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("off")) } } });
    expect(await listClasses()).toEqual([]);
    expect(await loadRun()).toBeNull();
  });
});

describe("the playing class", () => {
  it("is saved, loaded and cleared", async () => {
    stubStorage();
    expect(await loadRun()).toBeNull();
    await saveRun({ classId: "c1", index: 2 });
    expect(await loadRun()).toEqual({ classId: "c1", index: 2 });
    // Only a recent run counts: ten minutes later it is ignored.
    expect(await loadRun(() => Date.now() + 11 * 60 * 1000)).toBeNull();
    await clearRun();
    expect(await loadRun()).toBeNull();
  });

  it("ignores a broken saved run", async () => {
    stubStorage({ [classSettings.runStorageKey]: { classId: "c1", index: -1 } });
    expect(await loadRun()).toBeNull();
  });
});
