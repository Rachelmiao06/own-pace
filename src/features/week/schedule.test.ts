import { describe, expect, it } from "vitest";
import { addWeeks, isoDay, weekOf } from "./dates";
import {
  addSessionVideo,
  addSources,
  createSession,
  moveSessionVideo,
  removeSessionVideo,
  daysOf,
  deleteSession,
  emptyWeek,
  moveOccurrence,
  occurrencesOn,
  readWeek,
  removeOccurrence,
  renameSession,
  restoreOccurrence,
  scheduleSession,
  scheduleVideo,
  sessionLength,
  setGoal,
  setStartTime,
} from "./model";
import type { VideoFacts, WeekData } from "./types";

const NOW = new Date("2026-12-03T10:00:00Z");
const video = (id: string, seconds = 600): VideoFacts => ({
  videoId: id.padEnd(11, "x"),
  title: `Video ${id}`,
  channel: "Teacher",
  durationSeconds: seconds,
  thumbnailUrl: "",
});
const A = video("a", 600);
const B = video("b", 1200);
const TUE = "2026-12-01";
const SAT = "2026-12-05";
const SUN = "2026-12-06";

function withSession(): WeekData {
  return createSession(emptyWeek(), [A, B], "Core", "s1", NOW).week;
}

describe("scheduling a session", () => {
  it("puts one saved session on Tuesday and Saturday: two occurrences, one session", () => {
    let week = withSession();
    week = scheduleSession(week, "s1", TUE, "o1").week;
    week = scheduleSession(week, "s1", SAT, "o2").week;
    expect(week.occurrences).toEqual([
      { id: "o1", sessionId: "s1", date: TUE },
      { id: "o2", sessionId: "s1", date: SAT },
    ]);
    expect(Object.keys(week.sessions)).toEqual(["s1"]);
    expect(daysOf(week, "s1")).toEqual([TUE, SAT]);
  });

  it("lets a day hold several sessions", () => {
    let week = createSession(withSession(), [B], "Stretch", "s2", NOW).week;
    week = scheduleSession(week, "s1", TUE, "o1").week;
    week = scheduleSession(week, "s2", TUE, "o2").week;
    expect(occurrencesOn(week, TUE).map((o) => o.sessionId)).toEqual(["s1", "s2"]);
  });

  it("the same session on the same day twice gives back the first entry (QA L01)", () => {
    const first = scheduleSession(withSession(), "s1", TUE, "o1");
    const again = scheduleSession(first.week, "s1", TUE, "o2");
    expect(again.week).toBe(first.week);
    expect(again.occurrence?.id).toBe("o1");
  });

  it("refuses a missing session or a date that is not a day", () => {
    const week = withSession();
    expect(scheduleSession(week, "gone", TUE, "o1")).toEqual({ week, occurrence: null });
    expect(scheduleSession(week, "s1", "next tuesday", "o1")).toEqual({ week, occurrence: null });
  });

  it("makes an Unscheduled video a one-video session on that day", () => {
    const base = addSources(emptyWeek(), [A, B], NOW).week;
    const { week, occurrence } = scheduleVideo(base, A.videoId, TUE, { session: "s9", occurrence: "o9" }, NOW);
    expect(week.sessions.s9).toMatchObject({ name: "Video a", sourceIds: [A.videoId] });
    expect(occurrence).toEqual({ id: "o9", sessionId: "s9", date: TUE });
    expect(week.unscheduled).toEqual([B.videoId]);
  });
});

