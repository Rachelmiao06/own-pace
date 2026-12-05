import { describe, expect, it } from "vitest";
import { calendarClient, feedIdOf, feedPath, readSave, seenPath } from "./_feed-core.js";

const ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
const key = "a".repeat(43);

describe("feed rules", () => {
  it("names a feed by a hash of the key, never the key", async () => {
    const id = await feedIdOf(key);
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    expect(id).not.toContain("aaaa");
    expect(feedPath(id)).toBe(`feeds/${id}.ics`);
    expect(await feedIdOf(key)).toBe(id);
  });

  it("accepts a calendar with a good key", () => {
    expect(readSave({ key, ics })).toEqual({ key, ics });
  });

  it("refuses bad keys, non-calendars and huge files", () => {
    expect(readSave({ key: "short", ics }).problem).toBe("bad key");
    expect(readSave({ key: "a/b".repeat(20), ics }).problem).toBe("bad key");
    expect(readSave({ key, ics: "<html>" }).problem).toBe("not a calendar");
    expect(readSave({ key, ics: `BEGIN:VCALENDAR${"x".repeat(300 * 1024)}END:VCALENDAR` }).problem).toBe("calendar too large");
    expect(readSave(null).problem).toBe("body is not JSON");
  });
});

describe("CORS", () => {
  it("lets the extension delete its feed (Stop updating), not only save it", async () => {
    const { corsHeaders } = await import("./_feed-core.js");
    expect(corsHeaders["Access-Control-Allow-Methods"]).toContain("DELETE");
  });

  it("tells calendar apps from web browsers", async () => {
    expect(calendarClient("Google-Calendar-Importer")).toBe("google");
    expect(calendarClient("iOS/18.1 (22B83) dataaccessd/1.0")).toBe("apple");
    expect(calendarClient("macOS/15.1 (24B83) CalendarAgent/1000")).toBe("apple");
    expect(calendarClient("Microsoft Outlook 16.0")).toBe("calendar");
    expect(calendarClient("Mozilla/5.0 (Macintosh) Chrome/131.0")).toBeNull();
    expect(calendarClient("")).toBeNull();
    expect(seenPath(await feedIdOf(key))).toMatch(/^seen\/[a-f0-9]{32}\.json$/);
  });
});
