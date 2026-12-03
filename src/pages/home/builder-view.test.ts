import { describe, expect, it } from "vitest";
import { classText, createClass, type WorkoutClass } from "../../features/classes";
import { createVersion, duplicateStep, removeMove, setSpeed, type VideoVersion } from "../../features/edit";
import {
  adjustedChanged,
  blockViews,
  blockWeights,
  builderLength,
  builderMeta,
  buildTimeline,
  pointAt,
  readDroppedLink,
  scrubLabel,
  segmentAt,
  startFraction,
  stripKeyMove,
} from "./builder-view";
import { builderSettings, builderText } from "./content";

const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
const C = "ccccccccccc";

function classOf(items: { videoId: string; durationSeconds: number; title?: string }[], rest = 30): WorkoutClass {
  const cls = createClass("c1", "Morning", new Date(2026, 11, 2));
  return {
    ...cls,
    restSeconds: rest,
    items: items.map((i) => ({ videoId: i.videoId, title: i.title ?? "", creator: "", durationSeconds: i.durationSeconds })),
  };
}

describe("block widths", () => {
  it("are proportional to how long each video plays", () => {
    expect(blockWeights([600, 1200, 300])).toEqual([600, 1200, 300]);
  });

  it("draw short and unknown videos at a readable size", () => {
    expect(blockWeights([30, 0])).toEqual([builderSettings.minBlockSeconds, builderSettings.unknownBlockSeconds]);
  });
});

describe("scrubber", () => {
  // 600 s video, 30 s rest, 300 s video, 30 s rest, 0 s (unknown → 600) video.
  const timeline = buildTimeline([600, 300, 0], 30);

  it("lays the class out with rests between videos, not after the last", () => {
    expect(timeline.spans.map((s) => s.kind)).toEqual(["video", "rest", "video", "rest", "video"]);
    expect(timeline.total).toBe(600 + 30 + 300 + 30 + builderSettings.unknownBlockSeconds);
  });

  it("maps a point to the video and the time into it", () => {
    const p = pointAt(timeline, 245 / timeline.total);
    expect(p).toMatchObject({ kind: "video", index: 0 });
    expect(p?.kind === "video" && p.offset).toBeCloseTo(245);
    const q = pointAt(timeline, 700 / timeline.total);
    expect(q).toMatchObject({ kind: "video", index: 1 });
    expect(q?.kind === "video" && q.offset).toBeCloseTo(70);
  });

  it("says Rest inside a rest, with the seconds still to go", () => {
    const p = pointAt(timeline, 610 / timeline.total);
    expect(p).toMatchObject({ kind: "rest", before: 1 });
    expect(scrubLabel(p, ["One", "Two", "Three"])).toBe(builderText.scrubRest("0:20"));
  });

  it("labels a video point with its place, title and clock", () => {
    expect(scrubLabel(pointAt(timeline, 245 / timeline.total), ["Sun salute"])).toBe("1 · Sun salute · 4:05");
  });

  it("clamps to the ends and is empty for an empty class", () => {
    expect(pointAt(timeline, -1)).toMatchObject({ kind: "video", index: 0, offset: 0 });
    expect(pointAt(timeline, 2)).toMatchObject({ kind: "video", index: 2 });
    expect(pointAt(buildTimeline([], 30), 0.5)).toBeNull();
    expect(scrubLabel(null, [])).toBe("");
  });

  it("has no rest spans when the rest is 0", () => {
    expect(buildTimeline([60, 60], 0).spans.map((s) => s.kind)).toEqual(["video", "video"]);
  });

  it("knows where each video starts", () => {
    expect(startFraction(timeline, 0)).toBe(0);
    expect(startFraction(timeline, 1)).toBeCloseTo(630 / timeline.total);
  });

  it("finds the part playing at a time into a version, each part at its speed", () => {
    const seg = (start: number, end: number, speed = 1) => ({ moveIndex: 0, name: "", start, end, speed, stepId: "s", copyNumber: 1, copies: 1, round: 1, rounds: 1 });
    // 10 s at 1×, then 15 s of video at 0.75× (20 s), then 10 s.
    const segments = [seg(0, 10), seg(10, 25, 0.75), seg(25, 35)];
    expect(segmentAt(segments, 5)).toBe(0);
    expect(segmentAt(segments, 29)).toBe(1);
    expect(segmentAt(segments, 31)).toBe(2);
    expect(segmentAt(segments, 999)).toBe(2);
    expect(segmentAt([], 3)).toBe(-1);
  });
});

