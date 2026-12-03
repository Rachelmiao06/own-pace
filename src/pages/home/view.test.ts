import { describe, expect, it } from "vitest";
import type { PracticeEntry } from "../../features/log";
import { homeSettings } from "./content";
import { dayLabel, recentRows, startOfWeek, toRow, weekSummary } from "./view";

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