describe("moving and removing", () => {
  it("moves only that occurrence: Saturday to Sunday leaves Tuesday and the session as they were", () => {
    let week = withSession();
    week = scheduleSession(week, "s1", TUE, "o1").week;
    week = scheduleSession(week, "s1", SAT, "o2").week;
    const session = week.sessions.s1;
    const moved = moveOccurrence(week, "o2", SUN);
    expect(moved.occurrences).toEqual([
      { id: "o1", sessionId: "s1", date: TUE },
      { id: "o2", sessionId: "s1", date: SUN },
    ]);
    expect(moved.sessions.s1).toBe(session);
    expect(moveOccurrence(moved, "o2", SUN)).toBe(moved);
    expect(moveOccurrence(moved, "gone", SUN)).toBe(moved);
  });

  it("removes from a day without deleting the session, and Undo puts it back in its place", () => {
    let week = withSession();
    week = scheduleSession(week, "s1", TUE, "o1").week;
    week = scheduleSession(week, "s1", SAT, "o2").week;
    const { week: after, removed, index } = removeOccurrence(week, "o1");
    expect(after.occurrences.map((o) => o.id)).toEqual(["o2"]);
    expect(after.sessions.s1).toBeDefined();
    expect(restoreOccurrence(after, removed!, index)).toEqual(week);
    // Undo after the session was deleted brings nothing back.
    expect(restoreOccurrence(deleteSession(after, "s1"), removed!, index).occurrences).toEqual([]);
  });

  it("deleting a session takes it off every day", () => {
    let week = withSession();
    week = scheduleSession(week, "s1", TUE, "o1").week;
    expect(deleteSession(week, "s1").occurrences).toEqual([]);
  });
});

describe("start times, goals, names", () => {
  it("sorts a day by start time, untimed ones last; a bad time changes nothing", () => {
    let week = createSession(withSession(), [B], "Stretch", "s2", NOW).week;
    week = scheduleSession(week, "s1", TUE, "o1").week;
    week = scheduleSession(week, "s2", TUE, "o2").week;
    week = setStartTime(week, "o2", "07:30");
    expect(occurrencesOn(week, TUE).map((o) => o.id)).toEqual(["o2", "o1"]);
    expect(setStartTime(week, "o1", "25:00")).toBe(week);
    expect(setStartTime(week, "o2", "").occurrences.find((o) => o.id === "o2")).toEqual({ id: "o2", sessionId: "s2", date: TUE });
  });

  it("keeps one goal per day, trimmed; empty removes it", () => {
    let week = setGoal(emptyWeek(), TUE, "  Loosen up after class · 20 min ");
    expect(week.goals).toEqual({ [TUE]: "Loosen up after class · 20 min" });
    expect(setGoal(week, TUE, "Loosen up after class · 20 min")).toBe(week);
    week = setGoal(week, TUE, " ");
    expect(week.goals).toEqual({});
    expect(setGoal(week, "someday", "x")).toBe(week);
  });

  it("renames a session; an empty name keeps the old one; a taken name gets a number", () => {
    let week = createSession(withSession(), [B], "Stretch", "s2", NOW).week;
    week = renameSession(week, "s1", "  Tuesday mobility ", NOW);
    expect(week.sessions.s1.name).toBe("Tuesday mobility");
    expect(renameSession(week, "s1", "  ", NOW)).toBe(week);
    expect(renameSession(week, "s2", "Tuesday mobility", NOW).sessions.s2.name).toBe("Tuesday mobility 2");
  });

  it("reads goals and start times back after a reload", () => {
    let week = scheduleSession(withSession(), "s1", TUE, "o1").week;
    week = setStartTime(setGoal(week, TUE, "Mobility"), "o1", "18:00");
    expect(readWeek(JSON.parse(JSON.stringify(week)))).toEqual(week);
    expect(readWeek({ ...week, goals: { bad: "x", [SAT]: 5 } }).goals).toEqual({});
  });
});

describe("sessionLength", () => {
  it("counts a video's saved version when there is one, else its full length", () => {
    const week = withSession();
    // A: no version, 600 s. B: a version that plays 960 s (for example 720 s of moves at 0.75×).
    expect(sessionLength(week.sessions.s1, week.sources, { [B.videoId]: 960 })).toEqual({ seconds: 1560, fromVersion: 1, unknown: 0 });
    expect(sessionLength(week.sessions.s1, week.sources, {})).toEqual({ seconds: 1800, fromVersion: 0, unknown: 0 });
  });

  it("says how many lengths are unknown", () => {
    const week = createSession(emptyWeek(), [video("z", 0)], "x", "s1", NOW).week;
    expect(sessionLength(week.sessions.s1, week.sources, {})).toEqual({ seconds: 0, fromVersion: 0, unknown: 1 });
  });
});

