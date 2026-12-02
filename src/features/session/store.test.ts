import { describe, expect, it } from "vitest";
import { STORAGE_KEY } from "./content";
import { fakeStorage } from "./fakes.test-helpers";
import { addVideos, createSession } from "./model";
import { createSessionStore, toSession } from "./store";

let tick = 0;
const clock = (): Date => new Date(Date.UTC(2026, 11, 2, 10, 0, tick++));

describe("session store", () => {
  it("saves, lists newest first, loads and deletes", async () => {
    const area = fakeStorage();
    const store = createSessionStore(area, clock);
    const a = await store.save(addVideos(createSession("a", new Date(0), "Morning"), ["aaaaaaaaaaa"]));
    const b = await store.save(createSession("b", new Date(0), "Evening"));
    expect(a.updatedAt < b.updatedAt).toBe(true);

    expect((await store.list()).map((s) => s.id)).toEqual(["b", "a"]);
    expect(await store.load("a")).toEqual(a);
    expect(await store.load("missing")).toBeNull();

    await store.delete("a");
    expect((await store.list()).map((s) => s.id)).toEqual(["b"]);
    await store.delete("missing"); // no throw
  });

  it("saving again replaces the session and moves it to the top", async () => {
    const store = createSessionStore(fakeStorage(), clock);
    const a = await store.save(createSession("a", new Date(0)));
    await store.save(createSession("b", new Date(0)));
    await store.save({ ...a, name: "Renamed" });
    const list = await store.list();
    expect(list.map((s) => s.id)).toEqual(["a", "b"]);
    expect(list[0].name).toBe("Renamed");
  });

  it("returns nothing for empty or broken storage", async () => {
    expect(await createSessionStore(fakeStorage()).list()).toEqual([]);
    expect(await createSessionStore(fakeStorage({ [STORAGE_KEY]: "junk" })).list()).toEqual([]);
    expect(await createSessionStore(fakeStorage({ [STORAGE_KEY]: { x: { id: 5 } } })).list()).toEqual([]);
  });
});

describe("toSession", () => {
  it("repairs bad settings and drops items without a video id", () => {
    const repaired = toSession({
      id: "s",
      name: "N",
      updatedAt: "2026-12-02T00:00:00.000Z",
      items: [
        { videoId: "aaaaaaaaaaa", title: "T", settings: { mode: "zoom", speed: 3, skippedStarts: [5, "x", 2] }, restAfter: 7 },
        { title: "no id" },
        null,
      ],
    });
    expect(repaired).toEqual({
      id: "s",
      name: "N",
      updatedAt: "2026-12-02T00:00:00.000Z",
      items: [{ videoId: "aaaaaaaaaaa", title: "T", settings: { mode: "wait", speed: 1, skippedStarts: [2, 5] }, restAfter: 30 }],
    });
  });
});
