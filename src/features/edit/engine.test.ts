import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import {
  createVersion,
  moveStep,
  playOrder,
  reconcile,
  removeMove,
  resetToOriginal,
  restoreMove,
  setRepeat,
  setSpeed,
} from "./engine";

// Three moves back to back: 10-40, 40-70, 70-100.
const moves: Move[] = [
  { name: "Cat cow", start: 10, end: 40 },
  { name: "Downward dog", start: 40, end: 70 },
  { name: "Child's pose", start: 70, end: 100 },
];

const fresh = () => createVersion("vid1", moves);
/** Just the parts of the play order that matter in most tests. */
const order = (version = fresh(), list = moves) =>
  playOrder(list, version).segments.map((s) => `${s.name}@${s.speed}`);

describe("plain cut", () => {
  it("plays every move once, in order, at normal speed", () => {
    expect(playOrder(moves, fresh()).segments).toEqual([
      { moveIndex: 0, name: "Cat cow", start: 10, end: 40, speed: 1, pass: 1, passes: 1 },
      { moveIndex: 1, name: "Downward dog", start: 40, end: 70, speed: 1, pass: 1, passes: 1 },
      { moveIndex: 2, name: "Child's pose", start: 70, end: 100, speed: 1, pass: 1, passes: 1 },
    ]);
  });

  it("with no saved version is the same as the plain cut", () => {
    expect(playOrder(moves, null).segments).toEqual(playOrder(moves, fresh()).segments);
  });

  it("copies the moves, so changing the cutter's list later does not change the version", () => {
    const list = moves.map((m) => ({ ...m }));
    const version = createVersion("vid1", list);
    list[0].name = "changed";
    expect(version.steps[0].move.name).toBe("Cat cow");
  });
});

describe("remove", () => {
  it("leaves a removed move out of the play order but keeps it listed", () => {
    const version = removeMove(fresh(), 1);
    expect(order(version)).toEqual(["Cat cow@1", "Child's pose@1"]);
    expect(version.steps).toHaveLength(3);
    expect(version.steps[1].removed).toBe(true);
  });

  it("brings a removed move back", () => {
    expect(order(restoreMove(removeMove(fresh(), 1), 1))).toEqual(order());
  });

  it("removing everything gives an empty play order", () => {
    const version = [0, 1, 2].reduce((v, i) => removeMove(v, i), fresh());
    expect(playOrder(moves, version).segments).toEqual([]);
  });

  it("does not modify the version it was given", () => {
    const version = fresh();
    removeMove(version, 0);
    expect(version.steps[0].removed).toBe(false);
  });
});

describe("repeat", () => {
  it("plays a move as many times in a row as set", () => {
    const segments = playOrder(moves, setRepeat(fresh(), 1, 3)).segments;
    expect(segments.map((s) => `${s.name} ${s.pass}/${s.passes}`)).toEqual([
      "Cat cow 1/1",
      "Downward dog 1/3",
      "Downward dog 2/3",
      "Downward dog 3/3",
      "Child's pose 1/1",
    ]);
  });

  it("ignores a repeat count that is not one of the options", () => {
    const version = fresh();
    expect(setRepeat(version, 0, 4)).toBe(version);
    expect(setRepeat(version, 0, 0)).toBe(version);
    expect(setRepeat(version, 0, 1.5)).toBe(version);
  });

  it("a removed move set to ×3 still does not play", () => {
    expect(order(removeMove(setRepeat(fresh(), 0, 3), 0))).toEqual(["Downward dog@1", "Child's pose@1"]);
  });
});

describe("reorder", () => {
  it("moves a step later", () => {
    expect(order(moveStep(fresh(), 0, 2))).toEqual(["Downward dog@1", "Child's pose@1", "Cat cow@1"]);
  });

  it("moves a step earlier, keeping its changes", () => {
    const version = moveStep(setSpeed(fresh(), 2, 0.75), 2, 0);
    expect(order(version)).toEqual(["Child's pose@0.75", "Cat cow@1", "Downward dog@1"]);
  });

  it("keeps moveIndex pointing at the cutter's list after reordering", () => {
    expect(playOrder(moves, moveStep(fresh(), 0, 2)).segments.map((s) => s.moveIndex)).toEqual([1, 2, 0]);
  });

  it("ignores places outside the list", () => {
    const version = fresh();
    expect(moveStep(version, -1, 0)).toBe(version);
    expect(moveStep(version, 0, 3)).toBe(version);
    expect(moveStep(version, 1, 1)).toBe(version);
  });
});

