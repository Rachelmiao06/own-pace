import { describe, expect, it } from "vitest";
import { calendarSettings, eventDates, eventTitle, googleCalendarUrl, sessionDetails, sessionEventTitle } from "./calendar";
import { createSession, emptyWeek } from "./model";
import type { VideoFacts } from "./types";

const NOW = new Date("2026-12-03T10:00:00Z");
const v = (id: string, title: string, seconds: number): VideoFacts => ({ videoId: id.padEnd(11, "x"), title, channel: "", durationSeconds: seconds, thumbnailUrl: "" });

describe("eventDates", () => {
  it("makes an all-day event without a start time (Google's end day is the next day)", () => {
    expect(eventDates("2026-12-01", undefined, 45)).toBe("20261201/20261202");
    expect(eventDates("2026-12-31", undefined, 45)).toBe("20261231/20270101");
    expect(eventDates("2028-02-28", undefined, 45)).toBe("20280228/20280229");
  });

  it("uses the start time and the session's length, rounded up to a minute", () => {
    expect(eventDates("2026-12-01", "07:30", 45)).toBe("20261201T073000/20261201T081500");
    expect(eventDates("2026-12-01", "07:30", 44.2)).toBe("20261201T073000/20261201T081500");
  });

  it("runs across midnight into the next day", () => {
    expect(eventDates("2026-12-31", "23:30", 75)).toBe("20261231T233000/20270101T004500");
  });

  it("uses a default length when the session's is unknown, and ignores a bad time", () => {
    expect(eventDates("2026-12-01", "18:00", 0)).toBe(`20261201T180000/20261201T18${calendarSettings.defaultMinutes}00`);
    expect(eventDates("2026-12-01", "25:00", 30)).toBe("20261201/20261202");
  });

  it("keeps the wall-clock times on a daylight-saving day", () => {
    // 29 March 2026: clocks go forward in Europe overnight. Times are written as wall-clock times; Google reads them in ctz.
    expect(eventDates("2026-03-29", "09:00", 60)).toBe("20260329T090000/20260329T100000");
  });
});

describe("eventTitle", () => {
  it("keeps short titles, tidies spaces, cuts long ones with an ellipsis", () => {
    expect(eventTitle("  Tuesday   mobility ")).toBe("Tuesday mobility");
    const long = "Yoga ".repeat(40);
    const t = eventTitle(long);
    expect(t.length).toBe(calendarSettings.maxTitle);
    expect(t.endsWith("…")).toBe(true);
  });
});

describe("googleCalendarUrl", () => {
  it("builds the prefilled event page with the zone for a timed event", () => {
    const url = new URL(googleCalendarUrl({ title: "Tuesday mobility", date: "2026-12-01", startTime: "07:30", minutes: 45, details: "x", timeZone: "Europe/Berlin" }));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: "TEMPLATE",
      text: "Tuesday mobility",
      dates: "20261201T073000/20261201T081500",
      details: "x",
      ctz: "Europe/Berlin",
    });
  });

  it("gives no zone for an all-day event, and encodes titles with symbols", () => {
    const url = new URL(googleCalendarUrl({ title: "Hips & core · 20 min #2", date: "2026-12-01", minutes: 0, details: "a\nb" }));
    expect(url.searchParams.get("text")).toBe("Hips & core · 20 min #2");
    expect(url.searchParams.get("details")).toBe("a\nb");
    expect(url.searchParams.has("ctz")).toBe(false);
  });

  it("cuts very long details so the link stays short enough", () => {
    const url = googleCalendarUrl({ title: "x", date: "2026-12-01", minutes: 0, details: "y".repeat(5000) });
    expect(new URL(url).searchParams.get("details")!.length).toBe(calendarSettings.maxDetails);
  });
});

describe("sessionEventTitle", () => {
  it("adds ' · FitQ' and cuts a long name before it, never the suffix", () => {
    expect(sessionEventTitle(" Tuesday  mobility ")).toBe("Tuesday mobility · FitQ");
    const t = sessionEventTitle("Yoga ".repeat(40));
    expect(t.length).toBeLessThanOrEqual(calendarSettings.maxTitle);
    expect(t.endsWith("… · FitQ")).toBe(true);
  });
});

describe("sessionDetails", () => {
  const A = v("a", "Warm-up  |  Gentle", 600);
  const B = v("b", "Main class", 1800);
  const week = createSession(emptyWeek(), [A, B], "Tuesday mobility", "s1", NOW).week;

  it("says how to start it, then what it is and the videos in order, without plain video links", () => {
    expect(sessionDetails(week.sessions.s1, week.sources, { [B.videoId]: 1500 })).toBe(
      [
        "▶ Start on your laptop (Chrome with FitQ):",
        `https://www.youtube.com/watch?v=${A.videoId}#unrush-class=s1&i=0`,
        "",
        "2 videos · 35 min",
        "1. Warm-up | Gentle · 10 min",
        "2. Main class · 25 min",
      ].join("\n"),
    );
  });

  it("says 'your saved versions' only when every video has one", () => {
    const text = sessionDetails(week.sessions.s1, week.sources, { [A.videoId]: 300, [B.videoId]: 1500 });
    expect(text.split("\n")[3]).toBe("2 videos · 30 min · your saved versions");
  });

  it("stops with '…and N more' before the text gets too long", () => {
    const many = Array.from({ length: 40 }, (_, i) => v(`v${i}`, "A rather long video title ".repeat(3), 600));
    const big = createSession(emptyWeek(), many, "Long", "s2", NOW).week;
    const text = sessionDetails(big.sessions.s2, big.sources);
    expect(text.length).toBeLessThanOrEqual(calendarSettings.maxDetails);
    expect(text).toMatch(/…and \d+ more$/);
  });

  it("puts the phone link first when there is one", () => {
    const phone = "https://unrush-play.vercel.app/play/#p=2&n=Tuesday";
    const lines = sessionDetails(week.sessions.s1, week.sources, {}, phone).split("\n");
    expect(lines.slice(0, 4)).toEqual(["📱 Start workout on your phone (your saved version):", phone, "", "▶ Start on your laptop (Chrome with FitQ):"]);
  });

  it("leaves out a phone link too long to fit, and never cuts a link", () => {
    const tooLong = `https://unrush-play.vercel.app/play/#${"x".repeat(calendarSettings.maxPhoneLink)}`;
    expect(sessionDetails(week.sessions.s1, week.sources, {}, tooLong)).not.toContain("📱");
    expect(sessionDetails(week.sessions.s1, week.sources, {}, "").split("\n")[0]).toContain("phone link appears");
    const long = `https://unrush-play.vercel.app/play/#${"x".repeat(1500)}`;
    const many = Array.from({ length: 40 }, (_, i) => v(`v${i}`, "A rather long video title ".repeat(3), 600));
    const big = createSession(emptyWeek(), many, "Long", "s3", NOW).week;
    const text = sessionDetails(big.sessions.s3, big.sources, {}, long);
    expect(text).toContain(long);
    expect(text.length).toBeLessThanOrEqual(calendarSettings.maxDetails);
  });

  it("is empty for a session without videos", () => {
    expect(sessionDetails({ id: "s", name: "x", sourceIds: [], updatedAt: "" }, {})).toBe("");
  });
});
