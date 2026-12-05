import { describe, expect, it } from "vitest";
import { createVersion, duplicateStep, removeMove, setSpeed } from "../edit";
import type { Move } from "../../shared/types";
import { decodePlay, encodePlay, planFrom, planSeconds, playUrl, shorten } from "./link";
import type { PlayPlan } from "./link";

// A real cut: the chapters of n0ovhBPs_iM (24-form tai chi, 816 s), read from YouTube on 2026-12-04.
const CHAPTERS: [number, string][] = [
  [0, "Intro"],
  [45, "Part the Wild Horse's Mane on Both Sides 左右野馬分鬃"],
  [68, "White Crane Spreads Its Wings"],
  [109, "Curve Back Arms on Both Sides (Repulse Monkey on Both Sides)"],
  [166, "Grasp the Bird's Tail"],
  [206, "Wave Hands Like Clouds 雲手"],
  [229, "Single Whip 单鞭"],
  [273, "Snake Creeps Down ET"],
  [301, "Jade Lady Weaves Shuttles 左右穿梭"],
  [331, "Turn, Deflect Downward, Parry and Punch"],
  [346, "Apparent Close-up 如封似閉"],
  [423, "Commencing Form"],
  [463, "Brush Knee and Twist Step on Both Sides 左右接膝拗步"],
  [489, "Strum the lute (Play the Pipa) 手揮琵琶"],
  [626, "High Pat on House 高探馬"],
  [633, "Kick with Right Heel 右蹬脚"],
  [642, "Strike Opponent's Ears with Both Fists 双峰買耳"],
  [650, "Turn and Kick with Left Heel 身左蹬脚"],
  [661, "Snake Creeps Down - 左下勢独立"],
  [705, "Needle at Sea Bottom 海底針"],
  [713, "Flash the Arm"],
  [743, "Cross Hands 十字手"],
  [785, "竹內太極拳教室"],
];
const MOVES: Move[] = CHAPTERS.map(([start, name], i) => ({ name, start, end: CHAPTERS[i + 1]?.[0] ?? 816 }));
const ID = "n0ovhBPs_iM";
const TITLE = "24-forms Tai Chi Chuan  Back view right, left 【mirror】竹内太極拳　竹内健二";

/** Intro removed, White Crane at 0.85×, Wave Hands played twice. */
function edited(): PlayPlan {
  let version = createVersion(ID, MOVES);
  version = removeMove(version, 0);
  version = setSpeed(version, 2, 0.85);
  version = duplicateStep(version, 5);
  return planFrom(ID, TITLE, MOVES, version);
}

describe("planFrom", () => {
  it("leaves removed moves out, plays copies again and keeps each speed", () => {
    const plan = edited();
    expect(plan.edited).toBe(true);
    expect(plan.segments[0]).toEqual({ start: 45, end: 68, speed: 1, name: MOVES[1].name });
    expect(plan.segments[1]).toEqual({ start: 68, end: 109, speed: 0.85, name: "White Crane Spreads Its Wings" });
    expect(plan.segments.filter((s) => s.name === "Intro")).toEqual([]);
    expect(plan.segments.filter((s) => s.start === 206)).toHaveLength(2);
    expect(plan.segments).toHaveLength(MOVES.length);
  });

  it("is not edited when it plays like the original cut", () => {
    expect(planFrom(ID, TITLE, MOVES, null).edited).toBe(false);
    expect(planFrom(ID, TITLE, MOVES, createVersion(ID, MOVES)).edited).toBe(false);
  });
});

