import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classSettings, createClass, addVideo, type WorkoutClass } from "../classes";
import { stubStorage } from "../classes/fake-storage.test-helper";
import { createClassRunner } from "./class-run";

const NOW = new Date(2026, 11, 2, 9);

function twoVideos(rest = 30): WorkoutClass {
  let cls = createClass("c1", "Morning", NOW);
  for (const [id, title] of [
    ["aaaaaaaaaaa", "Warm up"],
    ["bbbbbbbbbbb", "Hips"],
  ]) {
    const result = addVideo(cls, id, { title }, NOW);
    if (result.ok) cls = result.cls;
  }
  return { ...cls, restSeconds: rest };
}

function runner(cls: WorkoutClass, index = 0) {
  const calls = { changes: 0, opened: [] as string[], stopped: 0, done: 0 };
  const r = createClassRunner({
    cls,
    run: { classId: cls.id, index },
    onChange: () => void calls.changes++,
    open: (url) => void calls.opened.push(url),
    onStop: () => void calls.stopped++,
    onClassDone: () => void calls.done++,
  });
  return { r, calls };
}

let data: Record<string, unknown>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  data = stubStorage();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a running class on the card", () => {
  it("says which video this is and what comes next, and remembers the run", async () => {
    const { r } = runner(twoVideos());
    expect(r.progress()).toEqual({
      sessionId: "c1",
      sessionName: "Morning",
      position: 0,
      total: 2,
      nextTitle: "Hips",
      restLeft: undefined,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(data[classSettings.runStorageKey]).toMatchObject({ classId: "c1", index: 0 });
  });

  it("rests after the version ends, counting down, then opens the next video with the class in the address", async () => {
    const { r, calls } = runner(twoVideos(30));
    r.finished();
    expect(r.restLine()).toBe("Next video in 0:30: Hips");
    expect(r.progress()?.restLeft).toBe(30);
    await vi.advanceTimersByTimeAsync(6000);
    expect(r.restLine()).toBe("Next video in 0:24: Hips");
    expect(calls.opened).toEqual([]);
    await vi.advanceTimersByTimeAsync(24_500);
    expect(calls.opened).toEqual(["https://www.youtube.com/watch?v=bbbbbbbbbbb#unrush-class=c1&i=1"]);
    expect(data[classSettings.runStorageKey]).toMatchObject({ classId: "c1", index: 1 });
  });

  it("Skip rest opens the next video at once, only once", async () => {
    const { r, calls } = runner(twoVideos(30));
    r.finished();
    r.skipRest();
    r.skipRest();
    await vi.advanceTimersByTimeAsync(40_000);
    expect(calls.opened).toHaveLength(1);
  });

  it("with no rest goes straight on", async () => {
    const { r, calls } = runner(twoVideos(0));
    r.finished();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.opened).toHaveLength(1);
  });

  it("Stop ends the class: no rest, no next video, the run forgotten", async () => {
    const { r, calls } = runner(twoVideos(30));
    r.finished();
    r.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls.opened).toEqual([]);
    expect(calls.stopped).toBe(1);
    expect(r.progress()).toBeUndefined();
    expect(r.restLine()).toBeUndefined();
    expect(data[classSettings.runStorageKey]).toBeUndefined();
  });

  it("playing again during the rest (Again) calls the rest off", async () => {
    const { r, calls } = runner(twoVideos(30));
    r.finished();
    r.resumed();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(r.restLine()).toBeUndefined();
    expect(calls.opened).toEqual([]);
  });

  it("after the last video the class is done and the run forgotten", async () => {
    const { r, calls } = runner(twoVideos(30), 1);
    expect(r.progress()?.nextTitle).toBeUndefined();
    r.finished();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.done).toBe(1);
    expect(calls.opened).toEqual([]);
    expect(data[classSettings.runStorageKey]).toBeUndefined();
  });
});
