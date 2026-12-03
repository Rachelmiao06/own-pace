import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { playOrder } from "../edit";
import {
  describeEditList,
  dropIndex,
  editSignature,
  isChanged,
  keyboardMove,
  loadNote,
  menuAction,
  rowMenu,
  speedChip,
  stepTags,
} from "./edit-view";
import { applyEdit, freshVersion, originalVersion } from "./my-version";

const moves: Move[] = [
  { name: "Welcome", start: 0, end: 30, kind: "talk" },
  { name: "Cat cow", start: 30, end: 90 },
  { name: "Downward dog", start: 90, end: 150 },
  { name: "Low lunge", start: 150, end: 245 },
  { name: "Thanks for watching", start: 245, end: 260, kind: "talk" },
];

const fresh = () => freshVersion("abcdefghijk", moves);
const idOf = (name: string, version = fresh()) => version.steps.find((s) => s.move.name === name)?.id ?? "";

describe("freshVersion", () => {
  it("starts with talk parts removed and every move kept, in time order", () => {
    const v = fresh();
    expect(v.steps.map((s) => [s.move.name, s.removed])).toEqual([
      ["Welcome", true],
      ["Cat cow", false],
      ["Downward dog", false],
      ["Low lunge", false],
      ["Thanks for watching", true],
    ]);
    expect(isChanged(v)).toBe(false);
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
    expect(isChanged(v)).toBe(true);
    const back = applyEdit(v, { type: "reset" });
    expect(back.steps.map((s) => [s.move.name, s.removed, s.speed])).toEqual(
      fresh().steps.map((s) => [s.move.name, s.removed, s.speed]),
    );
    expect(isChanged(back)).toBe(false);
    expect(isChanged(originalVersion(v))).toBe(false);
  });
});

describe("stepTags", () => {
  it("tags talk, a speed that is not 1, and copies (no number: a copy can sit before its original)", () => {
    let v = applyEdit(fresh(), { type: "copy", id: idOf("Cat cow") });
    v = applyEdit(v, { type: "copy", id: idOf("Cat cow", v) });
    v = applyEdit(v, { type: "speed", id: v.steps[3].id, speed: 0.75 });
    expect(stepTags(v.steps)).toEqual([["talk"], [], ["copy"], ["0.75×", "copy"], [], [], ["talk"]]);
  });
});

describe("isChanged", () => {
  it("sees a removed move, a talk part put back and an order change", () => {
    expect(isChanged(applyEdit(fresh(), { type: "remove", id: idOf("Low lunge") }))).toBe(true);
    expect(isChanged(applyEdit(fresh(), { type: "restore", id: idOf("Welcome") }))).toBe(true);
    expect(isChanged(applyEdit(fresh(), { type: "move", id: idOf("Cat cow"), to: 3 }))).toBe(true);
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
    expect(view.rows[0].tags).toEqual(["talk"]);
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
    expect(view.rows.filter((r) => r.isCopy).map((r) => r.tags)).toEqual([["copy"]]);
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

describe("the row's ⋯ menu", () => {
  it("offers speed, duplicate, remove, move up and move down, greying what cannot be done", () => {
    const first = rowMenu({ index: 0, removed: false, isCopy: false }, 3);
    expect(first.map((i) => [i.kind, i.label, i.disabled])).toEqual([
      ["speed", "Playback speed", false],
      ["duplicate", "Duplicate move", false],
      ["remove", "Remove move", false],
      ["up", "Move up", true],
      ["down", "Move down", false],
    ]);
    expect(rowMenu({ index: 2, removed: false, isCopy: false }, 3).find((i) => i.kind === "down")?.disabled).toBe(true);
    // A copy is deleted, a removed move is put back (and has no speed to set).
    expect(rowMenu({ index: 1, removed: false, isCopy: true }, 3)[2].kind).toBe("deleteCopy");
    const removed = rowMenu({ index: 1, removed: true, isCopy: false }, 3);
    expect(removed[2].kind).toBe("restore");
    expect(removed[0].disabled).toBe(true);
  });

  it("turns an item into the edit it makes", () => {
    expect(menuAction("duplicate", "s1", 1, 3)).toEqual({ type: "copy", id: "s1" });
    expect(menuAction("remove", "s1", 1, 3)).toEqual({ type: "remove", id: "s1" });
    expect(menuAction("up", "s1", 1, 3)).toEqual({ type: "move", id: "s1", to: 0 });
    expect(menuAction("down", "s1", 1, 3)).toEqual({ type: "move", id: "s1", to: 2 });
    expect(menuAction("down", "s1", 2, 3)).toBeNull();
    // Playback speed opens the speed choice: no edit yet.
    expect(menuAction("speed", "s1", 1, 3)).toBeNull();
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