describe("encodePlay and decodePlay", () => {
  it("round-trips a real edited version, names shortened", () => {
    const plan = edited();
    const made = encodePlay(plan);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const read = decodePlay(`#${made.text}`);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.plan.videoId).toBe(ID);
    expect(read.plan.edited).toBe(true);
    expect(read.plan.title).toBe(shorten(TITLE, 80));
    expect(read.plan.segments.map(({ start, end, speed }) => [start, end, speed])).toEqual(
      plan.segments.map(({ start, end, speed }) => [start, end, speed]),
    );
    expect(read.plan.segments.map((s) => s.name)).toEqual(plan.segments.map((s) => shorten(s.name, 40)));
  });

  it("writes a repeat as a reference, and its speed of its own", () => {
    const plan: PlayPlan = {
      videoId: ID,
      title: "T",
      edited: true,
      segments: [
        { start: 10, end: 20.5, speed: 1, name: "Squats" },
        { start: 30, end: 40, speed: 0.85, name: "Tree pose, right" },
        { start: 10, end: 20.5, speed: 1.2, name: "Squats" },
      ],
    };
    const made = encodePlay(plan);
    expect(made).toEqual({ ok: true, text: "p=1&v=n0ovhBPs_iM&t=T&e=1&s=2s-5p:Squats,8c-b4-2d:Tree+pose%2C+right,_0-3c" });
    const read = made.ok ? decodePlay(made.text) : null;
    expect(read?.ok && read.plan.segments).toEqual(plan.segments);
  });

  it("carries the skipped moves, and still reads a link without them", () => {
    const plan: PlayPlan = { videoId: ID, title: "T", edited: true, segments: [{ start: 45, end: 68, speed: 1, name: "Wild Horse" }], skipped: ["Intro", "A, B: C"] };
    const made = encodePlay(plan);
    expect(made).toEqual({ ok: true, text: "p=1&v=n0ovhBPs_iM&t=T&e=1&s=ci-iw:Wild+Horse&x=Intro,A%2C+B%3A+C" });
    const read = made.ok ? decodePlay(made.text) : null;
    expect(read?.ok && read.plan.skipped).toEqual(["Intro", "A, B: C"]);
    const old = decodePlay("p=1&v=n0ovhBPs_iM&t=T&e=1&s=ci-iw:Wild+Horse");
    expect(old.ok && old.plan.skipped).toEqual([]);
    const broken = decodePlay("p=1&v=n0ovhBPs_iM&s=ci-iw:x&x=Intro,%E0%A4%A,,Outro");
    expect(broken.ok && broken.plan.skipped).toEqual(["Intro", "Outro"]);
  });

  it("leaves the skipped list out rather than going past the link budget", () => {
    const long = "x".repeat(40);
    const plan: PlayPlan = { videoId: ID, title: "T", edited: true, segments: [{ start: 0, end: 5, speed: 1, name: "a" }], skipped: Array(40).fill(long) };
    const made = encodePlay(plan);
    expect(made.ok && made.text).toBe("p=1&v=n0ovhBPs_iM&t=T&e=1&s=0-1e:a");
  });

  it("keeps separators inside names and titles as text", () => {
    const name = "A, B: C & D + E = 100% 'x' (y) ~z.";
    const plan: PlayPlan = { videoId: ID, title: name, edited: false, segments: [{ start: 0, end: 5, speed: 1, name }] };
    const made = encodePlay(plan);
    const read = made.ok ? decodePlay(made.text) : null;
    expect(read?.ok && read.plan.title).toBe(name);
    expect(read?.ok && read.plan.segments[0].name).toBe(name);
    expect(read?.ok && read.plan.edited).toBe(false);
  });

  it("refuses what cannot be played", () => {
    const seg = { start: 0, end: 5, speed: 1, name: "x" };
    expect(encodePlay({ videoId: "nope", title: "", edited: false, segments: [seg] }).ok).toBe(false);
    expect(encodePlay({ videoId: ID, title: "", edited: false, segments: [] }).ok).toBe(false);
    expect(encodePlay({ videoId: ID, title: "", edited: false, segments: [{ ...seg, end: 0 }] }).ok).toBe(false);
  });

  it("never throws on a bad or tampered link", () => {
    for (const bad of [
      undefined,
      "",
      "#",
      "#v=n0ovhBPs_iM",
      "#p=9&v=n0ovhBPs_iM&s=0-a:x",
      "#p=1&v=bad&s=0-a:x",
      "#p=1&v=n0ovhBPs_iM&s=",
      "#p=1&v=n0ovhBPs_iM&s=0-a",
      "#p=1&v=n0ovhBPs_iM&s=a-0:x",
      "#p=1&v=n0ovhBPs_iM&s=_0",
      "#p=1&v=n0ovhBPs_iM&s=0-a:%E0%A4%A",
      "#p=1&v=n0ovhBPs_iM&s=0-a-zz-1:x",
      `#p=1&v=n0ovhBPs_iM&s=${"0-a:x,".repeat(2000)}`,
    ]) {
      const read = decodePlay(bad);
      expect(read.ok).toBe(false);
      if (!read.ok) expect(read.problem).toMatch(/link/);
    }
  });

  it("clamps a speed out of range and names a missing title", () => {
    const read = decodePlay("p=1&v=n0ovhBPs_iM&s=0-a-zz:x");
    expect(read.ok && read.plan.segments[0].speed).toBe(1.5);
    expect(read.ok && read.plan.title).toBe("Your workout");
  });
});

describe("link length", () => {
  it("stays short enough for a calendar event with 20 real moves", () => {
    const moves = MOVES.slice(0, 20);
    const version = setSpeed(removeMove(createVersion(ID, moves), 0), 2, 0.85);
    const made = playUrl("https://unrush.example/play/", planFrom(ID, TITLE, moves, version));
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    // Measured 2026-12-04: 1,220 characters with the page address, much of it the Chinese in the names and title
    // (9 characters each, encoded). The same 20 moves with plain English names of about 20 letters: 662.
    expect(made.text.length).toBeLessThan(1300);
    expect(made.text).toContain("&x=");
  });
});

describe("planSeconds", () => {
  it("counts each part at its own speed", () => {
    const plan: PlayPlan = {
      videoId: ID,
      title: "",
      edited: false,
      segments: [
        { start: 0, end: 60, speed: 1, name: "a" },
        { start: 60, end: 77, speed: 0.85, name: "b" },
      ],
    };
    expect(planSeconds(plan)).toBeCloseTo(80);
  });
});
