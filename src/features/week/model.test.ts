import { describe, expect, it } from "vitest";
import { addSources, emptyWeek, isUsed, readWeek, removeFromTray, setCutStatuses, traySources } from "./model";
import type { VideoFacts, WeekData } from "./types";

const NOW = new Date("2026-12-03T10:00:00Z");
const video = (id: string, title = `Video ${id}`): VideoFacts => ({
  videoId: id.padEnd(11, "x"),
  title,
  channel: "Teacher",
  durationSeconds: 600,
  thumbnailUrl: `https://i.ytimg.com/vi/${id.padEnd(11, "x")}/mqdefault.jpg`,
});
const A = video("a");
const B = video("b");
const C = video("c");

describe("addSources", () => {
  it("puts new videos at the top of the tray, not cut yet, in the order given", () => {
    const first = addSources(emptyWeek(), [A], NOW).week;
    const { week, added, already } = addSources(first, [B, C], NOW);
    expect(added).toEqual([B.videoId, C.videoId]);
    expect(already).toEqual([]);
    expect(week.unscheduled).toEqual([B.videoId, C.videoId, A.videoId]);
    expect(week.sources[B.videoId]).toEqual({ ...B, cutStatus: "not-cut", addedAt: NOW.toISOString() });
  });

  it("never adds a video twice and reports the ones already there", () => {
    const first = addSources(emptyWeek(), [A], NOW).week;
    const { week, added, already } = addSources(first, [A, B, B], NOW);
    expect(added).toEqual([B.videoId]);
    expect(already).toEqual([A.videoId]);
    expect(week.unscheduled).toEqual([B.videoId, A.videoId]);
  });

  it("fills in missing facts of a video already there, keeps the ones it has", () => {
    const first = addSources(emptyWeek(), [{ ...A, title: "", durationSeconds: 0 }], NOW).week;
    const { week } = addSources(first, [{ ...A, title: "Hips", channel: "Other" }], NOW);
    expect(week.sources[A.videoId]).toMatchObject({ title: "Hips", channel: "Teacher", durationSeconds: 600 });
  });

  it("does not change the week it was given", () => {
    const first = addSources(emptyWeek(), [A], NOW).week;
    const copy = structuredClone(first);
    addSources(first, [B], NOW);
    expect(first).toEqual(copy);
  });

  it("skips anything that is not a video id", () => {
    expect(addSources(emptyWeek(), [{ ...A, videoId: "nope" }], NOW).added).toEqual([]);
  });
});

describe("removeFromTray", () => {
  it("takes a video out and forgets it when no session uses it", () => {
    const week = removeFromTray(addSources(emptyWeek(), [A, B], NOW).week, A.videoId);
    expect(week.unscheduled).toEqual([B.videoId]);
    expect(week.sources[A.videoId]).toBeUndefined();
  });

  it("keeps the source when a session uses it", () => {
    const base = addSources(emptyWeek(), [A], NOW).week;
    const withSession: WeekData = {
      ...base,
      sessions: { s1: { id: "s1", name: "Tue", moves: [{ sourceId: A.videoId, start: 0, end: 60, speed: 1 }], updatedAt: "" } },
    };
    expect(isUsed(withSession, A.videoId)).toBe(true);
    const week = removeFromTray(withSession, A.videoId);
    expect(week.unscheduled).toEqual([]);
    expect(week.sources[A.videoId]).toBeDefined();
  });

  it("gives the same week back for a video not in the tray", () => {
    const week = addSources(emptyWeek(), [A], NOW).week;
    expect(removeFromTray(week, B.videoId)).toBe(week);
  });
});

describe("setCutStatuses", () => {
  it("marks a source cut, and leaves unknown or unchanged ones alone", () => {
    const week = addSources(emptyWeek(), [A, B], NOW).week;
    const next = setCutStatuses(week, { [A.videoId]: "cut", [B.videoId]: "not-cut", zzzzzzzzzzz: "cut" });
    expect(next.sources[A.videoId].cutStatus).toBe("cut");
    expect(next.sources[B.videoId]).toBe(week.sources[B.videoId]);
    expect(setCutStatuses(next, { [A.videoId]: "cut" })).toBe(next);
  });
});

describe("readWeek", () => {
  it("reads back what was saved", () => {
    const week = addSources(emptyWeek(), [A, B], NOW).week;
    week.sessions.s1 = { id: "s1", name: "Tue", moves: [{ sourceId: A.videoId, start: 0, end: 60, speed: 0.75 }], updatedAt: "x" };
    week.occurrences.push({ id: "o1", sessionId: "s1", date: "2026-12-08", startTime: "07:30" });
    expect(readWeek(JSON.parse(JSON.stringify(week)))).toEqual(week);
    expect(traySources(readWeek(week)).map((s) => s.videoId)).toEqual([A.videoId, B.videoId]);
  });

  it("drops what it cannot read instead of failing", () => {
    const raw = {
      format: 1,
      sources: { bad: { videoId: "no" }, [A.videoId]: { videoId: A.videoId, title: 5, cutStatus: "maybe" } },
      unscheduled: [A.videoId, A.videoId, "ghost", 7],
      sessions: { s1: { id: "s1", moves: [{ sourceId: A.videoId, start: 9, end: 3 }, "x"] }, s2: "x" },
      occurrences: [
        { id: "o1", sessionId: "s1", date: "next tuesday" },
        { id: "o2", sessionId: "gone", date: "2026-12-08" },
        { id: "o3", sessionId: "s1", date: "2026-12-08", startTime: "25:00" },
      ],
    };
    const week = readWeek(raw);
    expect(Object.keys(week.sources)).toEqual([A.videoId]);
    expect(week.sources[A.videoId]).toMatchObject({ title: "", cutStatus: "not-cut", thumbnailUrl: A.thumbnailUrl });
    expect(week.unscheduled).toEqual([A.videoId]);
    expect(week.sessions.s1.moves).toEqual([]);
    expect(week.occurrences).toEqual([{ id: "o3", sessionId: "s1", date: "2026-12-08" }]);
  });

  it("starts empty for nothing, junk or another format", () => {
    for (const raw of [undefined, null, "x", [], { format: 99, sources: {} }]) expect(readWeek(raw)).toEqual(emptyWeek());
  });
});
