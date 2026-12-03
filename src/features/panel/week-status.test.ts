import { describe, expect, it } from "vitest";
import { emptyWeek, type WeekData } from "../week";
import { weekStatus } from "./week-status";

const source = (videoId: string) => ({
  videoId,
  title: `Title ${videoId}`,
  channel: "",
  durationSeconds: 600,
  thumbnailUrl: "",
  cutStatus: "not-cut" as const,
  addedAt: "",
});

function week(dates: string[], inLibrary = true): WeekData {
  const w = emptyWeek();
  if (inLibrary) w.sources.v1 = source("v1");
  w.sessions.s1 = { id: "s1", name: "Title v1", sourceIds: ["v1"], updatedAt: "" };
  w.occurrences = dates.map((date, i) => ({ id: `o${i}`, sessionId: "s1", date }));
  return w;
}

describe("weekStatus (L15)", () => {
  it("a video on a day ahead: \"In My Week · Sat, Dec 5\", no Schedule, no Save", () => {
    const s = weekStatus(week(["2026-12-12", "2026-12-05"]), "v1", "2026-12-03");
    expect(s).toEqual({ text: "In My Week · Sat, Dec 5", date: "2026-12-05", offerSchedule: false, offerSave: false });
  });

  it("on today: \"In My Week · today\"", () => {
    expect(weekStatus(week(["2026-12-03"]), "v1", "2026-12-03").text).toBe("In My Week · today");
  });

  it("only on past days, still in the Library: \"In Library\", Schedule offered, Save not", () => {
    expect(weekStatus(week(["2026-11-28"]), "v1", "2026-12-03")).toEqual({ text: "In Library", offerSchedule: true, offerSave: false });
  });

  it("saved with no day: \"In Library\"", () => {
    const w = emptyWeek();
    w.sources.v1 = source("v1");
    w.unscheduled = ["v1"];
    expect(weekStatus(w, "v1", "2026-12-03").text).toBe("In Library");
  });

  it("not in My Week: nothing said, both offered", () => {
    expect(weekStatus(week(["2026-12-05"]), "v2", "2026-12-03")).toEqual({ text: "", offerSchedule: true, offerSave: true });
  });
});