describe("dropped and pasted links", () => {
  it("reads the first link of a text/uri-list, skipping comments", () => {
    expect(readDroppedLink(`# from a tab\r\nhttps://www.youtube.com/watch?v=${A}&t=30\r\nhttps://youtu.be/${B}`, "")).toEqual({
      ok: true,
      videoId: A,
    });
  });

  it("falls back to text/plain", () => {
    expect(readDroppedLink("", `  https://youtu.be/${B}  `)).toEqual({ ok: true, videoId: B });
    expect(readDroppedLink("", `youtube.com/shorts/${C} is great`)).toEqual({ ok: true, videoId: C });
  });

  it("refuses other links kindly, with the classes feature's reasons", () => {
    expect(readDroppedLink("https://vimeo.com/123", "")).toEqual({ ok: false, problem: classText.notYouTube });
    expect(readDroppedLink("", "https://www.youtube.com/playlist?list=PL123")).toEqual({ ok: false, problem: classText.playlistOnly });
    expect(readDroppedLink("", "")).toEqual({ ok: false, problem: builderText.noLink });
  });
});

describe("keyboard reorder on the strip", () => {
  it("moves one place left or right and stops at the ends", () => {
    expect(stripKeyMove("ArrowRight", 0, 3)).toBe(1);
    expect(stripKeyMove("ArrowLeft", 2, 3)).toBe(1);
    expect(stripKeyMove("ArrowLeft", 0, 3)).toBeNull();
    expect(stripKeyMove("ArrowRight", 2, 3)).toBeNull();
    expect(stripKeyMove("Enter", 1, 3)).toBeNull();
  });
});

describe("class length", () => {
  const moves = [
    { name: "Cat cow", start: 0, end: 60 },
    { name: "Squats", start: 60, end: 120 },
    { name: "Plank", start: 120, end: 180 },
  ];

  it("counts my version: removed parts out, copies in, speed applied, plus rests", () => {
    let version: VideoVersion = createVersion(A, moves); // 180 s
    version = removeMove(version, 2); // 120 s
    version = duplicateStep(version, 1); // 180 s
    version = setSpeed(version, 0, 0.75); // Cat cow 80 s → 200 s
    const cls = classOf([{ videoId: A, durationSeconds: 900 }, { videoId: B, durationSeconds: 600 }], 30);
    const length = builderLength(cls, { [A]: version }, {});
    expect(length.items.map((i) => i.from)).toEqual(["version", "video"]);
    expect(length.totalSeconds).toBeCloseTo(200 + 600 + 30);
    expect(builderMeta(cls, length)).toBe("2 videos · 14 min with rests");
  });

  it("changes when a move is edited", () => {
    const cls = classOf([{ videoId: A, durationSeconds: 900 }], 30);
    const before = builderLength(cls, { [A]: createVersion(A, moves) }, {}).totalSeconds;
    const after = builderLength(cls, { [A]: removeMove(createVersion(A, moves), 0) }, {}).totalSeconds;
    expect(before - after).toBe(60);
  });

  it("borrows a length from the card's list and says at least when one is unknown", () => {
    const cls = classOf([{ videoId: A, durationSeconds: 0 }, { videoId: B, durationSeconds: 0 }], 0);
    const length = builderLength(cls, {}, { [A]: { title: "Flow", author: "Ann", durationSeconds: 1200 } });
    expect(length.totalSeconds).toBe(1200);
    expect(length.incomplete).toBe(true);
    expect(builderMeta(cls, length)).toBe("2 videos · at least 20 min");
    expect(builderMeta(classOf([]), builderLength(classOf([]), {}, {}))).toBe("0 videos");
  });

  it("builds blocks with titles from the class or the card's list, and a dash for an unknown length", () => {
    const cls = classOf([{ videoId: A, durationSeconds: 754, title: "Hips" }, { videoId: B, durationSeconds: 0 }, { videoId: C, durationSeconds: 0 }]);
    const known = { [B]: { title: "Core", author: "Bea", durationSeconds: 0 } };
    const blocks = blockViews(cls, builderLength(cls, {}, known), known);
    expect(blocks.map((b) => b.title)).toEqual(["Hips", "Core", builderText.untitled]);
    expect(blocks.map((b) => b.length)).toEqual(["12:34", builderText.unknownLength, builderText.unknownLength]);
    expect(blocks[1].creator).toBe("Bea");
    expect(blocks[0].cover).toContain(`/vi/${A}/mqdefault.jpg`);
  });
});

describe("changed-moves count after an edit here", () => {
  it("moves the card's count by the difference", () => {
    expect(adjustedChanged(2, 3, 5)).toBe(4);
    expect(adjustedChanged(1, 3, 1)).toBe(0);
    expect(adjustedChanged(undefined, 3, 5)).toBe(5);
  });
});
