import { describe, expect, it, vi } from "vitest";
import type { Session, SessionProgress } from "../../shared/types";
import { fakeClock, fakeStorage } from "./fakes.test-helpers";
import { addVideos, createSession, updateItem } from "./model";
import {
  buildProgress,
  createSessionRunner,
  loadRun,
  loadRunFromUrl,
  nextUrl,
  readSessionFromUrl,
  restLeftAt,
  startUrl,
} from "./runner";
import { createSessionStore } from "./store";

const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
const C = "ccccccccccc";

function threeVideos(): Session {
  let s = addVideos(createSession("s1", new Date(0), "Hips"), [A, B, C]);
  s = updateItem(s, 1, { title: "Second video", mode: "flow", speed: 1.25, skippedStarts: [40] });
  return s;
}

async function setup(session = threeVideos()) {
  const area = fakeStorage();
  const store = createSessionStore(area);
  await store.save(session);
  return { store, area };
}

describe("readSessionFromUrl", () => {
  it("reads the session id and position", () => {
    expect(readSessionFromUrl(`https://www.youtube.com/watch?v=${A}&unrush=s1&i=2`)).toEqual({
      sessionId: "s1",
      position: 2,
    });
    expect(readSessionFromUrl(`https://www.youtube.com/watch?unrush=s1&i=0&v=${A}&t=30s`)).toEqual({
      sessionId: "s1",
      position: 0,
    });
  });

  it("is null for a normal video or a broken marker", () => {
    expect(readSessionFromUrl(`https://www.youtube.com/watch?v=${A}`)).toBeNull();
    expect(readSessionFromUrl(`https://www.youtube.com/watch?v=${A}&unrush=s1`)).toBeNull();
    expect(readSessionFromUrl(`https://www.youtube.com/watch?v=${A}&unrush=s1&i=-1`)).toBeNull();
    expect(readSessionFromUrl(`https://www.youtube.com/watch?v=${A}&unrush=&i=1`)).toBeNull();
    expect(readSessionFromUrl("not a url")).toBeNull();
  });
});

describe("loadRun", () => {
  it("returns the item's settings and the progress", async () => {
    const { store } = await setup();
    const run = await loadRun("s1", 1, store);
    expect(run?.settings).toEqual({ mode: "flow", speed: 1.25, skippedStarts: [40] });
    expect(run?.progress).toEqual({ sessionId: "s1", sessionName: "Hips", position: 1, total: 3, nextTitle: C });
  });

  it("is null when the session is gone, the position is past the end, or the video differs", async () => {
    const { store } = await setup();
    expect(await loadRun("gone", 0, store)).toBeNull();
    expect(await loadRun("s1", 3, store)).toBeNull();
    expect(await loadRun("s1", 0, store, B)).toBeNull();
    expect(await loadRun("s1", 0, store, A)).not.toBeNull();
  });

  it("loadRunFromUrl reads the address and checks the video id", async () => {
    const { store } = await setup();
    expect((await loadRunFromUrl(`https://www.youtube.com/watch?v=${B}&unrush=s1&i=1`, store))?.item.videoId).toBe(B);
    expect(await loadRunFromUrl(`https://www.youtube.com/watch?v=${C}&unrush=s1&i=1`, store)).toBeNull();
    expect(await loadRunFromUrl(`https://www.youtube.com/watch?v=${B}`, store)).toBeNull();
  });
});

describe("queue addresses and progress", () => {
  it("gives the next and the first video's address", () => {
    const s = threeVideos();
    expect(startUrl(s)).toBe(`https://www.youtube.com/watch?v=${A}&unrush=s1&i=0`);
    expect(nextUrl(s, 0)).toBe(`https://www.youtube.com/watch?v=${B}&unrush=s1&i=1`);
    expect(nextUrl(s, 2)).toBeNull();
    expect(startUrl(createSession("e", new Date(0)))).toBeNull();
  });

  it("names the next video by title, else id, and none on the last", () => {
    const s = threeVideos();
    expect(buildProgress(s, 0).nextTitle).toBe("Second video");
    expect(buildProgress(s, 1).nextTitle).toBe(C);
    expect(buildProgress(s, 2)).not.toHaveProperty("nextTitle");
    expect(buildProgress(s, 0, 12).restLeft).toBe(12);
  });
});

describe("restLeftAt", () => {
  it("counts whole seconds down, rounding up", () => {
    expect(restLeftAt(30, 0, 0)).toBe(30);
    expect(restLeftAt(30, 0, 1)).toBe(30);
    expect(restLeftAt(30, 0, 999)).toBe(30);
    expect(restLeftAt(30, 0, 1000)).toBe(29);
    expect(restLeftAt(30, 0, 29_500)).toBe(1);
    expect(restLeftAt(30, 0, 30_000)).toBe(0);
    expect(restLeftAt(30, 0, 99_000)).toBe(0);
  });
});

