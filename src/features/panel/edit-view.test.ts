import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { playOrder } from "../edit";
import {
  altArrowMove,
  autoScrollStep,
  scrollEdgeBand,
  clampShift,
  describeEditList,
  dropIndex,
  editSignature,
  isChanged,
  isDrag,
  keyboardMove,
  grabLever,
  liftedIndex,
  liftPose,
  loadNote,
  pressOutcome,
  rowButtons,
  slotOffsets,
  speedChip,
  stepTags,
  talkKinds,
} from "./edit-view";
import { applyEdit, freshVersion, originalVersion } from "./my-version";

const moves: Move[] = [
  { name: "Welcome", start: 0, end: 30, kind: "talk" },
  { name: "Cat cow", start: 30, end: 90 },
  { name: "Downward dog", start: 90, end: 150 },
  { name: "Low lunge", start: 150, end: 245 },
  { name: "Thanks for watching", start: 245, end: 260, kind: "talk" },
];

// Most tests run with "Skip intro and talk" on (talk starts skipped); the default (off) is tested on its own below.
const fresh = () => freshVersion("abcdefghijk", moves, true);
const idOf = (name: string, version = fresh()) => version.steps.find((s) => s.move.name === name)?.id ?? "";

describe("freshVersion", () => {
  it("by default skips nothing: talk plays like any move (issue 104)", () => {
    const v = freshVersion("abcdefghijk", moves);
    expect(v.steps.every((s) => !s.removed)).toBe(true);
    expect(isChanged(v)).toBe(false);
    expect(playOrder(moves, v).segments.map((s) => s.name)).toEqual(["Welcome", "Cat cow", "Downward dog", "Low lunge", "Thanks for watching"]);
    // Skipping the intro with − is then a change of the user's own.
    expect(isChanged(applyEdit(v, { type: "skip", id: v.steps[0].id }))).toBe(true);
    expect(applyEdit(applyEdit(v, { type: "skip", id: v.steps[0].id }), { type: "reset" }).steps.every((s) => !s.removed)).toBe(true);
  });

  it("with Skip intro and talk: talk parts start removed and every move kept, in time order", () => {
    const v = fresh();
    expect(v.steps.map((s) => [s.move.name, s.removed])).toEqual([
      ["Welcome", true],
      ["Cat cow", false],
      ["Downward dog", false],
      ["Low lunge", false],
      ["Thanks for watching", true],
    ]);
    expect(isChanged(v, true)).toBe(false);
  });

  it("plays only the moves, so the video starts at the first real move", () => {
    const { segments } = playOrder(moves, fresh());
    expect(segments.map((s) => s.name)).toEqual(["Cat cow", "Downward dog", "Low lunge"]);
  });
});

describe("applyEdit", () => {
  it("removes, puts back, copies, moves and sets speed by step id", () => {
    let v = fresh();
    v = applyEdit(v, { type: "remove", id: idOf("Cat cow") });
    v = applyEdit(v, { type: "copy", id: idOf("Low lunge") });
    v = applyEdit(v, { type: "speed", id: idOf("Downward dog"), speed: 0.75 });
    v = applyEdit(v, { type: "move", id: idOf("Downward dog"), to: 4 });
    expect(v.steps.map((s) => s.move.name)).toEqual([
      "Welcome",
      "Cat cow",
      "Low lunge",
      "Low lunge",
      "Downward dog",
      "Thanks for watching",
    ]);
    const { segments } = playOrder(moves, v);
    expect(segments.map((s) => `${s.name}@${s.speed}`)).toEqual([
      "Low lunge@1",
      "Low lunge@1",
      "Downward dog@0.75",
    ]);
    v = applyEdit(v, { type: "restore", id: idOf("Cat cow") });
    expect(playOrder(moves, v).segments[0].name).toBe("Cat cow");
  });

  it("deletes a copy but never a move from the cut", () => {
    let v = applyEdit(fresh(), { type: "copy", id: idOf("Cat cow") });
    const copy = v.steps.find((s) => s.copyOf !== null);
    expect(copy).toBeDefined();
    v = applyEdit(v, { type: "deleteCopy", id: idOf("Cat cow") });
    expect(v.steps).toHaveLength(6);
    v = applyEdit(v, { type: "deleteCopy", id: copy?.id ?? "" });
    expect(v.steps).toHaveLength(5);
  });

  it("returns the same version for an unknown id or play, and clamps a speed out of range", () => {
    const v = fresh();
    expect(applyEdit(v, { type: "remove", id: "nope" })).toBe(v);
    expect(applyEdit(v, { type: "speed", id: "nope", speed: 0.85 })).toBe(v);
    const fast = applyEdit(v, { type: "speed", id: idOf("Cat cow"), speed: 2 });
    expect(fast.steps.find((s) => s.id === idOf("Cat cow"))?.speed).toBe(1.5);
    expect(applyEdit(v, { type: "play", id: idOf("Cat cow") })).toBe(v);
  });

  it("reset goes back to a fresh version: no copies, time order, speed 1, talk removed", () => {
    let v = applyEdit(fresh(), { type: "copy", id: idOf("Cat cow") });
    v = applyEdit(v, { type: "restore", id: idOf("Welcome") });
    v = applyEdit(v, { type: "move", id: idOf("Low lunge"), to: 0 });
    v = applyEdit(v, { type: "speed", id: idOf("Cat cow"), speed: 1.25 });
    expect(isChanged(v, true)).toBe(true);
    const back = applyEdit(v, { type: "reset" }, true);
    expect(back.steps.map((s) => [s.move.name, s.removed, s.speed])).toEqual(
      fresh().steps.map((s) => [s.move.name, s.removed, s.speed]),
    );
    expect(isChanged(back, true)).toBe(false);
    expect(isChanged(originalVersion(v, true), true)).toBe(false);
  });
});

