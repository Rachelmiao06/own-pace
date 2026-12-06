import { describe, expect, it } from "vitest";
import { changesOf, planFrom } from "../../features/play";
import type { VideoVersion } from "../../features/edit";
import type { Move } from "../../shared/types";
import type { Change } from "../../features/play";
import { versionLines, versionParts, versionSummary } from "./version-summary";

const moves: Move[] = [
  { name: "Intro and welcome", start: 0, end: 30, kind: "talk" },
  { name: "Hip circles", start: 30, end: 90 },
  { name: "Low lunge right", start: 90, end: 150 },
  { name: "Low lunge left", start: 150, end: 210 },
];
const step = (i: number, extra: Partial<VideoVersion["steps"][number]> = {}): VideoVersion["steps"][number] => ({
  id: `s${i}`,
  move: moves[i],
  removed: false,
  speed: 1,
  copyOf: null,
  ...extra,
});

describe("versionSummary", () => {
  it("reads the reference's line from a real version: intro skipped, one move twice, one slowed", () => {
    const version: VideoVersion = {
      format: 2,
      videoId: "abcdefghijk",
      steps: [step(0, { removed: true }), step(1, { speed: 0.75 }), step(2), { ...step(2), id: "s4", copyOf: "s2" }, step(3)],
    };
    const changes = changesOf(planFrom("abcdefghijk", "Bulgarian Split Squat", moves, version));
    expect(versionSummary(changes)).toBe("Intro and welcome skipped · 1 move repeated · 1 move slowed down");
    expect(versionParts(changes)).toEqual(["Intro and welcome skipped", "1 move repeated", "1 move slowed down"]);
    expect(versionLines(changes)).toEqual(["Skipped: Intro and welcome", "Hip circles at 0.75×", "Low lunge right ×2"]);
  });

  it("counts several skipped moves and splits slowed down from sped up; says the order changed", () => {
    const changes: Change[] = [
      { kind: "skipped", name: "Intro" },
      { kind: "skipped", name: "Outro" },
      { kind: "speed", name: "A", speed: 1.25 },
      { kind: "speed", name: "B", speed: 0.5 },
      { kind: "speed", name: "C", speed: 1.5 },
      { kind: "order" },
    ];
    expect(versionSummary(changes)).toBe("2 moves skipped · 1 move slowed down · 2 moves sped up · Order changed");
    expect(versionLines(changes).at(-1)).toBe("Order changed");
  });

  it("shows only the parts that apply, and nothing for no changes", () => {
    expect(versionSummary([{ kind: "repeat", name: "A", times: 3 }])).toBe("1 move repeated");
    expect(versionParts([{ kind: "repeat", name: "A", times: 2 }, { kind: "repeat", name: "B", times: 2 }])).toEqual(["2 moves repeated"]);
    expect(versionLines([{ kind: "repeat", name: "A", times: 3 }])).toEqual(["A ×3"]);
    expect(versionSummary([])).toBe("");
    expect(versionLines([])).toEqual(["Plays as the original video"]);
  });
});
