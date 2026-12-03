import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { playOrder, removeMove } from "../edit";
import { momentContent, undoContent } from "./content";
import { matchPose } from "./figures";
import { freshVersion } from "./my-version";
import {
  describeMoment,
  momentSignature,
  skippingText,
  undoText,
  visibleMoment,
  type MomentState,
} from "./moment-view";

const moves: Move[] = [
  { name: "Welcome", start: 0, end: 30, kind: "talk" },
  { name: "Cat cow", start: 30, end: 90 },
  { name: "Breathe in", start: 90, end: 95, kind: "talk" },
  { name: "Downward dog", start: 95, end: 150 },
  { name: "Plank", start: 150, end: 156 },
  { name: "Low lunge", start: 156, end: 245 },
];

const fresh = freshVersion("abcdefghijk", moves);
const segmentsOf = (version = fresh) => playOrder(moves, version).segments;

const state = (extra: Partial<MomentState> = {}): MomentState => ({
  index: 1,
  phase: "playing",
  finished: false,
  skipping: false,
  transition: null,
  ...extra,
});

describe("skippingText", () => {
  it("names the talk when the removed stretch was talk", () => {
    // Fresh: Welcome and "Breathe in" are removed; Cat cow (0) → Downward dog (1) passes the talk.
    expect(skippingText(fresh.steps, segmentsOf(), 1)).toBe(momentContent.skippingTalk);
  });

  it("names a removed move", () => {
    const version = removeMove(fresh, 4); // Plank
    const segments = segmentsOf(version);
    const to = segments.findIndex((s) => s.name === "Low lunge");
    expect(skippingText(version.steps, segments, to)).toBe(momentContent.skippingMove("Plank"));
  });

  it("prefers a move over talk in the same stretch", () => {
    const version = removeMove(fresh, 3); // Downward dog, next to the removed talk
    const segments = segmentsOf(version);
    const to = segments.findIndex((s) => s.name === "Plank");
    expect(skippingText(version.steps, segments, to)).toBe(momentContent.skippingMove("Downward dog"));
  });

  it("says a short pause when nothing removed lies in the gap, or the parts do not leave one", () => {
    const segments = [
      { start: 160, end: 200 },
      { start: 204, end: 245 },
    ];
    expect(skippingText(fresh.steps, segments, 1)).toBe(momentContent.skippingPause);
    expect(skippingText(fresh.steps, segments, 0)).toBe(momentContent.skippingPause);
    expect(skippingText(fresh.steps, [{ start: 10, end: 20 }, { start: 5, end: 9 }], 1)).toBe(momentContent.skippingPause);
  });
});

describe("describeMoment", () => {
  const now = 1_000_000;
  const transition = { next: "Downward dog", until: now + 800 };

  it("shows the next move while a jump is on", () => {
    expect(describeMoment(state({ transition }), fresh.steps, segmentsOf(), now)).toEqual({
      kind: "next",
      name: "Downward dog",
      pose: matchPose("Downward dog"),
    });
  });

  it("ignores a transition whose time has run out, or with no name", () => {
    expect(describeMoment(state({ transition: { ...transition, until: now } }), fresh.steps, segmentsOf(), now)).toBeUndefined();
    expect(describeMoment(state({ transition: { next: " ", until: now + 500 } }), fresh.steps, segmentsOf(), now)).toBeUndefined();
  });

  it("shows the skipping line while skipping", () => {
    expect(describeMoment(state({ skipping: true }), fresh.steps, segmentsOf(), now)).toEqual({
      kind: "skipping",
      text: momentContent.skippingTalk,
    });
  });

  it("lets a jump win over a skip", () => {
    expect(describeMoment(state({ skipping: true, transition }), fresh.steps, segmentsOf(), now)?.kind).toBe("next");
  });

  it("shows nothing in a hold, after the end, or with nothing going on", () => {
    expect(describeMoment(state({ phase: "holding", transition }), fresh.steps, segmentsOf(), now)).toBeUndefined();
    expect(describeMoment(state({ finished: true, skipping: true }), fresh.steps, segmentsOf(), now)).toBeUndefined();
    expect(describeMoment(state(), fresh.steps, segmentsOf(), now)).toBeUndefined();
  });
});

describe("visibleMoment and momentSignature", () => {
  const next = { kind: "next" as const, name: "Plank", pose: "plank" as const };

  it("draws a moment only on the playing screen", () => {
    expect(visibleMoment("playing", next)).toBe(next);
    for (const mode of ["hold", "rest", "finished", "status", "off"] as const) expect(visibleMoment(mode, next)).toBeUndefined();
  });

  it("changes the signature only when the moment changes", () => {
    expect(momentSignature(undefined)).toBe("");
    expect(momentSignature(next)).toBe(momentSignature({ ...next }));
    expect(momentSignature(next)).not.toBe(momentSignature({ ...next, name: "Squat" }));
    expect(momentSignature({ kind: "skipping", text: "a" })).not.toBe(momentSignature({ kind: "skipping", text: "b" }));
  });
});

describe("undoText", () => {
  it("offers Undo for remove, delete copy and reset", () => {
    expect(undoText({ type: "remove", id: fresh.steps[1].id }, fresh)).toBe(undoContent.removed("Cat cow"));
    expect(undoText({ type: "deleteCopy", id: "x" }, fresh)).toBe(undoContent.copyDeleted);
    expect(undoText({ type: "reset" }, fresh)).toBe(undoContent.reset);
  });

  it("offers none for edits that are easy to change back, or an unknown step", () => {
    expect(undoText({ type: "remove", id: "nope" }, fresh)).toBeNull();
    expect(undoText({ type: "speed", id: fresh.steps[1].id, speed: 0.75 }, fresh)).toBeNull();
    expect(undoText({ type: "copy", id: fresh.steps[1].id }, fresh)).toBeNull();
    expect(undoText({ type: "restore", id: fresh.steps[0].id }, fresh)).toBeNull();
    expect(undoText({ type: "move", id: fresh.steps[1].id, to: 3 }, fresh)).toBeNull();
  });
});