describe("stepTags", () => {
  it("tags talk, a speed that is not 1, and copies (no number: a copy can sit before its original)", () => {
    let v = applyEdit(fresh(), { type: "copy", id: idOf("Cat cow") });
    v = applyEdit(v, { type: "copy", id: idOf("Cat cow", v) });
    v = applyEdit(v, { type: "speed", id: v.steps[3].id, speed: 0.75 });
    expect(stepTags(v.steps)).toEqual([["Intro"], [], ["Copy"], ["0.75×", "Copy"], [], [], ["Outro"]]);
  });
});

describe("isChanged", () => {
  it("sees a removed move, a talk part put back and an order change", () => {
    expect(isChanged(applyEdit(fresh(), { type: "remove", id: idOf("Low lunge") }), true)).toBe(true);
    expect(isChanged(applyEdit(fresh(), { type: "restore", id: idOf("Welcome") }), true)).toBe(true);
    expect(isChanged(applyEdit(fresh(), { type: "move", id: idOf("Cat cow"), to: 3 }), true)).toBe(true);
  });
});

describe("describeEditList", () => {
  it("marks the row that plays and the removed ones; a row moved above it gets no tick (QA E19)", () => {
    const v = applyEdit(fresh(), { type: "move", id: idOf("Low lunge"), to: 1 });
    const { segments } = playOrder(moves, v);
    // Play order: Low lunge, Cat cow, Downward dog. Now playing Cat cow.
    const view = describeEditList(v, segments, 1, false);
    expect(view.rows.map((r) => [r.name, r.state, r.playIndex])).toEqual([
      ["Welcome", "removed", -1],
      ["Low lunge", "todo", 0],
      ["Cat cow", "current", 1],
      ["Downward dog", "todo", 2],
      ["Thanks for watching", "removed", -1],
    ]);
    // Each row shows how long it plays, not where it sat in the video (QA E20): Low lunge is 150 to 245 s.
    expect(view.rows.map((r) => r.time)).toEqual(["0:30", "1:35", "1:00", "1:00", "0:15"]);
    const slow = applyEdit(v, { type: "speed", id: idOf("Cat cow", v), speed: 0.75 });
    expect(describeEditList(slow, playOrder(moves, slow).segments, 1, false).rows[2].time).toBe("1:20");
    expect(view.rows[0].tags).toEqual(["Intro"]);
    expect(view.changed).toBe(true);
  });

  it("marks no row current once finished", () => {
    const v = fresh();
    const { segments } = playOrder(moves, v);
    const states = describeEditList(v, segments, -1, true).rows.map((r) => r.state);
    expect(states).toEqual(["removed", "todo", "todo", "todo", "removed"]);
  });

  it("passes the note through and flags copies", () => {
    const v = applyEdit(fresh(), { type: "copy", id: idOf("Cat cow") });
    const view = describeEditList(v, playOrder(moves, v).segments, 0, false, "note");
    expect(view.note).toBe("note");
    expect(view.rows.filter((r) => r.isCopy).map((r) => r.tags)).toEqual([["Copy"]]);
  });
});

