import { describe, expect, it } from "vitest";
import { createVersion, removeMove, setSpeed } from "../edit";
import type { Move } from "../../shared/types";
import { encodePlay } from "./link";
import type { PlayPlan } from "./link";
import { decodeWorkout, encodeWorkout, workoutSeconds, workoutUrl } from "./workout";

const plan = (videoId: string, title: string, parts: [number, number, string, number?][], skipped: string[] = []): PlayPlan => ({
  videoId,
  title,
  edited: skipped.length > 0 || parts.some(([, , , speed]) => speed !== undefined),
  segments: parts.map(([start, end, name, speed = 1]) => ({ start, end, name, speed })),
  skipped,
});
const WARM = plan("aaaaaaaaaaa", "Warm-up", [[0, 60, "Neck rolls"], [60, 120, "Arm circles"]]);
const FLOW = plan("bbbbbbbbbbb", "Mobility Flow", [[30, 90, "Hip circles", 0.85], [90, 200, "Cat cow"]], ["Intro"]);
const COOL = plan("ccccccccccc", "Seated Cool-down", [[0, 300, "Forward fold"]]);

describe("workout link", () => {
  it("carries several videos in order, each its own version, and the name", () => {
    const made = encodeWorkout("Weekend Mobility", [WARM, FLOW, COOL]);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.text.startsWith("p=2&n=Weekend+Mobility&v0=aaaaaaaaaaa&t0=Warm-up&s0=")).toBe(true);
    expect(made.leftOut).toEqual([]);
    const read = decodeWorkout(`#${made.text}`);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.workout.name).toBe("Weekend Mobility");
    expect(read.workout.videos).toEqual([WARM, FLOW, COOL]);
    expect(read.workout.leftOut).toEqual([]);
    expect(workoutSeconds(read.workout)).toBeCloseTo(120 + 60 / 0.85 + 110 + 300);
  });

  it("reads a one-video link as a workout of that video", () => {
    const one = encodePlay(FLOW);
    const read = one.ok ? decodeWorkout(one.text) : null;
    expect(read?.ok && read.workout).toEqual({ name: "Mobility Flow", videos: [FLOW], leftOut: [] });
  });

  it("keeps whole videos within the budget and names the ones left out", () => {
    const long = (id: string, title: string): PlayPlan =>
      plan(id, title, Array.from({ length: 40 }, (_, i): [number, number, string] => [i * 10, i * 10 + 9, `Move number ${i} with a longer name`]));
    const made = encodeWorkout("Big", [WARM, long("ddddddddddd", "Long one"), COOL, long("eeeeeeeeeee", "Another long one")], 1500);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.text.length).toBeLessThanOrEqual(1500);
    const read = decodeWorkout(made.text);
    expect(read.ok && read.workout.videos.map((v) => v.title)).toEqual(["Warm-up", "Seated Cool-down"]);
    expect(read.ok && read.workout.leftOut).toEqual(["Long one", "Another long one"]);
    expect(made.leftOut).toEqual(["Long one", "Another long one"]);
  });

  it("refuses a link it cannot read, and an older format number", () => {
    for (const bad of ["", "#p=2&n=x", "#p=2&v0=bad&s0=0-a:x", "#p=9&v0=aaaaaaaaaaa&s0=0-a:x"]) {
      const read = decodeWorkout(bad);
      expect(read.ok).toBe(false);
      if (!read.ok) expect(read.problem).toMatch(/link|video/);
    }
  });
});

describe("workoutUrl", () => {
  const moves = (n: number): Move[] => Array.from({ length: n }, (_, i) => ({ name: `Move ${i + 1}`, start: i * 30, end: i * 30 + 30 }));
  it("builds the calendar link from the extension's cuts and versions", () => {
    const a = moves(5);
    const b = moves(4);
    const made = workoutUrl("https://unrush.example/play/#old", "Weekend Mobility", [
      { videoId: "aaaaaaaaaaa", title: "Warm-up", moves: a, version: removeMove(createVersion("aaaaaaaaaaa", a), 0) },
      { videoId: "bbbbbbbbbbb", title: "Mobility Flow", moves: b, version: setSpeed(createVersion("bbbbbbbbbbb", b), 1, 0.85) },
    ]);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.text.startsWith("https://unrush.example/play/#p=2&n=Weekend+Mobility&")).toBe(true);
    const read = decodeWorkout(made.text.split("#")[1]);
    expect(read.ok && read.workout.videos.map((v) => [v.title, v.segments.length, v.skipped])).toEqual([
      ["Warm-up", 4, ["Move 1"]],
      ["Mobility Flow", 4, []],
    ]);
    expect(read.ok && read.workout.videos[1].segments[1].speed).toBe(0.85);
  });

  it("gives a plain one-video link for one video", () => {
    const made = workoutUrl("https://unrush.example/play/", "Just one", [{ videoId: "aaaaaaaaaaa", title: "Warm-up", moves: moves(2), version: null }]);
    expect(made.ok && made.text.startsWith("https://unrush.example/play/#p=1&v=aaaaaaaaaaa&t=Warm-up&s=")).toBe(true);
  });
});
