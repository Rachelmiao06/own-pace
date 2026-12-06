import { describe, expect, it } from "vitest";
import { popupContent } from "./content";
import { describePopup, popupPicker, readReply, scheduledAt, scheduleNote } from "./view";

describe("toolbar popup view", () => {
  it("on a YouTube video shows the switch in the page's state, with the title", () => {
    expect(describePopup({ on: true, title: "Yoga Morning Fresh" })).toEqual({
      mode: "video",
      on: true,
      title: "Yoga Morning Fresh",
      switchLabel: "FlowQ on this video",
    });
    expect(describePopup({ on: false, title: "x" })).toMatchObject({ mode: "video", on: false });
  });

  it("anywhere else (no content script, YouTube without a video, junk) offers to find a video", () => {
    for (const answer of [undefined, null, {}, { on: "yes" }, "on", 1]) {
      expect(describePopup(answer)).toEqual({
        mode: "elsewhere",
        text: "Open a YouTube workout video to get started.",
        findVideo: "Find a workout video",
      });
    }
  });

  it("keeps a reply without a title as a video with an empty title", () => {
    expect(readReply({ on: false })).toEqual({ on: false, title: "" });
  });

  it("searches YouTube for follow-along workouts (any kind, not only yoga), and offers My Week", () => {
    expect(new URL(popupContent.findVideoUrl).searchParams.get("search_query")).toBe("follow along workout");
    expect(new URL(popupContent.findVideoUrl).host).toBe("www.youtube.com");
    expect(popupContent.openWeek).toBe("Open My Week");
  });
});

describe("toolbar popup Schedule (eval mode F)", () => {
  it("offers Schedule next to Save to Library", () => {
    expect(popupContent.schedule).toBe("Schedule");
    expect(popupContent.addToWeek).toBe("Save to Library");
  });

  it("shows this week, Monday first, with past days not pickable and no way back before this week", () => {
    // Thursday, Dec 3, 2026.
    const week = popupPicker("2026-12-03", 0);
    expect(week.days.map((d) => d.day)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(week.days.filter((d) => d.past).map((d) => d.weekday)).toEqual(["Mon", "Tue", "Wed"]);
    expect(week.days.find((d) => d.isToday)?.day).toBe("2026-12-03");
    expect(week.days[5].label).toBe("Schedule for Sat, Dec 5");
    expect(week.canGoBack).toBe(false);
    const next = popupPicker("2026-12-03", 1);
    expect(next.canGoBack).toBe(true);
    expect(next.days.some((d) => d.past)).toBe(false);
  });

  it("confirms the day, or says it failed when the tab did not answer", () => {
    expect(scheduleNote({ ok: true, date: "2026-12-05" }, "2026-12-05")).toBe("Scheduled for Sat, Dec 5");
    for (const answer of [null, undefined, { ok: false }, "ok"]) expect(scheduleNote(answer, "2026-12-05")).toBe(popupContent.scheduleFailed);
  });

  it("after Schedule, View My Week opens at that day and the new entry; a failed Schedule changes nothing", () => {
    expect(scheduledAt({ ok: true, occurrenceId: "o1", date: "2026-12-05" }, "2026-12-05")).toEqual({ date: "2026-12-05", entry: "o1" });
    expect(scheduledAt({ ok: true }, "2026-12-05")).toEqual({ date: "2026-12-05" });
    expect(scheduledAt({ ok: false, occurrenceId: "o1" }, "2026-12-05")).toBeNull();
    expect(scheduledAt(null, "2026-12-05")).toBeNull();
  });
});

describe("a YouTube video that has no FlowQ yet (open before FlowQ was installed or reloaded)", () => {
  it("offers Refresh page instead of Find a workout", () => {
    expect(describePopup(undefined, "https://www.youtube.com/watch?v=MWBaMd-qNN8")).toEqual({
      mode: "refresh",
      text: "Refresh this page to start FlowQ.",
      button: "Refresh page",
    });
    expect(describePopup(undefined, "https://www.youtube.com/shorts/abc").mode).toBe("refresh");
  });
  it("YouTube without a video, other sites and no address stay Find a workout; an answer wins", () => {
    for (const url of ["https://www.youtube.com/", "https://www.youtube.com/results?search_query=x", "https://example.com/watch?v=x", undefined, "not a url"])
      expect(describePopup(undefined, url).mode).toBe("elsewhere");
    expect(describePopup({ on: true, title: "x" }, "https://www.youtube.com/watch?v=x").mode).toBe("video");
  });
});