describe("loadNote", () => {
  it("says how many saved moves were dropped, or that the save could not be read", () => {
    expect(loadNote(0, undefined)).toBe("");
    expect(loadNote(1, undefined)).toMatch(/^1 saved move /);
    expect(loadNote(3, "x")).toMatch(/^3 saved moves /);
    expect(loadNote(0, "bad format")).toMatch(/could not be read/);
  });
});

describe("dropIndex", () => {
  const middles = [20, 60, 100, 140];
  it("counts the other rows above the pointer", () => {
    expect(dropIndex(middles, 0, 2)).toBe(0);
    expect(dropIndex(middles, 70, 2)).toBe(2);
    expect(dropIndex(middles, 110, 0)).toBe(2);
    expect(dropIndex(middles, 500, 0)).toBe(3);
    // Not past the next row's middle: stays where it was.
    expect(dropIndex(middles, 90, 1)).toBe(1);
  });
});

describe("keyboardMove", () => {
  it("moves one place and stops at the ends", () => {
    expect(keyboardMove(2, -1, 5)).toBe(1);
    expect(keyboardMove(2, 1, 5)).toBe(3);
    expect(keyboardMove(0, -1, 5)).toBeNull();
    expect(keyboardMove(4, 1, 5)).toBeNull();
  });
});

describe("editSignature", () => {
  it("changes with an edit but not with the playing row", () => {
    const v = fresh();
    const { segments } = playOrder(moves, v);
    const a = editSignature(describeEditList(v, segments, 0, false).rows);
    expect(editSignature(describeEditList(v, segments, 2, false).rows)).toBe(a);
    const w = applyEdit(v, { type: "speed", id: idOf("Cat cow"), speed: 1.25 });
    expect(editSignature(describeEditList(w, playOrder(moves, w).segments, 0, false).rows)).not.toBe(a);
  });
});

describe("the row's + and −", () => {
  it("+ puts an independent copy right below; playback follows the order the copy is dragged to", () => {
    const flow: Move[] = [
      { name: "Overhead clasped hands", start: 0, end: 42 },
      { name: "Clasped hands behind back", start: 42, end: 80 },
      { name: "Twisting lunge reach", start: 80, end: 137 },
    ];
    let v = freshVersion("vid", flow);
    v = applyEdit(v, { type: "speed", id: "s0", speed: 1.5 });
    v = applyEdit(v, { type: "copy", id: "s0" });
    expect(v.steps.map((s) => [s.move.name, s.copyOf, s.speed])).toEqual([
      ["Overhead clasped hands", null, 1.5],
      ["Overhead clasped hands", "s0", 1.5],
      ["Clasped hands behind back", null, 1],
      ["Twisting lunge reach", null, 1],
    ]);
    // Drag the copy below "Clasped hands behind back".
    v = applyEdit(v, { type: "move", id: v.steps[1].id, to: 2 });
    expect(playOrder(flow, v).segments.map((s) => `${s.name}@${s.speed}`)).toEqual([
      "Overhead clasped hands@1.5",
      "Clasped hands behind back@1",
      "Overhead clasped hands@1.5",
      "Twisting lunge reach@1",
    ]);
    const rows = describeEditList(v, playOrder(flow, v).segments, 0, false).rows;
    expect(rows[2]).toMatchObject({ isCopy: true, tags: ["1.5×", "Copy"] });
    expect(rowButtons(rows[2]).minus.label).toContain("copy");
    expect(rowButtons(rows[0]).minus.label).toContain("Skip");
  });

  it("a skipped row offers only Restore", () => {
    expect(rowButtons({ removed: true, isCopy: false, name: "Plank" })).toMatchObject({ copy: null, minus: { kind: "restore", text: "Restore" } });
    expect(rowButtons({ removed: false, isCopy: false, name: "Plank" }).copy).not.toBeNull();
  });

  it("− strikes a move from the cut (Restore brings it back); on a copy it takes only the copy out", () => {
    const v = fresh();
    const dog = idOf("Downward dog", v);
    const skipped = applyEdit(v, { type: "skip", id: dog });
    expect(skipped.steps.find((s) => s.id === dog)?.removed).toBe(true);
    expect(applyEdit(skipped, { type: "restore", id: dog }).steps.find((s) => s.id === dog)?.removed).toBe(false);

    const copied = applyEdit(v, { type: "copy", id: dog });
    const copy = copied.steps[copied.steps.findIndex((s) => s.id === dog) + 1];
    const noCopy = applyEdit(copied, { type: "skip", id: copy.id });
    expect(noCopy.steps.map((s) => s.id)).toEqual(v.steps.map((s) => s.id));
    expect(noCopy.steps.find((s) => s.id === dog)?.removed).toBe(false);
  });

  it("a duplicate lands right below and can be moved on its own", () => {
    const v = fresh();
    const dog = idOf("Downward dog", v);
    const copied = applyEdit(v, { type: "copy", id: dog });
    const at = copied.steps.findIndex((s) => s.id === dog);
    const copy = copied.steps[at + 1];
    expect(copy.move.name).toBe("Downward dog");
    expect(copy.copyOf).toBe(dog);
    // Moving the copy to the top leaves the original where it was.
    const moved = applyEdit(copied, { type: "move", id: copy.id, to: 0 });
    expect(moved.steps[0].id).toBe(copy.id);
    expect(moved.steps.findIndex((s) => s.id === dog)).toBe(at + 1);
  });
});

