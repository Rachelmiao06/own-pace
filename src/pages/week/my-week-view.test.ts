import { describe, expect, it } from "vitest";
import { versionSeconds } from "../../features/classes";
import type { VideoVersion } from "../../features/edit";
import { addedLine, describePicker, describeSession, formatLength, pickedInOrder, toggleAll } from "./my-week-view";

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
    expect(view.sessionLabel).toBe("Add 2 as a new session");
    expect(view.selectAll).toBe("mixed");
    expect(view.rows[2].length).toBe("1:02:03");
  });

  it("says what to do when nothing is picked", () => {
    expect(describePicker(vids, new Set(), new Set())).toMatchObject({ picked: 0, sessionLabel: "Pick videos to add", selectAll: "off" });
    expect(describePicker(vids, new Set(), new Set(["a", "b", "c", "d"]))).toMatchObject({ sessionLabel: "Add 4 as a new session", selectAll: "on" });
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
