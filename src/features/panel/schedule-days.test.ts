import { describe, expect, it } from "vitest";
import { scheduleDays } from "./schedule-days";

describe("scheduleDays (eval F10: the picker opens on the next seven days)", () => {
  it("on a Sunday it starts today, not on the Monday six days ago", () => {
    const { days, label } = scheduleDays("2026-12-06", 0);
    expect(days.map((d) => d.day)).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(days[0]).toMatchObject({ weekday: "Sun", date: "6", isToday: true, past: false });
    expect(days.every((d) => !d.past)).toBe(true);
    expect(label).toBe("Dec 6 – Dec 12");
  });

  it("› moves seven days on, across a month end", () => {
    const { days, label } = scheduleDays("2026-12-28", 1);
    expect(days[0].day).toBe("2027-01-04");
    expect(days[6].day).toBe("2027-01-10");
    expect(days.some((d) => d.isToday)).toBe(false);
    expect(label).toBe("Jan 4 – Jan 10");
  });

  it("across a daylight-saving change it still gives seven different days", () => {
    const { days } = scheduleDays("2026-03-06", 0);
    expect(new Set(days.map((d) => d.day)).size).toBe(7);
    expect(days[6].day).toBe("2026-03-12");
  });
});
