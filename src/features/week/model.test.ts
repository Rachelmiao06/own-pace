import { describe, expect, it } from "vitest";
import { addSources, createSession, deleteSession, emptyWeek, isDefaultName, isUsed, listSessions, readWeek, removeFromTray, sessionName, setCutStatuses, traySources } from "./model";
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
      sessions: { s1: { id: "s1", name: "Tue", sourceIds: [A.videoId], updatedAt: "" } },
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
    week.sessions.s1 = { id: "s1", name: "Tue", sourceIds: [B.videoId, A.videoId, B.videoId], updatedAt: "x" };
    week.occurrences.push({ id: "o1", sessionId: "s1", date: "2026-12-08", startTime: "07:30" });
    expect(readWeek(JSON.parse(JSON.stringify(week)))).toEqual(week);
    expect(traySources(readWeek(week)).map((s) => s.videoId)).toEqual([A.videoId, B.videoId]);
  });

  it("drops what it cannot read instead of failing", () => {
    const raw = {
      format: 1,
      sources: { bad: { videoId: "no" }, [A.videoId]: { videoId: A.videoId, title: 5, cutStatus: "maybe" } },
      unscheduled: [A.videoId, A.videoId, "ghost", 7],
      sessions: { s1: { id: "s1", sourceIds: [A.videoId, "ghost", 7] }, s2: "x" },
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
    expect(week.sessions.s1.sourceIds).toEqual([A.videoId]);
    expect(week.occurrences).toEqual([{ id: "o3", sessionId: "s1", date: "2026-12-08" }]);
  });

  it("starts empty for nothing, junk or another format", () => {
    for (const raw of [undefined, null, "x", [], { format: 99, sources: {} }]) expect(readWeek(raw)).toEqual(emptyWeek());
  });
});

describe("sessions", () => {
  it("makes a session of whole videos in the picked order, on no day, outside the tray", () => {
    const base = addSources(emptyWeek(), [A], NOW).week;
    const { week, session, added } = createSession(base, [C, A, B], "Yoga For Your Core", "s1", NOW);
    expect(session).toEqual({ id: "s1", name: "Yoga For Your Core", sourceIds: [C.videoId, A.videoId, B.videoId], updatedAt: NOW.toISOString() });
    expect(added).toEqual([C.videoId, B.videoId]);
    // A was loose in the tray; now it is in a session, so the tray is empty.
    expect(week.unscheduled).toEqual([]);
    expect(Object.keys(week.sources).sort()).toEqual([A.videoId, B.videoId, C.videoId].sort());
    expect(week.occurrences).toEqual([]);
  });

  it("names a routine 'New routine', and never gives two the same name", () => {
    let week = createSession(emptyWeek(), [A], "  ", "s1", NOW).week;
    expect(week.sessions.s1.name).toBe("New routine");
    week = createSession(week, [B], "", "s2", NOW).week;
    expect(week.sessions.s2.name).toBe("New routine 2");
    expect(sessionName(week, "Mornings")).toBe("Mornings");
  });

  it("still reads names given before the rename as FlowQ's own (2026-12-06)", () => {
    expect(isDefaultName("New workout")).toBe(true);
    expect(isDefaultName("New workout 3")).toBe(true);
    expect(isDefaultName("New routine 2")).toBe(true);
    expect(isDefaultName("Leg day")).toBe(false);
  });

  it("holds video ids only: the same video in two sessions is one source, played as its one version", () => {
    let week = createSession(emptyWeek(), [A, B], "Tue", "s1", NOW).week;
    week = createSession(week, [B], "Sat", "s2", NOW).week;
    expect(Object.keys(week.sources)).toHaveLength(2);
    expect(Object.keys(week.sessions.s1)).toEqual(["id", "name", "sourceIds", "updatedAt"]);
    expect(isUsed(week, B.videoId)).toBe(true);
  });

  it("deleting a session puts its videos back in the tray and removes its days", () => {
    let week = createSession(emptyWeek(), [A, B], "Tue", "s1", NOW).week;
    week = createSession(week, [B], "Sat", "s2", NOW).week;
    week = { ...week, occurrences: [{ id: "o1", sessionId: "s1", date: "2026-12-08" }] };
    const next = deleteSession(week, "s1");
    expect(next.sessions.s1).toBeUndefined();
    // B is still in "Sat", so only A goes back to the tray.
    expect(next.unscheduled).toEqual([A.videoId]);
    expect(next.occurrences).toEqual([]);
    expect(deleteSession(next, "gone")).toBe(next);
  });

  it("lists sessions newest first", () => {
    let week = createSession(emptyWeek(), [A], "Old", "s1", new Date("2026-12-01T00:00:00Z")).week;
    week = createSession(week, [B], "New", "s2", NOW).week;
    expect(listSessions(week).map((s) => s.name)).toEqual(["New", "Old"]);
  });
});
