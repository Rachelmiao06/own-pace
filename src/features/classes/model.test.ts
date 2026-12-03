import { describe, expect, it } from "vitest";
import { classSettings, classText } from "./content";
import { addVideo, createClass, moveVideo, readClass, removeVideo, renameClass, setRest, updateVideoInfo } from "./model";
import type { WorkoutClass } from "./types";

const t0 = new Date("2026-12-02T10:00:00Z");
const t1 = new Date("2026-12-02T11:00:00Z");
const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
const C = "ccccccccccc";

function withVideos(...ids: string[]): WorkoutClass {
  let cls = createClass("c1", "Morning", t0);
  for (const id of ids) {
    const result = addVideo(cls, id, { title: `Video ${id[0]}` }, t0);
    if (!result.ok) throw new Error(result.problem);
    cls = result.cls;
  }
  return cls;
}

describe("create and rename", () => {
  it("makes an empty class with the default rest", () => {
    expect(createClass("c1", "  Morning   flow ", t0)).toEqual({
      format: classSettings.formatVersion,
      id: "c1",
      name: "Morning flow",
      items: [],
      restSeconds: 30,
      updatedAt: t0.toISOString(),
    });
  });

  it("gives an empty name the default name and shortens a long one", () => {
    expect(createClass("c1", "   ", t0).name).toBe(classText.defaultName);
    expect(renameClass(createClass("c1", "x", t0), "y".repeat(200), t1).name).toHaveLength(classSettings.maxNameLength);
  });

  it("renames and marks the change time", () => {
    const renamed = renameClass(createClass("c1", "Old", t0), "New", t1);
    expect(renamed.name).toBe("New");
    expect(renamed.updatedAt).toBe(t1.toISOString());
  });

  it("keeps rest whole, within limits, and resets a bad one", () => {
    const cls = createClass("c1", "x", t0);
    expect(setRest(cls, 0, t1).restSeconds).toBe(0);
    expect(setRest(cls, 44.6, t1).restSeconds).toBe(45);
    expect(setRest(cls, 99999, t1).restSeconds).toBe(classSettings.maxRestSeconds);
    expect(setRest(cls, -5, t1).restSeconds).toBe(30);
    expect(setRest(cls, Number.NaN, t1).restSeconds).toBe(30);
  });
});

describe("add, remove, reorder", () => {
  it("adds by id or by link, at the end, with display facts", () => {
    const cls = createClass("c1", "x", t0);
    const first = addVideo(cls, A, { title: " Hips ", creator: "Ana", durationSeconds: 600 }, t1);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = addVideo(first.cls, `https://youtu.be/${B}`, {}, t1);
    expect(second.ok && second.cls.items).toEqual([
      { videoId: A, title: "Hips", creator: "Ana", durationSeconds: 600 },
      { videoId: B, title: "", creator: "", durationSeconds: 0 },
    ]);
    expect(cls.items).toEqual([]);
  });

  it("allows the same video twice", () => {
    expect(withVideos(A, A).items.map((item) => item.videoId)).toEqual([A, A]);
  });

  it("refuses something that is not a YouTube video, and a full class", () => {
    const cls = createClass("c1", "x", t0);
    expect(addVideo(cls, "https://vimeo.com/1", {}, t1)).toEqual({ ok: false, problem: classText.notYouTube });
    const full = withVideos(...Array.from({ length: classSettings.maxItems }, () => A));
    expect(addVideo(full, B, {}, t1)).toEqual({ ok: false, problem: classText.full });
  });

  it("removes one video by place and ignores a bad place", () => {
    const cls = withVideos(A, B, C);
    expect(removeVideo(cls, 1, t1).items.map((item) => item.videoId)).toEqual([A, C]);
    expect(removeVideo(cls, 3, t1)).toBe(cls);
    expect(removeVideo(cls, -1, t1)).toBe(cls);
  });

  it("moves a video to a new place both ways and ignores a bad place", () => {
    const cls = withVideos(A, B, C);
    expect(moveVideo(cls, 0, 2, t1).items.map((item) => item.videoId)).toEqual([B, C, A]);
    expect(moveVideo(cls, 2, 0, t1).items.map((item) => item.videoId)).toEqual([C, A, B]);
    expect(moveVideo(cls, 0, 3, t1)).toBe(cls);
    expect(moveVideo(cls, 1, 1, t1)).toBe(cls);
  });

  it("fills in facts for a video without wiping known ones", () => {
    const cls = updateVideoInfo(withVideos(A, B, A), A, { creator: "Ana", durationSeconds: 300, title: "" }, t1);
    expect(cls.items[0]).toEqual({ videoId: A, title: "Video a", creator: "Ana", durationSeconds: 300 });
    expect(cls.items[2]).toEqual(cls.items[0]);
    expect(cls.items[1].creator).toBe("");
  });
});

describe("readClass", () => {
  it("reads back a saved class", () => {
    const cls = withVideos(A, B);
    expect(readClass(structuredClone(cls))).toEqual(cls);
  });

  it("repairs small problems and refuses what cannot be used", () => {
    const read = readClass({
      format: 1,
      id: "c9",
      name: 7,
      restSeconds: "lots",
      items: [{ videoId: A, title: 3, durationSeconds: -1 }, { videoId: "bad" }, null, "x"],
    });
    expect(read).toEqual({
      format: 1,
      id: "c9",
      name: classText.defaultName,
      items: [{ videoId: A, title: "", creator: "", durationSeconds: 0 }],
      restSeconds: 30,
      updatedAt: new Date(0).toISOString(),
    });
    expect(readClass({ format: 2, id: "c1", items: [] })).toBeNull();
    expect(readClass({ format: 1, id: "", items: [] })).toBeNull();
    expect(readClass("nope")).toBeNull();
  });
});
