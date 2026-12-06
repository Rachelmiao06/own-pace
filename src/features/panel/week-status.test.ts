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

describe("weekStatus (issue 128)", () => {
  it("a video on days ahead: the next day beside View My Week, with its entry to ring; no Save", () => {
    const s = weekStatus(week(["2026-12-12", "2026-12-04"]), "v1", "2026-12-03");
    expect(s).toEqual({ day: "Fri, Dec 4", date: "2026-12-04", entry: "o1", offerSave: false });
  });

  it("on today: \"Today\"", () => {
    expect(weekStatus(week(["2026-12-03"]), "v1", "2026-12-03").day).toBe("Today");
  });

  it("only on past days, still in the Library: no day (View My Week opens the Library on it), Save not offered", () => {
    expect(weekStatus(week(["2026-11-28"]), "v1", "2026-12-03")).toEqual({ day: "", video: "v1", offerSave: false });
  });

  it("saved with no day: no day, Save not offered", () => {
    const w = emptyWeek();
    w.sources.v1 = source("v1");
    w.unscheduled = ["v1"];
    expect(weekStatus(w, "v1", "2026-12-03")).toEqual({ day: "", video: "v1", offerSave: false });
  });

  it("not in My Week: no day, Save offered", () => {
    expect(weekStatus(week(["2026-12-05"]), "v2", "2026-12-03")).toEqual({ day: "", offerSave: true });
  });
});
