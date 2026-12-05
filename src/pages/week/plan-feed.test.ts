import { describe, expect, it } from "vitest";
import type { WeekData } from "../../features/week";
import { nextPlanned, whenLabel } from "./plan-feed";

const week = {
  format: 1,
  sources: { v1: { videoId: "v1", title: "Yoga flow", durationSeconds: 1800 } },
  unscheduled: [],
  sessions: { s1: { id: "s1", name: "", sourceIds: ["v1"], updatedAt: "" }, empty: { id: "empty", name: "x", sourceIds: [], updatedAt: "" } },
  occurrences: [
    { id: "o0", sessionId: "s1", date: "2026-12-04" },
    { id: "oe", sessionId: "empty", date: "2026-12-05" },
    { id: "o2", sessionId: "s1", date: "2026-12-08", startTime: "07:00" },
    { id: "o1", sessionId: "s1", date: "2026-12-06" },
  ],
  goals: {},
  playlists: {},
} as unknown as WeekData;

describe("nextPlanned", () => {
  it("is the first coming workout with videos, at the default time when it has none", () => {
    expect(nextPlanned(week, "2026-12-05", "08:00")).toMatchObject({ date: "2026-12-06", startTime: "08:00" });
    expect(nextPlanned(week, "2026-12-05")).toMatchObject({ date: "2026-12-06" });
    expect(nextPlanned(week, "2026-12-05")?.startTime).toBeUndefined();
    expect(nextPlanned(week, "2026-12-07", "08:00")).toMatchObject({ date: "2026-12-08", startTime: "07:00" });
    expect(nextPlanned(week, "2026-12-09")).toBeNull();
  });
});

describe("whenLabel", () => {
  it("names the day and time, or says all day", () => {
    expect(whenLabel("2026-12-06", "08:00")).toBe("Sun, Dec 6, 8:00 AM");
    expect(whenLabel("2026-12-06")).toBe("Sun, Dec 6 (all day)");
  });
});
