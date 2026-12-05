import { describe, expect, it } from "vitest";
import { versionSeconds } from "../../features/classes";
import type { VideoVersion } from "../../features/edit";
import {
  feedIsOn,
  addedLine,
  asksBeforeScheduling,
  describePicker,
  describeSession,
  formatLength,
  hoursMinutes,
  pickedInOrder,
  scheduledLine,
  toggleAll,
} from "./my-week-view";

const v = (id: string, seconds = 600) => ({ videoId: id, title: id, channel: "", durationSeconds: seconds, thumbnailUrl: "" });
const vids = [v("a"), v("b"), v("c", 3723), v("d", 0)];

describe("formatLength", () => {
  it("writes minutes and hours, and nothing for unknown", () => {
    expect(formatLength(1264)).toBe("21:04");
    expect(formatLength(3723)).toBe("1:02:03");
    expect(formatLength(59)).toBe("0:59");
    expect(formatLength(0)).toBe("");
    expect(formatLength(Number.NaN)).toBe("");
  });
});

describe("describePicker", () => {
  it("marks videos already in My Week or with a saved version, and still lets them be picked", () => {
    const view = describePicker(vids, new Set(["b"]), new Set(["a", "b"]), new Set(["b"]));
    expect(view.rows.map((r) => [r.video.videoId, r.inWeek, r.hasVersion, r.checked])).toEqual([
      ["a", false, false, true],
      ["b", true, true, true],
      ["c", false, false, false],
      ["d", false, false, false],
    ]);
    expect(view.picked).toBe(2);
    expect(view.addLabel).toBe("Add 2 videos to Library");
    expect(view.selectAll).toBe("mixed");
    expect(view.rows[2].length).toBe("1:02:03");
  });

  it("says what to do when nothing is picked", () => {
    expect(describePicker(vids, new Set(), new Set())).toMatchObject({ picked: 0, addLabel: "Pick videos to add", selectAll: "off" });
    expect(describePicker(vids, new Set(), new Set(["a", "b", "c", "d"]))).toMatchObject({ addLabel: "Add 4 videos to Library", selectAll: "on" });
  });

  it("shows a video under a minute but never lets it be picked", () => {
    const list = [v("a"), v("s", 20)];
    const view = describePicker(list, new Set(), new Set(["s"]));
    expect(view.rows[1]).toMatchObject({ tooShort: true, checked: false });
    expect([...toggleAll(list, new Set())]).toEqual(["a"]);
    expect(describePicker([v("s", 20)], new Set(), new Set()).anyPickable).toBe(false);
  });
});

describe("toggleAll and pickedInOrder", () => {
  it("picks everything pickable, then nothing", () => {
    const all = toggleAll(vids, new Set());
    expect([...all]).toEqual(["a", "b", "c", "d"]);
    expect([...toggleAll(vids, all)]).toEqual([]);
  });

  it("gives the picked videos in the order they were ticked, and numbers them so", () => {
    expect(pickedInOrder(vids, new Set(["c", "a"])).map((x) => x.videoId)).toEqual(["c", "a"]);
    expect(describePicker(vids, new Set(), new Set(["c", "a"])).rows.map((r) => r.order)).toEqual([2, 0, 1, 0]);
  });
});

describe("addedLine", () => {
  it("counts what was added", () => {
    expect(addedLine(3, 0)).toBe("Added 3 videos to the Library.");
    expect(addedLine(1, 2)).toBe("Added 1 video to the Library.");
    expect(addedLine(0, 2)).toBe("Those videos are already in My Week.");
  });
});

