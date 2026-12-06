import { describe, expect, it } from "vitest";
import { foldLine, icsText, icsTimes, weekIcs, weekIcsName } from "./ics";

describe("icsText", () => {
  it("escapes backslash, semicolon, comma and line breaks", () => {
    expect(icsText("a\\b;c,d\ne")).toBe("a\\\\b\\;c\\,d\\ne");
  });
});

describe("foldLine", () => {
  it("keeps short lines and folds long ones at 75 octets with a leading space", () => {
    expect(foldLine("SUMMARY:short")).toBe("SUMMARY:short");
    const folded = foldLine(`DESCRIPTION:${"x".repeat(200)}`);
    const parts = folded.split("\r\n");
    expect(parts[0]).toHaveLength(75);
    expect(parts.slice(1).every((p) => p.startsWith(" ") && p.length <= 75)).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(`DESCRIPTION:${"x".repeat(200)}`);
  });

  it("never splits a character (Chinese titles, emoji)", () => {
    const line = `SUMMARY:${"太极拳📱".repeat(20)}`;
    const parts = foldLine(line).split("\r\n");
    const enc = new TextEncoder();
    expect(parts.every((p) => enc.encode(p).length <= 75)).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(line);
  });
});

describe("icsTimes", () => {
  it("writes all-day events as dates with an exclusive end", () => {
    expect(icsTimes("2026-12-31", undefined, 30)).toEqual(["DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101"]);
  });

  it("writes timed events in UTC from local time", () => {
    const [start, end] = icsTimes("2026-12-07", "07:30", 45);
    const local = new Date(2026, 11, 7, 7, 30);
    const expected = local.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    expect(start).toBe(`DTSTART:${expected}`);
    const endLocal = new Date(2026, 11, 7, 8, 15);
    expect(end).toBe(`DTEND:${endLocal.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "")}`);
  });
});

describe("weekIcs", () => {
  const text = weekIcs(
    [
      { id: "o1", title: "Mobility flow · FlowQ", date: "2026-12-07", startTime: "07:30", minutes: 42, details: "📱 Play on your phone:\nhttps://x/play/#p=2&n=A,B" },
      { id: "o2", title: "Core in 15 · FlowQ", date: "2026-12-08", minutes: 15, details: "" },
    ],
    new Date(Date.UTC(2026, 11, 5, 12, 0, 0)),
  );

  it("is one calendar with one event per day, CRLF line ends", () => {
    expect(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(text).toContain("UID:o1-20261207@fitq.my-week");
    expect(text).toContain("DTSTAMP:20261205T120000Z");
    expect(text).toContain("DTSTART;VALUE=DATE:20261208");
    expect(text.replace(/\r\n /g, "")).toContain("DESCRIPTION:📱 Play on your phone:\\nhttps://x/play/#p=2&n=A\\,B");
  });

  it("is empty of events for an empty week", () => {
    expect(weekIcs([])).not.toContain("BEGIN:VEVENT");
  });
});

describe("weekIcsName", () => {
  it("names the week", () => {
    expect(weekIcsName("2026-12-07", "2026-12-13")).toBe("FlowQ week Dec 7-13.ics");
    expect(weekIcsName("2026-11-30", "2026-12-06")).toBe("FlowQ week Nov 30-Dec 6.ics");
  });
});

describe("weekIcs as a feed", () => {
  it("names the calendar and asks for hourly refresh", () => {
    const text = weekIcs([], new Date(), { name: "FlowQ", description: "Your FlowQ workouts" });
    expect(text).toContain("X-WR-CALNAME:FlowQ\r\n");
    expect(text).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT1H\r\n");
  });
});
