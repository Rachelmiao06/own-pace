import { describe, expect, it } from "vitest";
import { countdown, cutStage, partAt, timelineGeometry } from "./timeline-view";

describe("cutStage", () => {
  it("reads, then cuts only while a better cut is being made, else is ready", () => {
    expect(cutStage("loading", false)).toBe("reading");
    expect(cutStage("loading", true)).toBe("reading");
    expect(cutStage("ready", true)).toBe("cutting");
    // A cut that is ready at once goes straight to Ready.
    expect(cutStage("ready", false)).toBe("ready");
    expect(cutStage("no-captions", true)).toBe("ready");
  });
});

describe("timelineGeometry", () => {
  it("places a tick where each part after the first starts, by playing length", () => {
    const g = timelineGeometry({ lengths: [30, 60, 30, 0, 80], index: -1, into: 0 });
    expect(g.parts.map((p) => [p.left, p.width])).toEqual([
      [0, 0.15],
      [0.15, 0.3],
      [0.45, 0.15],
      [0.6, 0],
      [0.6, 0.4],
    ]);
    expect(g.ticks).toEqual([0.15, 0.45, 0.6, 0.6]);
    expect(g.played).toBe(0);
    expect(g.moveLeft).toBe(0);
  });

  it("puts the playhead inside the current part and counts down what is left of it", () => {
    const g = timelineGeometry({ lengths: [50, 100, 50], index: 1, into: 76 });
    expect(g.played).toBeCloseTo(0.25 + 76 / 200);
    expect(g.moveLeft).toBe(24);
    // Never past the part's own end, never before its start.
    expect(timelineGeometry({ lengths: [50, 100, 50], index: 1, into: 500 }).played).toBeCloseTo(0.75);
    expect(timelineGeometry({ lengths: [50, 100, 50], index: 1, into: -5 }).played).toBeCloseTo(0.25);
  });

  it("is empty, not broken, with no lengths or nonsense", () => {
    expect(timelineGeometry({ lengths: [], index: 0, into: 0 })).toEqual({ parts: [], ticks: [], played: 0, moveLeft: 0 });
    expect(timelineGeometry({ lengths: [Number.NaN, -3], index: 0, into: 2 }).played).toBe(0);
    expect(timelineGeometry({ lengths: [10, 10], index: 7, into: 2 }).played).toBe(0);
  });
});

describe("partAt", () => {
  const { parts } = timelineGeometry({ lengths: [30, 60, 0, 30], index: -1, into: 0 });

  it("finds the part under a click, skipping parts with no length", () => {
    expect(partAt(parts, 0)).toBe(0);
    expect(partAt(parts, 0.24)).toBe(0);
    expect(partAt(parts, 0.25)).toBe(1);
    expect(partAt(parts, 0.75)).toBe(3);
    expect(partAt(parts, 1.4)).toBe(3);
    expect(partAt(parts, Number.NaN)).toBe(-1);
    expect(partAt([], 0.5)).toBe(-1);
  });
});

describe("countdown", () => {
  it("rounds up, so a part that still plays never shows 0:00", () => {
    expect(countdown(24)).toBe("0:24");
    expect(countdown(0.2)).toBe("0:01");
    expect(countdown(83.4)).toBe("1:24");
    expect(countdown(-3)).toBe("0:00");
  });
});

describe("noMovesMessage", () => {
  it("says what would help: a key, the daily limit, the wait, or the old line", async () => {
    const { cardContent, noMovesMessage } = await import("./content");
    expect(noMovesMessage("no-key")).toContain("Gemini key in Settings");
    expect(noMovesMessage("limit")).toBe("Gemini's free daily limit is used up. Try again tomorrow, or turn on billing in Google AI Studio.");
    expect(noMovesMessage("timeout")).toBe(cardContent.noMovesTimeout);
    expect(noMovesMessage("failed")).toBe(cardContent.noMovesGeminiFailed);
    expect(noMovesMessage(undefined)).toBe(cardContent.noCaptionsFallback);
  });
});