describe("describeSession", () => {
  it("lists the videos in play order with their places, lengths and versions, and the whole length", () => {
    const src = (id: string, seconds: number) => ({ ...v(id, seconds), cutStatus: "not-cut" as const, addedAt: "" });
    const sources = { a: src("a", 600), b: src("b", 1263) };
    const card = describeSession({ id: "s1", name: "Core", sourceIds: ["b", "a", "gone"], updatedAt: "" }, sources, new Set(["a"]));
    expect(card.videos.map((x) => [x.source.videoId, x.place, x.length, x.hasVersion])).toEqual([
      ["b", 1, "21:03", false],
      ["a", 2, "10:00", true],
    ]);
    expect(card.meta).toBe("2 videos · 31:03 · not on a day yet");
  });

  it("counts a saved version's length (60 s of moves at 0.75× is 80 s) and says which days it is on", () => {
    const version = {
      videoId: "a",
      steps: [
        { id: "1", move: { name: "Warm-up", start: 0, end: 60 }, removed: false, speed: 0.75, copyOf: null },
        { id: "2", move: { name: "Talk", start: 60, end: 100 }, removed: true, speed: 1, copyOf: null },
        { id: "3", move: { name: "Warm-up", start: 0, end: 60 }, removed: false, speed: 1, copyOf: "1" },
      ],
    } as unknown as VideoVersion;
    const seconds = versionSeconds(version);
    expect(seconds).toBe(140);
    const src = (id: string, s: number) => ({ ...v(id, s), cutStatus: "not-cut" as const, addedAt: "" });
    const card = describeSession(
      { id: "s1", name: "Core", sourceIds: ["a", "b"], updatedAt: "" },
      { a: src("a", 600), b: src("b", 60) },
      new Set(),
      { a: seconds! },
      ["2026-12-01", "2026-12-05"],
    );
    expect(card.seconds).toBe(200);
    expect(card.meta).toBe("2 videos · 3:20 · on Tue, Sat");
  });

  it("says 'at least' when a video's length is unknown", () => {
    const src = (id: string, s: number) => ({ ...v(id, s), cutStatus: "not-cut" as const, addedAt: "" });
    const card = describeSession({ id: "s1", name: "x", sourceIds: ["a", "b"], updatedAt: "" }, { a: src("a", 600), b: src("b", 0) }, new Set());
    expect(card.meta).toBe("2 videos · at least 10:00 · not on a day yet");
  });
});

describe("issue #97: import order, My versions, the divider", () => {
  it("adds picked videos in the playlist's order, whatever order they were ticked in", async () => {
    const { pickedInListOrder } = await import("./my-week-view");
    expect(pickedInListOrder(vids, new Set(["c", "a"])).map((x) => x.videoId)).toEqual(["a", "c"]);
  });

  it("lists every saved preference once, newest first, also videos not in the Library, with real titles", async () => {
    const { myVersionRows } = await import("./my-week-view");
    const source = { videoId: "CRKmB-78elI", title: "Gentle Yoga (Library)", channel: "Y", durationSeconds: 1208, thumbnailUrl: "cover", cutStatus: "cut" as const, addedAt: "" };
    const rows = myVersionRows(
      [
        { videoId: "k2Aw9vZm_0E", title: "12 Min  Daily   Stretch ", author: "Teacher", durationSeconds: 746 },
        { videoId: "CRKmB-78elI", title: "", author: "", durationSeconds: 0 },
        { videoId: "BPobdbmzY9o", title: "Reset, not saved any more", author: "", durationSeconds: 600 },
      ],
      new Set(["k2Aw9vZm_0E", "CRKmB-78elI", "RiDhzDhsQU8"]),
      { "CRKmB-78elI": source },
      { "k2Aw9vZm_0E": 600 },
    );
    expect(rows.map((r) => [r.video.videoId, r.video.title, r.length, r.inLibrary])).toEqual([
      ["k2Aw9vZm_0E", "12 Min Daily Stretch", "10:00", false],
      ["CRKmB-78elI", "Gentle Yoga (Library)", "20:08", true],
      ["RiDhzDhsQU8", "YouTube video", "", false],
    ]);
    expect(rows[0].video.thumbnailUrl).toBe("https://i.ytimg.com/vi/k2Aw9vZm_0E/mqdefault.jpg");
  });

  it("keeps both panes usable when the Library is resized", async () => {
    const { clampLibraryWidth } = await import("./my-week-view");
    const limits = { min: 300, minCalendar: 560 };
    expect(clampLibraryWidth(420, 1400, limits)).toBe(420);
    expect(clampLibraryWidth(100, 1400, limits)).toBe(300);
    expect(clampLibraryWidth(1200, 1400, limits)).toBe(840);
    expect(clampLibraryWidth(500, 700, limits)).toBe(300);
    expect(clampLibraryWidth(Number.NaN, 1400, limits)).toBe(300);
  });
});

