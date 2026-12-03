import { describe, expect, it } from "vitest";
import { pickerWeek, shortDayLabel } from "./dates";
import { addSources, createSession, emptyWeek, scheduleVideoFacts } from "./model";
import type { VideoFacts } from "./types";

const NOW = new Date("2026-12-03T10:00:00Z");
const V: VideoFacts = { videoId: "jBIo5yCt__E", title: "30 min Beginner Yoga Flow", channel: "Yoga With Kassandra", durationSeconds: 1800, thumbnailUrl: "" };

describe("the Schedule date picker", () => {
  it("shows this week, Monday first, today marked and the days before it not pickable", () => {
    const { days, label } = pickerWeek("2026-12-03", 0);
    expect(days.map((d) => `${d.weekday} ${d.date}`)).toEqual(["Mon 30", "Tue 1", "Wed 2", "Thu 3", "Fri 4", "Sat 5", "Sun 6"]);
    expect(days.find((d) => d.isToday)?.day).toBe("2026-12-03");
    expect(days.filter((d) => d.past).map((d) => d.day)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(label).toBe("Nov 30 – Dec 6");
  });

  it("goes to other weeks, across months and years", () => {
    const next = pickerWeek("2026-12-03", 4);
    expect(next.days[0].day).toBe("2026-12-28");
    expect(next.days[6].day).toBe("2027-01-03");
    expect(next.label).toBe("Dec 28 – Jan 3");
    expect(next.days.some((d) => d.past || d.isToday)).toBe(false);
  });

  it("confirms with the real date", () => {
    expect(shortDayLabel("2026-12-05")).toBe("Sat, Dec 5");
    expect(shortDayLabel("2027-01-01")).toBe("Fri, Jan 1");
  });
});

describe("scheduling a video from the card", () => {
  it("makes a one-video session on that day, outside the Library", () => {
    const { week, occurrence } = scheduleVideoFacts(emptyWeek(), V, "2026-12-05", { session: "s1", occurrence: "o1" }, NOW);
    expect(week.sessions.s1).toMatchObject({ name: V.title, sourceIds: [V.videoId] });
    expect(occurrence).toEqual({ id: "o1", sessionId: "s1", date: "2026-12-05" });
    expect(week.unscheduled).toEqual([]);
    expect(week.sources[V.videoId].title).toBe(V.title);
  });

  it("reuses the video's own one-video session on a second Schedule (no duplicate sessions)", () => {
    let week = scheduleVideoFacts(emptyWeek(), V, "2026-12-05", { session: "s1", occurrence: "o1" }, NOW).week;
    week = scheduleVideoFacts(week, V, "2026-12-08", { session: "s2", occurrence: "o2" }, NOW).week;
    expect(Object.keys(week.sessions)).toEqual(["s1"]);
    expect(week.occurrences.map((o) => `${o.sessionId}@${o.date}`)).toEqual(["s1@2026-12-05", "s1@2026-12-08"]);
  });

  it("scheduling the same video on the same day again gives back the entry that is there", () => {
    const first = scheduleVideoFacts(emptyWeek(), V, "2026-12-05", { session: "s1", occurrence: "o1" }, NOW);
    const again = scheduleVideoFacts(first.week, V, "2026-12-05", { session: "s2", occurrence: "o2" }, NOW);
    expect(again.occurrence?.id).toBe("o1");
    expect(again.week.occurrences).toHaveLength(1);
  });

  it("takes a saved Library video onto the day; a bigger session with it is left alone", () => {
    let week = addSources(emptyWeek(), [V], NOW).week;
    week = createSession(week, [V, { ...V, videoId: "aaaaaaaaaaa" }], "Big", "s0", NOW).week;
    week = addSources({ ...week, unscheduled: [V.videoId] }, [], NOW).week;
    const next = scheduleVideoFacts(week, V, "2026-12-05", { session: "s1", occurrence: "o1" }, NOW).week;
    expect(next.unscheduled).toEqual([]);
    expect(next.sessions.s0.sourceIds).toHaveLength(2);
    expect(next.sessions.s1.sourceIds).toEqual([V.videoId]);
  });

  it("does nothing for a bad date or id", () => {
    const week = emptyWeek();
    expect(scheduleVideoFacts(week, V, "Saturday", { session: "s", occurrence: "o" }, NOW).occurrence).toBeNull();
    expect(scheduleVideoFacts(week, { ...V, videoId: "x" }, "2026-12-05", { session: "s", occurrence: "o" }, NOW).occurrence).toBeNull();
  });
});
