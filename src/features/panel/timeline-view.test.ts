import { describe, expect, it } from "vitest";
import { countdown, cutStage, partAt, timelineGeometry } from "./timeline-view";

describe("cutStage", () => {
  it("reads while nothing is cut, and is Ready as soon as a cut is on the card, also while Gemini still cuts", () => {
    expect(cutStage("loading")).toBe("reading");
    // The quick cut is usable at once: no greyed Cutting card while the better cut is made (F03).
    expect(cutStage("ready")).toBe("ready");
    expect(cutStage("no-captions")).toBe("ready");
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
    expect(noMovesMessage("no-key")).toContain("Gemini key");
    expect(noMovesMessage("no-key")).not.toContain("gear");
    expect(noMovesMessage("limit")).toBe("Gemini's free daily limit is used up. Try again tomorrow, or turn on billing in Google AI Studio.");
    expect(noMovesMessage("timeout")).toBe(cardContent.noMovesTimeout);
    expect(noMovesMessage("failed")).toBe(cardContent.noMovesGeminiFailed);
    expect(noMovesMessage(undefined)).toBe(cardContent.noCaptionsFallback);
  });

  it("issue 111: one plain sentence per case, then what the user can do", async () => {
    const { noMovesMessage, whatWasFound } = await import("./content");
    const cases: Array<[Parameters<typeof whatWasFound>[0], string]> = [
      [{ captions: "none", chapters: false }, "This video has no captions or chapters."],
      [{ captions: "none", chapters: true }, "This video has no captions, and its chapters aren't moves."],
      [{ captions: "unreadable", chapters: false }, "This video's captions couldn't be read."],
      [{ captions: "unreadable", chapters: true }, "This video's captions couldn't be read, and its chapters aren't moves."],
      [{ captions: "script", chapters: false }, "This video's captions are in a language FitQ can't read yet."],
      [{ captions: "read", chapters: false }, "This video's captions don't name the moves."],
      [{ captions: "read", chapters: true }, "This video's captions and chapters don't name the moves."],
    ];
    for (const [found, text] of cases) expect(whatWasFound(found)).toBe(text);
    expect(noMovesMessage("no-key", { captions: "read", chapters: false })).toMatch(/^This video's captions don't name the moves\. FitQ can still cut it, in any language, with your own Gemini key/);
    expect(noMovesMessage("no-key", { captions: "unreadable", chapters: false })).toMatch(/couldn't be read\. Reload the page to try again\. FitQ can still cut it/);
    expect(noMovesMessage(undefined, { captions: "none", chapters: true })).toBe(
      "This video has no captions, and its chapters aren't moves. There are no moves to show; the video plays as usual.",
    );
    // Gemini's own reasons are unchanged.
    expect(noMovesMessage("limit", { captions: "none", chapters: false })).toMatch(/^Gemini's free daily limit/);
  });
});