describe("dates", () => {
  it("gives the local Monday-to-Sunday week of a day", () => {
    expect(weekOf("2026-12-03")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weekOf("2026-12-06")[0]).toBe("2026-11-30");
    expect(weekOf("2026-12-07")[0]).toBe("2026-12-07");
  });

  it("moves by whole weeks across months and years", () => {
    expect(addWeeks("2026-12-29", 1)).toBe("2027-01-05");
    expect(addWeeks("2026-03-02", -1)).toBe("2026-02-23");
  });

  it("uses the local day, not UTC", () => {
    expect(isoDay(new Date(2026, 11, 1, 23, 30))).toBe("2026-12-01");
  });
});

describe("a session's videos (step 3)", () => {
  const C = video("c", 300);
  it("reorders, and a bad place changes nothing", () => {
    const week = createSession(emptyWeek(), [A, B, C], "x", "s1", NOW).week;
    expect(moveSessionVideo(week, "s1", 0, 2, NOW).sessions.s1.sourceIds).toEqual([B.videoId, C.videoId, A.videoId]);
    expect(moveSessionVideo(week, "s1", 0, 5, NOW)).toBe(week);
    expect(moveSessionVideo(week, "s1", 1, 1, NOW)).toBe(week);
  });

  it("adds a video from Unscheduled (it leaves the tray) or a new one (it becomes a source)", () => {
    let week = addSources(createSession(emptyWeek(), [A], "x", "s1", NOW).week, [B], NOW).week;
    week = addSessionVideo(week, "s1", B, NOW);
    expect(week.sessions.s1.sourceIds).toEqual([A.videoId, B.videoId]);
    expect(week.unscheduled).toEqual([]);
    week = addSessionVideo(week, "s1", C, NOW, 0);
    expect(week.sessions.s1.sourceIds).toEqual([C.videoId, A.videoId, B.videoId]);
    expect(week.sources[C.videoId]).toBeDefined();
  });

  it("removes a video; it goes back to Unscheduled unless another session uses it", () => {
    let week = createSession(emptyWeek(), [A, B], "x", "s1", NOW).week;
    week = createSession(week, [B], "y", "s2", NOW).week;
    week = removeSessionVideo(week, "s1", 1, NOW);
    expect(week.sessions.s1.sourceIds).toEqual([A.videoId]);
    expect(week.unscheduled).toEqual([]);
    week = removeSessionVideo(week, "s1", 0, NOW);
    expect(week.unscheduled).toEqual([A.videoId]);
    expect(removeSessionVideo(week, "s1", 3, NOW)).toBe(week);
  });
});

describe("Schedule from YouTube twice (issue #97)", () => {
  it("Saturday then Sunday: one Library entry, one workout, two day entries", async () => {
    const { scheduleVideoFacts } = await import("./model");
    const { libraryItems } = await import("./library");
    const facts = { videoId: "k2Aw9vZm_0E", title: "Gentle Yoga", channel: "Teacher", durationSeconds: 1200, thumbnailUrl: "" };
    const now = new Date("2026-12-03T10:00:00Z");
    const sat = scheduleVideoFacts(emptyWeek(), facts, "2026-12-05", { session: "s1", occurrence: "o1" }, now);
    const sun = scheduleVideoFacts(sat.week, facts, "2026-12-06", { session: "s2", occurrence: "o2" }, now);
    expect(Object.keys(sun.week.sources)).toEqual(["k2Aw9vZm_0E"]);
    expect(libraryItems(sun.week)).toHaveLength(1);
    expect(Object.keys(sun.week.sessions)).toEqual(["s1"]);
    expect(sun.week.occurrences.map((o) => [o.date, o.sessionId])).toEqual([
      ["2026-12-05", "s1"],
      ["2026-12-06", "s1"],
    ]);
    // Saturday again: the same entry back, not a second card.
    expect(scheduleVideoFacts(sun.week, facts, "2026-12-05", { session: "s3", occurrence: "o3" }, now).occurrence?.id).toBe("o1");
  });
});