describe("speedChip", () => {
  it("shows the speed with ×, without float noise", () => {
    expect(speedChip(1)).toBe("1×");
    expect(speedChip(0.85)).toBe("0.85×");
    expect(speedChip(0.1 + 0.75)).toBe("0.85×");
  });
});


describe("press on a row: click or drag", () => {
  const T = 5;
  it("is a drag only once the pointer moved more than the threshold, in any direction", () => {
    expect(isDrag(0, 0, T)).toBe(false);
    expect(isDrag(3, 4, T)).toBe(false); // exactly 5 px: still a click
    expect(isDrag(0, 6, T)).toBe(true);
    expect(isDrag(0, -6, T)).toBe(true);
    expect(isDrag(6, 0, T)).toBe(true);
    expect(isDrag(4, 4, T)).toBe(true); // 5.7 px on the diagonal
  });

  it("a press without movement plays the move", () => {
    expect(pressOutcome({ dragged: false, cancelled: false, from: 2, to: 2, removed: false })).toEqual({ kind: "play" });
  });

  it("a click on a removed move plays nothing", () => {
    expect(pressOutcome({ dragged: false, cancelled: false, from: 2, to: 2, removed: true })).toEqual({ kind: "none" });
  });

  it("a drag moves the row and never plays it", () => {
    expect(pressOutcome({ dragged: true, cancelled: false, from: 2, to: 4, removed: false })).toEqual({ kind: "move", to: 4 });
    // Dropped back where it was: nothing happens (no play either).
    expect(pressOutcome({ dragged: true, cancelled: false, from: 2, to: 2, removed: false })).toEqual({ kind: "none" });
    // A removed row can be dragged too.
    expect(pressOutcome({ dragged: true, cancelled: false, from: 1, to: 0, removed: true })).toEqual({ kind: "move", to: 0 });
  });

  it("a cancelled press (the browser took the pointer, or Escape) does nothing", () => {
    expect(pressOutcome({ dragged: true, cancelled: true, from: 2, to: 4, removed: false })).toEqual({ kind: "none" });
    expect(pressOutcome({ dragged: false, cancelled: true, from: 2, to: 2, removed: false })).toEqual({ kind: "none" });
  });
});

