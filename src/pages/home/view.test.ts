import { describe, expect, it } from "vitest";
import type { PracticeEntry } from "../../features/log";
import { homeSettings, libraryText } from "./content";
import { classRow, classTotal, dayLabel, recentRows, startOfWeek, toRow, versionRows, weekSummary } from "./view";

// Wednesday 2 December 2026, 15:30 local time.
const NOW = new Date(2026, 11, 2, 15, 30).getTime();
const at = (month: number, day: number, hour = 9, year = 2026): number => new Date(year, month, day, hour).getTime();

const entry = (startedAt: number, overrides: Partial<PracticeEntry> = {}): PracticeEntry => ({
  videoId: "abc123",
  title: "Gentle morning flow",
  author: "Some creator",
  startedAt,
  minutes: 20,
  movesDone: 9,
  movesTotal: 12,
  ...overrides,
});

describe("this week", () => {
  it("starts on Monday at local midnight", () => {
    expect(startOfWeek(NOW)).toBe(new Date(2026, 10, 30).getTime());
    // A Monday is its own week start; a Sunday belongs to the week before.
    expect(startOfWeek(at(10, 30, 0))).toBe(new Date(2026, 10, 30).getTime());
    expect(startOfWeek(at(10, 29, 23))).toBe(new Date(2026, 10, 23).getTime());
  });

  it("counts practices and minutes since Monday only", () => {
    const log = [entry(at(11, 2, 8), { minutes: 15.4 }), entry(at(10, 30, 7), { minutes: 22 }), entry(at(10, 29, 20))];
    expect(weekSummary(log, NOW)).toEqual({ practices: 2, minutes: 37 });
  });

  it("is zero for an empty log", () => {
    expect(weekSummary([], NOW)).toEqual({ practices: 0, minutes: 0 });
  });
});

describe("day labels", () => {
  it("says Today, Yesterday, then a short date", () => {
    expect(dayLabel(at(11, 2, 0), NOW)).toBe("Today");
    expect(dayLabel(at(11, 1, 23), NOW)).toBe("Yesterday");
    expect(dayLabel(at(10, 30), NOW)).toBe("Mon 30 Nov");
  });

  it("adds the year for another year", () => {
    expect(dayLabel(at(11, 28, 9, 2025), NOW)).toBe("Sun 28 Dec 2025");
  });
});

describe("rows", () => {
  it("has the cover, the watch link and short counts", () => {
    expect(toRow(entry(at(11, 2)), NOW)).toEqual({
      title: "Gentle morning flow",
      author: "Some creator",
      day: "Today",
      minutes: "20 min",
      moves: "9 of 12 moves",
      cover: "https://i.ytimg.com/vi/abc123/mqdefault.jpg",
      link: "https://www.youtube.com/watch?v=abc123",
    });
  });

  it("names YouTube when there is no creator", () => {
    expect(toRow(entry(at(11, 2), { author: "" }), NOW).author).toBe("YouTube");
  });

  it("keeps an odd video id from breaking the address", () => {
    expect(toRow(entry(at(11, 2), { videoId: "a/b?c" }), NOW).cover).toBe("https://i.ytimg.com/vi/a%2Fb%3Fc/mqdefault.jpg");
  });

  it("lists newest first, at most recentCount", () => {
    const log = Array.from({ length: homeSettings.recentCount + 5 }, (_, i) => entry(at(10, 1) + i * 1000, { title: `t${i}` }));
    const rows = recentRows(log, NOW);
    expect(rows).toHaveLength(homeSettings.recentCount);
    expect(rows[0].title).toBe(`t${homeSettings.recentCount + 4}`);
  });
});

describe("my versions", () => {
  const info = (videoId: string, updatedAt: number, extra = {}) => ({
    videoId,
    title: "Hip opener",
    author: "Someone",
    changed: 3,
    seconds: 600,
    updatedAt,
    ...extra,
  });

  it("lists the most recently saved first, with cover, changed moves and a link", () => {
    const rows = versionRows([info("aaaaaaaaaaa", 1), info("bbbbbbbbbbb", 2, { changed: 1, title: " " })]);
    expect(rows.map((r) => r.videoId)).toEqual(["bbbbbbbbbbb", "aaaaaaaaaaa"]);
    expect(rows[0]).toEqual({
      videoId: "bbbbbbbbbbb",
      title: "bbbbbbbbbbb",
      author: "Someone",
      changed: "1 changed move",
      cover: homeSettings.coverUrl("bbbbbbbbbbb"),
      link: homeSettings.watchUrl("bbbbbbbbbbb"),
    });
    expect(rows[1].changed).toBe("3 changed moves");
    expect(versionRows([info("ccccccccccc", 1, { changed: 0, author: "" })])[0]).toMatchObject({
      changed: "Original",
      author: "YouTube",
    });
  });
});

describe("classes", () => {
  const cls = {
    id: "c1",
    name: "Morning",
    restSeconds: 30,
    items: [
      { videoId: "aaaaaaaaaaa", title: "Warm up", creator: "A", durationSeconds: 600 },
      { videoId: "bbbbbbbbbbb", title: "", creator: "", durationSeconds: 1200 },
    ],
  };

  it("adds the videos and the rests between them (not after the last)", () => {
    expect(classTotal(cls, {})).toEqual({ seconds: 600 + 1200 + 30, incomplete: false });
  });

  it("counts a video with a saved version as that version", () => {
    expect(classTotal(cls, { bbbbbbbbbbb: 900 }).seconds).toBe(600 + 900 + 30);
  });

  it("says the total is too low when a video's length is not known", () => {
    const unknown = { ...cls, items: [...cls.items, { videoId: "ddddddddddd", title: "", creator: "", durationSeconds: 0 }] };
    expect(classTotal(unknown, {})).toEqual({ seconds: 600 + 1200 + 60, incomplete: true });
    expect(classRow(unknown, {}).meta).toBe("3 videos · at least 31 min");
  });

  it("makes the row: count and length, the rest, each video's title (or id) and length", () => {
    const row = classRow(cls, { aaaaaaaaaaa: 480 });
    expect(row.meta).toBe("2 videos · 29 min");
    expect(row.rest).toBe("30 s rest between videos");
    expect(row.canStart).toBe(true);
    expect(row.items).toEqual([
      { title: "Warm up", creator: "A", length: "8 min, my version", cover: homeSettings.coverUrl("aaaaaaaaaaa") },
      { title: "bbbbbbbbbbb", creator: "", length: "20 min", cover: homeSettings.coverUrl("bbbbbbbbbbb") },
    ]);
  });

  it("an empty class cannot start and shows only its count", () => {
    const row = classRow({ ...cls, items: [], restSeconds: 0 }, {});
    expect(row.meta).toBe("0 videos");
    expect(row.canStart).toBe(false);
    expect(row.rest).toBe("No rest between videos");
  });

  it("writes long lengths in hours and minutes", () => {
    expect(libraryText.length(65, false)).toBe("1 h 5 min");
    expect(libraryText.length(120, false)).toBe("2 h");
    expect(libraryText.length(12, true)).toBe("at least 12 min");
  });
});
