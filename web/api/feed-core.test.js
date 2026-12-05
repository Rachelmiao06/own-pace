import { describe, expect, it } from "vitest";
import { feedIdOf, feedPath, readSave } from "./_feed-core.js";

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
});