describe("speed", () => {
  it("sets a speed per move", () => {
    const version = setSpeed(setSpeed(fresh(), 0, 0.75), 2, 1.25);
    expect(order(version)).toEqual(["Cat cow@0.75", "Downward dog@1", "Child's pose@1.25"]);
  });

  it("repeats keep the move's speed", () => {
    const version = setRepeat(setSpeed(fresh(), 0, 1.25), 0, 2);
    expect(order(version).slice(0, 2)).toEqual(["Cat cow@1.25", "Cat cow@1.25"]);
  });

  it("ignores a speed that is not one of the steps, and a bad index", () => {
    const version = fresh();
    expect(setSpeed(version, 0, 2)).toBe(version);
    expect(setSpeed(version, 0, NaN)).toBe(version);
    expect(setSpeed(version, 5, 0.75)).toBe(version);
    expect(setSpeed(version, 0.5, 0.75)).toBe(version);
  });
});

describe("reset to original", () => {
  it("undoes removes, repeats, speeds and order", () => {
    let version = fresh();
    version = removeMove(version, 0);
    version = setRepeat(version, 1, 3);
    version = setSpeed(version, 2, 0.75);
    version = moveStep(version, 2, 0);
    expect(resetToOriginal(version)).toEqual(fresh());
  });
});

describe("a move list that changed after saving", () => {
  it("keeps changes for moves that still match, using the cutter's new name and times", () => {
    const saved = setSpeed(setRepeat(fresh(), 1, 2), 1, 0.75);
    const newCut: Move[] = [moves[0], { name: "Down dog", start: 40.3, end: 69.8 }, moves[2]];
    const result = reconcile(saved, newCut);
    expect(result.dropped).toEqual([]);
    expect(result.added).toEqual([]);
    expect(result.version.steps[1]).toEqual({ move: newCut[1], removed: false, repeat: 2, speed: 0.75 });
  });

  it("drops saved moves that are gone and reports them with their changes", () => {
    const saved = moveStep(setRepeat(fresh(), 1, 3), 2, 0); // Child's pose, Cat cow, Downward dog ×3
    const newCut = [moves[0], moves[2]];
    const result = playOrder(newCut, saved);
    expect(result.dropped).toEqual([{ move: moves[1], removed: false, repeat: 3, speed: 1 }]);
    expect(result.segments.map((s) => `${s.name}#${s.moveIndex}`)).toEqual(["Child's pose#1", "Cat cow#0"]);
  });

  it("adds new moves with no changes after the nearest earlier kept move, and reports them", () => {
    // Saved order: Child's pose, Cat cow, Downward dog. The cutter now splits 40-70 into two moves.
    const saved = moveStep(fresh(), 2, 0);
    const newCut: Move[] = [
      moves[0],
      { name: "Down dog", start: 40, end: 55 },
      { name: "Plank", start: 55, end: 70 },
      moves[2],
    ];
    const result = playOrder(newCut, saved);
    expect(result.dropped.map((s) => s.move.name)).toEqual(["Downward dog"]);
    expect(result.added.map((m) => m.name)).toEqual(["Down dog", "Plank"]);
    expect(result.segments.map((s) => s.name)).toEqual(["Child's pose", "Cat cow", "Down dog", "Plank"]);
  });

  it("puts a new move first when no earlier move was kept", () => {
    const newCut: Move[] = [{ name: "Warm up", start: 0, end: 10 }, ...moves];
    const result = playOrder(newCut, moveStep(fresh(), 0, 2));
    expect(result.added.map((m) => m.name)).toEqual(["Warm up"]);
    expect(result.segments.map((s) => s.name)).toEqual(["Warm up", "Downward dog", "Child's pose", "Cat cow"]);
  });

  it("an empty new cut drops everything without crashing", () => {
    const result = playOrder([], setRepeat(fresh(), 0, 2));
    expect(result.segments).toEqual([]);
    expect(result.dropped).toHaveLength(3);
  });

  it("two moves with the same times each match once", () => {
    const twice: Move[] = [
      { name: "Side plank", start: 10, end: 40 },
      { name: "Side plank", start: 10, end: 40 },
    ];
    const saved = setSpeed(createVersion("vid1", twice), 1, 1.25);
    const result = playOrder(twice, saved);
    expect(result.dropped).toEqual([]);
    expect(result.segments.map((s) => `${s.moveIndex}@${s.speed}`)).toEqual(["0@1", "1@1.25"]);
  });
});