describe("Alt+arrow on a focused row", () => {
  it("moves the row one place up or down", () => {
    expect(altArrowMove({ key: "ArrowUp", altKey: true }, 2, 5)).toBe(1);
    expect(altArrowMove({ key: "ArrowDown", altKey: true }, 2, 5)).toBe(3);
  });
  it("stops at the ends", () => {
    expect(altArrowMove({ key: "ArrowUp", altKey: true }, 0, 5)).toBeNull();
    expect(altArrowMove({ key: "ArrowDown", altKey: true }, 4, 5)).toBeNull();
  });
  it("leaves plain arrows, other keys and other modifiers alone", () => {
    expect(altArrowMove({ key: "ArrowUp", altKey: false }, 2, 5)).toBeNull();
    expect(altArrowMove({ key: "ArrowLeft", altKey: true }, 2, 5)).toBeNull();
    expect(altArrowMove({ key: "ArrowUp", altKey: true, shiftKey: true }, 2, 5)).toBeNull();
    expect(altArrowMove({ key: "ArrowDown", altKey: true, metaKey: true }, 2, 5)).toBeNull();
    expect(altArrowMove({ key: "ArrowDown", altKey: true, ctrlKey: true }, 2, 5)).toBeNull();
  });
});

describe("auto-scroll while dragging", () => {
  // A list from y 100 to 400, edge band 32 px, at most 6 px a frame.
  const step = (y: number): number => autoScrollStep(y, 100, 400, 32, 6);
  it("does nothing in the middle", () => {
    expect(step(250)).toBe(0);
    expect(step(132)).toBe(0);
    expect(step(368)).toBe(0);
  });
  it("scrolls up near the top and down near the bottom, gently at first", () => {
    expect(step(130)).toBe(-1);
    expect(step(116)).toBe(-3);
    expect(step(100)).toBe(-6);
    expect(step(384)).toBe(3);
    expect(step(400)).toBe(6);
  });
  it("never faster than the cap, even past the edge", () => {
    expect(step(20)).toBe(-6);
    expect(step(700)).toBe(6);
  });
});

describe("the lifted row and the rows around it", () => {
  // Four rows 44 px high with a 4 px gap: tops 0, 48, 96, 144.
  const tops = [0, 48, 96, 144];
  const heights = [44, 44, 44, 44];

  it("nothing moves while the row is still over its own place", () => {
    expect(slotOffsets(tops, heights, 1, 1)).toEqual([0, 0, 0, 0]);
  });

  it("dragged down: the rows passed slide up by its height and the gap; it settles at the last one's place", () => {
    expect(slotOffsets(tops, heights, 0, 2)).toEqual([96, -48, -48, 0]);
  });

  it("dragged up: the rows passed slide down; it settles at the first one's place", () => {
    expect(slotOffsets(tops, heights, 3, 1)).toEqual([0, 48, 48, -96]);
  });

  it("works with rows of different heights", () => {
    // Row 1 is 60 px: tops 0, 48, 112, 160.
    const t = [0, 48, 112, 160];
    const h = [44, 60, 44, 44];
    // Row 1 dragged to the end: rows 2 and 3 slide up by 64; it settles with its bottom on the old last bottom.
    expect(slotOffsets(t, h, 1, 3)).toEqual([0, 96, -64, -64]);
  });

  it("lands where its leading edge has passed the other rows' middles", () => {
    expect(liftedIndex(tops, heights, 0, 0)).toBe(0);
    expect(liftedIndex(tops, heights, 0, 25)).toBe(0); // bottom 69: not past row 1's middle (70)
    expect(liftedIndex(tops, heights, 0, 49)).toBe(1);
    expect(liftedIndex(tops, heights, 3, -49)).toBe(2);
    expect(liftedIndex(tops, heights, 3, -144)).toBe(0);
  });

  it("dragged all the way up it lands first, even when it is taller than the first row", () => {
    // On the card every row after the first has a 1 px line on top, so it is 1 px taller than row 0: tops 0, 44, 89,
    // 134. Held at the top (clamped), its middle never got past row 0's middle and it landed 2nd (2026-12-05 demo).
    const t = [0, 44, 89, 134];
    const h = [44, 45, 45, 45];
    const lastBottom = t[3] + h[3];
    for (const from of [1, 2, 3]) {
      const shift = clampShift(-500, t[from], h[from], t[0], lastBottom);
      expect(liftedIndex(t, h, from, shift)).toBe(0);
    }
    // And all the way down it lands last, when it is shorter than the last row.
    const shift = clampShift(500, t[0], h[0], t[0], lastBottom);
    expect(liftedIndex(t, h, 0, shift)).toBe(3);
  });

  it("a row moved less than half the next row stays where it was", () => {
    // Its leading edge (top going up, bottom going down) has not reached the next row's middle.
    expect(liftedIndex(tops, heights, 2, -25)).toBe(2); // top 71: row 1's middle is 70
    expect(liftedIndex(tops, heights, 2, -27)).toBe(1); // top 69
    expect(liftedIndex(tops, heights, 1, 25)).toBe(1); // bottom 117: row 2's middle is 118
    expect(liftedIndex(tops, heights, 1, 27)).toBe(2); // bottom 119
  });

  it("stays inside the list", () => {
    expect(clampShift(-500, 48, 44, 0, 188)).toBe(-48);
    expect(clampShift(500, 48, 44, 0, 188)).toBe(96);
    expect(clampShift(20, 48, 44, 0, 188)).toBe(20);
  });
});