describe("Library QA fixes", () => {
  it("offers Select all only for a list, not for one pasted video (L07)", () => {
    expect(describePicker([v("a")], new Set(), new Set(["a"])).showSelectAll).toBe(false);
    expect(describePicker(vids, new Set(), new Set()).showSelectAll).toBe(true);
  });

  it("shows a video already in the Library with the Library's length, wherever it is previewed (L09)", () => {
    // The playlist page says 23:19, the video's own page (saved in the Library) 23:18.
    const view = describePicker([v("a", 1399), v("b", 600)], new Set(["a"]), new Set(), new Set(), { a: 1398 });
    expect(view.rows.map((r) => r.length)).toEqual(["23:18", "10:00"]);
  });

  it("asks before scheduling a playlist over 90 minutes, and says its length in words (L03)", () => {
    expect(asksBeforeScheduling(90 * 60)).toBe(false);
    expect(asksBeforeScheduling(90 * 60 + 1)).toBe(true);
    expect(hoursMinutes(39229)).toBe("10 h 53 min");
    expect(hoursMinutes(45 * 60 + 59)).toBe("45 min");
  });

  it("says when something was already on that day (L11)", () => {
    expect(scheduledLine("Core", "Saturday", false)).toBe("Core is on Saturday in My Week. To add it to Google Calendar, use ⋯ on its card.");
    expect(scheduledLine("Core", "Saturday", true)).toBe("Core is already on Saturday.");
  });
});

describe("the two panes (hide the calendar, issue 116)", () => {
  it("opens as last left; the first time the calendar is open and the Library only on a wide window", async () => {
    const { readPanes } = await import("./my-week-view");
    expect(readPanes(null, null, true)).toEqual({ calendar: true, library: true });
    expect(readPanes(null, null, false)).toEqual({ calendar: true, library: false });
    expect(readPanes("0", "1", false)).toEqual({ calendar: false, library: true });
    expect(readPanes("1", "0", true)).toEqual({ calendar: true, library: false });
    // Never an empty page: both remembered closed opens the calendar.
    expect(readPanes("0", "0", true)).toEqual({ calendar: true, library: false });
    expect(readPanes("0", null, false)).toEqual({ calendar: true, library: false });
  });

  it("shows one pane at a time on a narrow window: the one just asked for (the weekend is never covered)", async () => {
    const { fitPanes, togglePane } = await import("./my-week-view");
    const both = { calendar: true, library: true };
    const cal = { calendar: true, library: false };
    const lib = { calendar: false, library: true };
    expect(fitPanes(both, false)).toEqual(both);
    expect(fitPanes(both, true)).toEqual(cal);
    expect(fitPanes(both, true, "library")).toEqual(lib);
    expect(fitPanes(lib, true, "calendar")).toEqual(lib);
    // The header buttons switch: Library from the calendar shows the Library; Library again goes back.
    expect(fitPanes(togglePane(cal, "library"), true, "library")).toEqual(lib);
    expect(fitPanes(togglePane(lib, "library"), true, "library")).toEqual(cal);
    expect(fitPanes(togglePane(lib, "calendar"), true, "calendar")).toEqual(cal);
  });

  it("My Week | Library are two switches: one or both on, never none, never swapped", async () => {
    const { dualToggle, fitPanes } = await import("./my-week-view");
    const both = { calendar: true, library: true };
    const cal = { calendar: true, library: false };
    const lib = { calendar: false, library: true };
    expect(dualToggle(cal, "library")).toEqual(both);
    expect(dualToggle(lib, "calendar")).toEqual(both);
    expect(dualToggle(both, "library")).toEqual(cal);
    expect(dualToggle(both, "calendar")).toEqual(lib);
    expect(dualToggle(cal, "calendar")).toEqual(cal);
    expect(dualToggle(lib, "library")).toEqual(lib);
    // Narrow window: the one clicked shows, alone.
    expect(fitPanes(dualToggle(cal, "library"), true, "library")).toEqual(lib);
  });

  it("Calendar / Library always show the view clicked, never hide it", async () => {
    const { fitPanes, showPane } = await import("./my-week-view");
    const both = { calendar: true, library: true };
    const cal = { calendar: true, library: false };
    const lib = { calendar: false, library: true };
    expect(showPane(lib, "library")).toEqual(lib);
    expect(showPane(cal, "calendar")).toEqual(cal);
    expect(showPane(lib, "calendar")).toEqual(both);
    expect(showPane(cal, "library")).toEqual(both);
    expect(showPane(both, "library")).toEqual(lib);
    expect(showPane(both, "calendar")).toEqual(cal);
    // Narrow window: the one clicked shows, alone.
    expect(fitPanes(showPane(lib, "calendar"), true, "calendar")).toEqual(cal);
    expect(fitPanes(showPane(cal, "library"), true, "library")).toEqual(lib);
  });

  it("toggles one pane, and hiding the last open one shows the other", async () => {
    const { togglePane } = await import("./my-week-view");
    const both = { calendar: true, library: true };
    expect(togglePane(both, "calendar")).toEqual({ calendar: false, library: true });
    expect(togglePane(both, "library")).toEqual({ calendar: true, library: false });
    expect(togglePane({ calendar: false, library: true }, "calendar")).toEqual(both);
    expect(togglePane({ calendar: false, library: true }, "library")).toEqual({ calendar: true, library: false });
    expect(togglePane({ calendar: true, library: false }, "calendar")).toEqual({ calendar: false, library: true });
  });

  it("folds a pane when the divider is dropped at the far left or far right", async () => {
    const { splitDrop } = await import("./my-week-view");
    expect(splitDrop(40, 1400, 120)).toBe("calendar");
    expect(splitDrop(0, 1400, 120)).toBe("calendar");
    expect(splitDrop(1300, 1400, 120)).toBe("library");
    expect(splitDrop(1450, 1400, 120)).toBe("library");
    expect(splitDrop(700, 1400, 120)).toBeNull();
    expect(splitDrop(121, 1400, 120)).toBeNull();
  });
});

