import { describe, expect, it } from "vitest";
import { addedLine, describePicker, formatLength, toggleAll } from "./view";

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
  it("marks videos already in My Week and never counts them as picked", () => {
    const view = describePicker(vids, new Set(["b"]), new Set(["a", "b"]));
    expect(view.rows.map((r) => [r.video.videoId, r.inWeek, r.checked])).toEqual([
      ["a", false, true],
      ["b", true, false],
      ["c", false, false],
      ["d", false, false],
    ]);
    expect(view.picked).toBe(1);
    expect(view.addLabel).toBe("Add 1 video");
    expect(view.selectAll).toBe("mixed");
    expect(view.rows[2].length).toBe("1:02:03");
  });

  it("says what to do when nothing is picked, and when everything is already in My Week", () => {
    expect(describePicker(vids, new Set(), new Set())).toMatchObject({ picked: 0, addLabel: "Pick videos to add", selectAll: "off" });
    expect(describePicker([v("a")], new Set(["a"]), new Set()).anyPickable).toBe(false);
    expect(describePicker(vids, new Set(["d"]), new Set(["a", "b", "c"]))).toMatchObject({ addLabel: "Add 3 videos", selectAll: "on" });
  });
});

describe("too short", () => {
  it("shows a video under a minute but never lets it be picked", () => {
    const list = [v("a"), v("s", 20)];
    const view = describePicker(list, new Set(), new Set(["s"]));
    expect(view.rows[1]).toMatchObject({ tooShort: true, locked: true, checked: false });
    expect([...toggleAll(list, new Set(), new Set())]).toEqual(["a"]);
    expect(describePicker(list, new Set(["a"]), new Set()).anyPickable).toBe(false);
  });
});

describe("toggleAll", () => {
  it("picks every pickable video, then none", () => {
    const all = toggleAll(vids, new Set(["b"]), new Set());
    expect([...all]).toEqual(["a", "c", "d"]);
    expect([...toggleAll(vids, new Set(["b"]), all)]).toEqual([]);
    expect([...toggleAll(vids, new Set(), new Set(["a"]))]).toEqual(["a", "b", "c", "d"]);
  });
});

describe("addedLine", () => {
  it("counts what was added", () => {
    expect(addedLine(3, 0)).toBe("Added 3 videos to Unscheduled.");
    expect(addedLine(1, 2)).toBe("Added 1 video to Unscheduled.");
    expect(addedLine(0, 2)).toBe("Every video here is already in My Week.");
  });
});