describe("talkKinds", () => {
  it("names talk by where it sits: Intro before the first move, Talk between moves, Outro after the last", () => {
    const parts = [
      { start: 0, kind: "talk" as const },
      { start: 20, kind: "talk" as const },
      { start: 40 },
      { start: 90, kind: "talk" as const },
      { start: 120 },
      { start: 200, kind: "talk" as const },
    ];
    const kinds = talkKinds(parts);
    expect([0, 20, 90, 200].map((t) => kinds.get(t))).toEqual(["intro", "intro", "talk", "outro"]);
    expect(kinds.has(40)).toBe(false);
    // Order in my version does not matter: a talk part dragged first is still the outro.
    expect(talkKinds([parts[5], ...parts.slice(0, 5)]).get(200)).toBe("outro");
    expect(talkKinds([{ start: 0, kind: "talk" }]).get(0)).toBe("talk");
  });
});

describe("a row's tags", () => {
  it("drops a tag that only repeats the name, keeps the others", async () => {
    const { shownTags } = await import("./edit-view");
    expect(shownTags("Intro", ["Intro"])).toEqual([]);
    expect(shownTags("intro ", ["Intro", "1.25×"])).toEqual(["1.25×"]);
    expect(shownTags("Welcome", ["Intro"])).toEqual(["Intro"]);
  });
});

describe("the lifted row's lean", () => {
  const feel = { liftScale: 1.04, tiltPerSpeed: 2, maxTiltDeg: 3, stretchPerSpeed: 0.04, maxStretch: 0.05, minLever: 0.35 };

  it("held still it is only bigger", () => {
    expect(liftPose(0, 1, feel)).toEqual({ tilt: 0, scaleX: 1.04, scaleY: 1.04 });
  });

  it("held at the left and dragged down, the right end trails: it turns anticlockwise", () => {
    expect(liftPose(1, -1, feel).tilt).toBe(-2);
    expect(liftPose(1, 1, feel).tilt).toBe(2);
    expect(liftPose(-1, -1, feel).tilt).toBe(2);
  });

  it("never tilts or stretches past its limits", () => {
    const fast = liftPose(10, 1, feel);
    expect(fast.tilt).toBe(3);
    expect(fast.scaleY).toBeCloseTo(1.04 * 1.05);
    expect(fast.scaleX).toBeCloseTo(1.04 * 0.975);
  });

  it("the grab point counts from the row's middle, never less than the minimum", () => {
    expect(grabLever(0, 0, 200, 0.35)).toBe(-1);
    expect(grabLever(200, 0, 200, 0.35)).toBe(1);
    expect(grabLever(100, 0, 200, 0.35)).toBe(0.35);
    expect(grabLever(90, 0, 200, 0.35)).toBe(-0.35);
    expect(grabLever(150, 0, 200, 0.35)).toBe(0.5);
  });
});

describe("auto-scroll band (eval F5: a short list keeps a middle)", () => {
  it("is the full 32 px in a list of normal height", () => {
    expect(scrollEdgeBand(300, 32, 0.2)).toBe(32);
  });
  it("shrinks with a short list: one row (about 48 px) at 150% zoom", () => {
    expect(scrollEdgeBand(48, 32, 0.2)).toBeCloseTo(9.6);
  });
  it("leaves the middle of a one-row list still: no scroll there", () => {
    const band = scrollEdgeBand(48, 32, 0.2);
    expect(autoScrollStep(124, 100, 148, band, 6)).toBe(0);
    expect(autoScrollStep(124, 100, 148, 32, 6)).not.toBe(0);
  });
  it("never goes below zero", () => {
    expect(scrollEdgeBand(0, 32, 0.2)).toBe(0);
  });
});