describe("createSessionRunner", () => {
  async function runner(position: number, session = threeVideos()) {
    const { store, area } = await setup(session);
    const run = (await loadRun("s1", position, store))!;
    const clock = fakeClock();
    const progress: SessionProgress[] = [];
    const navigate = vi.fn();
    const onSessionEnd = vi.fn();
    const r = createSessionRunner({ run, store, clock, navigate, onSessionEnd, renderProgress: (p) => progress.push(p) });
    return { r, store, area, clock, progress, navigate, onSessionEnd };
  }

  it("shows progress at once and exposes the item's settings", async () => {
    const { r, progress } = await runner(1);
    expect(r.settings.mode).toBe("flow");
    expect(progress).toEqual([{ sessionId: "s1", sessionName: "Hips", position: 1, total: 3, nextTitle: C }]);
  });

  it("does nothing while the video plays", async () => {
    const { r, clock, navigate, progress } = await runner(0);
    r.update({ finished: false });
    clock.advance(60_000);
    expect(navigate).not.toHaveBeenCalled();
    expect(progress).toHaveLength(1);
  });

  it("when the video finishes, counts the rest down each second, then opens the next video", async () => {
    const { r, clock, navigate, progress } = await runner(0); // default rest 30 s
    r.update({ finished: true });
    expect(progress.at(-1)?.restLeft).toBe(30);
    clock.advance(1000);
    expect(progress.at(-1)?.restLeft).toBe(29);
    clock.advance(28_000);
    expect(progress.at(-1)?.restLeft).toBe(1);
    expect(navigate).not.toHaveBeenCalled();
    clock.advance(1000);
    expect(progress.at(-1)?.restLeft).toBe(0);
    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(`https://www.youtube.com/watch?v=${B}&unrush=s1&i=1`);
    // Exactly one render per second: 1 initial + 31 (30..0).
    expect(progress).toHaveLength(32);
    expect(clock.pending()).toBe(0);
  });

  it("repeated finished states start the rest only once", async () => {
    const { r, clock, navigate } = await runner(0);
    r.update({ finished: true });
    r.update({ finished: true });
    r.finish();
    clock.advance(120_000);
    expect(navigate).toHaveBeenCalledOnce();
  });

  it("goes straight on when rest is 0", async () => {
    const { r, navigate } = await runner(0, updateItem(threeVideos(), 0, { restAfter: 0 }));
    r.finish();
    expect(navigate).toHaveBeenCalledWith(`https://www.youtube.com/watch?v=${B}&unrush=s1&i=1`);
  });

  it("calls the rest off if the video is no longer finished (the user replayed a move)", async () => {
    const { r, clock, navigate, progress } = await runner(0);
    r.update({ finished: true });
    clock.advance(5000);
    r.update({ finished: false });
    expect(progress.at(-1)).not.toHaveProperty("restLeft");
    clock.advance(60_000);
    expect(navigate).not.toHaveBeenCalled();
    // Finishing again starts a full rest again.
    r.update({ finished: true });
    expect(progress.at(-1)?.restLeft).toBe(30);
  });

  it("skipRest opens the next video now, only while resting", async () => {
    const { r, navigate } = await runner(0);
    r.skipRest();
    expect(navigate).not.toHaveBeenCalled();
    r.finish();
    r.skipRest();
    expect(navigate).toHaveBeenCalledOnce();
  });

  it("on the last video, ends the session instead of navigating", async () => {
    const { r, clock, navigate, onSessionEnd } = await runner(2);
    r.finish();
    clock.advance(60_000);
    expect(navigate).not.toHaveBeenCalled();
    expect(onSessionEnd).toHaveBeenCalledOnce();
  });

  it("destroy stops the countdown", async () => {
    const { r, clock, navigate } = await runner(0);
    r.finish();
    r.destroy();
    clock.advance(60_000);
    expect(navigate).not.toHaveBeenCalled();
    expect(clock.pending()).toBe(0);
  });

  it("saves skipped moves into this session item, once per change", async () => {
    const { r, store, area } = await runner(1);
    const set = vi.spyOn(area, "set");
    await r.saveSkipped([90, 40]);
    expect((await store.load("s1"))?.items[1].settings.skippedStarts).toEqual([40, 90]);
    expect((await store.load("s1"))?.items[0].settings.skippedStarts).toEqual([]);
    await r.saveSkipped([40, 90]);
    expect(set).toHaveBeenCalledOnce();
  });

  it("does not write skips into another video if the session was reordered meanwhile", async () => {
    const { r, store } = await runner(1);
    const s = (await store.load("s1"))!;
    await store.save({ ...s, items: [s.items[1], s.items[0], s.items[2]] }); // B moved to position 0
    await r.saveSkipped([10]);
    const after = (await store.load("s1"))!;
    expect(after.items.map((i) => i.settings.skippedStarts)).toEqual([[40], [], []]);
  });

  it("saves a found title once", async () => {
    const { r, store, area } = await runner(0);
    const set = vi.spyOn(area, "set");
    await r.saveTitle("  Hip opener ");
    await r.saveTitle("Hip opener");
    await r.saveTitle("");
    expect((await store.load("s1"))?.items[0].title).toBe("Hip opener");
    expect(set).toHaveBeenCalledOnce();
  });
});
