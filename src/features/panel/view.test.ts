import { describe, expect, it } from "vitest";
import type { Move, PanelView } from "../../shared/types";
import { aiFailedLines, panelContent, sourceLines } from "./content";
import { describeView, dragTo, formatTime, movesSignature } from "./view";

const moves: Move[] = [
  { name: "Child's pose", start: 0, end: 65 },
  { name: "Downward dog", start: 65, end: 130 },
  { name: "Warrior two", start: 130, end: 200 },
];

function ready(extra: Partial<PanelView> = {}): PanelView {
  return { status: "ready", moves, source: "ai", ...extra };
}

describe("formatTime", () => {
  it("shows minutes and two-digit seconds", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(12)).toBe("0:12");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(600)).toBe("10:00");
  });
  it("drops fractions instead of rounding up", () => {
    expect(formatTime(59.9)).toBe("0:59");
  });
  it("shows hours for long videos", () => {
    expect(formatTime(3725)).toBe("1:02:05");
  });
  it("never shows NaN or a negative time", () => {
    expect(formatTime(Number.NaN)).toBe("0:00");
    expect(formatTime(-5)).toBe("0:00");
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe("0:00");
  });
});

describe("describeView", () => {
  it("shows the loading message", () => {
    const text = describeView({ status: "loading", moves: [] });
    expect(text.mode).toBe("status");
    expect(text.statusText).toBe("Reading the video...");
  });

  it("shows the given message for no-captions and error", () => {
    expect(describeView({ status: "no-captions", moves: [], message: "No captions here." }).statusText).toBe(
      "No captions here.",
    );
    expect(describeView({ status: "error", moves: [], message: "Network failed." }).statusText).toBe("Network failed.");
  });

  it("falls back to its own words when no message is given", () => {
    expect(describeView({ status: "no-captions", moves: [] }).statusText).toBe(panelContent.noCaptionsFallback);
    expect(describeView({ status: "error", moves: [] }).statusText).toBe(panelContent.errorFallback);
  });

  it("says so when ready but the list is empty", () => {
    const text = describeView({ status: "ready", moves: [] });
    expect(text.mode).toBe("status");
    expect(text.statusText).toBe(panelContent.noMoves);
  });

  it("names where the list came from", () => {
    expect(describeView(ready({ source: "ai" })).sourceText).toBe("Moves found from captions");
    expect(describeView(ready({ source: "chapters" })).sourceText).toBe("Moves from the video's chapters");
    expect(describeView(ready({ source: "captions-heuristic" })).sourceText).toBe(sourceLines["captions-heuristic"]);
    expect(describeView(ready({ source: undefined })).sourceText).toBe("");
  });

  it("shows the current move while playing, with no timer", () => {
    const text = describeView(ready({ player: { index: 1, phase: "playing", holdSeconds: 0 } }));
    expect(text.mode).toBe("moves");
    expect(text.currentIndex).toBe(1);
    expect(text.headline).toBe("Downward dog");
    expect(text.holding).toBe(false);
    expect(text.timerText).toBe("");
    expect(text.hint).toBe(panelContent.playingHint);
    expect(text.pillText).toBe("Downward dog");
  });

  it("shows the hold timer and the key hint during a hold", () => {
    const text = describeView(ready({ player: { index: 1, phase: "holding", holdSeconds: 12 } }));
    expect(text.holding).toBe(true);
    expect(text.timerText).toBe("Holding 0:12");
    expect(text.hint).toBe("Space for next · A for again");
    expect(text.pillText).toBe("Downward dog · 0:12");
  });

  it("shows a neutral headline before the first move", () => {
    const text = describeView(ready({ player: { index: -1, phase: "playing", holdSeconds: 0 } }));
    expect(text.currentIndex).toBe(-1);
    expect(text.headline).toBe(panelContent.beforeFirstMove);
    expect(text.hint).toBe("");
  });

  it("treats a missing player or an out-of-range index as before the first move", () => {
    expect(describeView(ready()).currentIndex).toBe(-1);
    const text = describeView(ready({ player: { index: 9, phase: "holding", holdSeconds: 3 } }));
    expect(text.currentIndex).toBe(-1);
    expect(text.holding).toBe(false);
    expect(text.timerText).toBe("");
  });
});

describe("movesSignature", () => {
  it("is the same for an equal list in a new array", () => {
    expect(movesSignature(moves.map((m) => ({ ...m })))).toBe(movesSignature(moves));
  });
  it("changes when a name or a start time changes", () => {
    const renamed = moves.map((m, i) => (i === 0 ? { ...m, name: "Cat cow" } : m));
    const moved = moves.map((m, i) => (i === 2 ? { ...m, start: 140 } : m));
    expect(movesSignature(renamed)).not.toBe(movesSignature(moves));
    expect(movesSignature(moved)).not.toBe(movesSignature(moves));
  });
});

describe("off and failed-AI states", () => {
  it("shows only the start pill while Own Pace is off", () => {
    const text = describeView({ status: "off", moves: [] });
    expect(text.mode).toBe("off");
    expect(text.pillText).toBe(panelContent.start);
    expect(text.statusText).toBe("");
  });

  it("says the AI was tried when a fallback list follows a failed call", () => {
    const rough = describeView(ready({ source: "captions-heuristic", aiFailed: true }));
    expect(rough.sourceText).toBe(aiFailedLines["captions-heuristic"]);
    expect(rough.sourceText).not.toContain("Add a key");
    expect(describeView(ready({ source: "chapters", aiFailed: true })).sourceText).toBe(aiFailedLines.chapters);
  });

  it("keeps the usual source line when the AI was not tried or worked", () => {
    expect(describeView(ready({ source: "captions-heuristic" })).sourceText).toBe(sourceLines["captions-heuristic"]);
    expect(describeView(ready({ source: "ai" })).sourceText).toBe(sourceLines.ai);
  });
});

describe("dragTo", () => {
  it("moves by the drag distance", () => {
    expect(dragTo(72, 100, 800)).toBe(172);
    expect(dragTo(72, -30, 800)).toBe(42);
  });
  it("keeps the panel inside the window", () => {
    expect(dragTo(72, -500, 800)).toBe(0);
    expect(dragTo(72, 5000, 800)).toBe(800);
    expect(dragTo(10, 50, -20)).toBe(0);
  });
});