describe("Workouts list and card titles (issue 118)", () => {
  const src = { a: { videoId: "a", title: "Daily Stretch", channel: "", durationSeconds: 600, thumbnailUrl: "", cutStatus: "not-cut" as const, addedAt: "" } };
  const session = (name: string, ids = ["a"]) => ({ id: "s", name, sourceIds: ids, updatedAt: "" });

  it("shows a one-video workout FitQ named under its video's title; a name the user gave is kept", async () => {
    const { cardTitle } = await import("./my-week-view");
    expect(cardTitle(session("New workout 3"), src)).toBe("Daily Stretch");
    expect(cardTitle(session("New workout"), src)).toBe("Daily Stretch");
    expect(cardTitle(session("Morning flow"), src)).toBe("Morning flow");
    expect(cardTitle(session("New workout 2", ["a", "a"]), src)).toBe("New workout 2");
  });

  it("lists one-video workouts under Workouts only once renamed; several videos always", async () => {
    const { listedInWorkouts } = await import("./my-week-view");
    expect(listedInWorkouts(session("New workout 3"), src)).toBe(false);
    expect(listedInWorkouts(session("Daily Stretch"), src)).toBe(false);
    expect(listedInWorkouts(session("Morning flow"), src)).toBe(true);
    expect(listedInWorkouts(session("New workout", ["a", "a"]), src)).toBe(true);
    // Schedule on a playlist makes a workout that is exactly that playlist: it is not listed a second time.
    const lists = { PL: { title: "Morning Yoga", videoIds: ["a", "a"] } };
    expect(listedInWorkouts(session("Morning Yoga", ["a", "a"]), src, lists)).toBe(false);
    expect(listedInWorkouts(session("My Yoga", ["a", "a"]), src, lists)).toBe(true);
  });

  it("shows Create workout only from two ticks (or while adding to a day)", async () => {
    const { showsCreateBar } = await import("./my-week-view");
    expect(showsCreateBar(0, false)).toBe(false);
    expect(showsCreateBar(1, false)).toBe(false);
    expect(showsCreateBar(2, false)).toBe(true);
    expect(showsCreateBar(0, true)).toBe(true);
  });
});

describe("calendar card actions (issue 118)", () => {
  it("show on keyboard focus as well as hover, over the cover so the card never changes size", async () => {
    // As in src/shared/tokens.test.ts: node's fs, without node's types in this project.
    const fsName = "node:fs";
    const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync(path: string, encoding: "utf8"): string };
    const css = fs.readFileSync("public/week.html", "utf8");
    expect(css).toMatch(/\.wk-card:focus-within \.wk-card-actions/);
    expect(css).toMatch(/\.wk-card:hover \.wk-card-actions/);
    const block = css.slice(css.indexOf("Start (play) and ⋯"), css.indexOf(".wk-card:hover .wk-card-actions"));
    expect(block).toMatch(/position: absolute/);
    expect(block).toMatch(/opacity: 0/);
  });
});

describe("feedIsOn (card ⋯: Add to Google Calendar only while the subscribe feed is off)", () => {
  const key = "a".repeat(43);
  it("is on only with a well-formed key and on === true, like loadFeed in PR 146", () => {
    expect(feedIsOn({ key, on: true })).toBe(true);
    expect(feedIsOn({ key, on: true, last: "x" })).toBe(true);
    expect(feedIsOn({ key, on: false })).toBe(false);
    expect(feedIsOn({ key, on: "true" })).toBe(false);
    expect(feedIsOn({ key: "short", on: true })).toBe(false);
    expect(feedIsOn({ on: true })).toBe(false);
    expect(feedIsOn(undefined)).toBe(false);
    expect(feedIsOn(null)).toBe(false);
  });
});
