import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import {
  clampSpeed,
  createVersion,
  deleteCopy,
  duplicateStep,
  moveStep,
  playOrder,
  reconcile,
  removeMove,
  resetToOriginal,
  restoreMove,
  roundsOf,
  sameVersion,
  setRounds,
  setSpeed,
  stepIndex,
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
/** Each segment as "name copyNumber/copies". */
const counted = (version = fresh(), list = moves) =>
  playOrder(list, version).segments.map((s) => `${s.name} ${s.copyNumber}/${s.copies}`);

describe("plain cut", () => {
  it("plays every move once, in order, at normal speed", () => {
    expect(playOrder(moves, fresh()).segments).toEqual([
      { moveIndex: 0, name: "Cat cow", start: 10, end: 40, speed: 1, stepId: "s0", copyNumber: 1, copies: 1, round: 1, rounds: 1 },
      { moveIndex: 1, name: "Downward dog", start: 40, end: 70, speed: 1, stepId: "s1", copyNumber: 1, copies: 1, round: 1, rounds: 1 },
      { moveIndex: 2, name: "Child's pose", start: 70, end: 100, speed: 1, stepId: "s2", copyNumber: 1, copies: 1, round: 1, rounds: 1 },
    ]);
  });

  it("gives every step its own id", () => {
    expect(fresh().steps.map((s) => s.id)).toEqual(["s0", "s1", "s2"]);
    expect(fresh().steps.every((s) => s.copyOf === null)).toBe(true);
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

describe("copy with +", () => {
  it("puts an exact copy right after the step, with a new id", () => {
    const version = duplicateStep(setSpeed(fresh(), 1, 0.75), 1);
    expect(version.steps).toHaveLength(4);
    expect(version.steps[2]).toEqual({ id: "s3", move: moves[1], removed: false, speed: 0.75, copyOf: "s1" });
    expect(order(version)).toEqual(["Cat cow@1", "Downward dog@0.75", "Downward dog@0.75", "Child's pose@1"]);
  });

  it("a copy of a removed step is not removed", () => {
    const version = duplicateStep(removeMove(fresh(), 0), 0);
    expect(version.steps[1].removed).toBe(false);
    expect(order(version)).toEqual(["Cat cow@1", "Downward dog@1", "Child's pose@1"]);
  });

  it("a copy of a copy points at the same original and never repeats an id", () => {
    let version = duplicateStep(fresh(), 0); // s0, s3, s1, s2
    version = duplicateStep(version, 1); // s0, s3, s4, s1, s2
    expect(version.steps.map((s) => `${s.id}<${s.copyOf}`)).toEqual([
      "s0<null",
      "s3<s0",
      "s4<s0",
      "s1<null",
      "s2<null",
    ]);
    expect(new Set(version.steps.map((s) => s.id)).size).toBe(5);
  });

  it("a new id never clashes with one still in the list after a copy was deleted", () => {
    // s0, s4, s3, s1, s2 -> delete s3 -> copy s0 again
    const version = duplicateStep(deleteCopy(duplicateStep(duplicateStep(fresh(), 0), 0), 2), 0);
    expect(version.steps.map((s) => s.id)).toEqual(["s0", "s5", "s4", "s1", "s2"]);
  });

  it("can be moved anywhere on its own", () => {
    const version = moveStep(duplicateStep(fresh(), 0), 1, 3);
    expect(counted(version)).toEqual(["Cat cow 1/2", "Downward dog 1/1", "Child's pose 1/1", "Cat cow 2/2"]);
    expect(playOrder(moves, version).segments.map((s) => s.moveIndex)).toEqual([0, 1, 2, 0]);
  });

  it("can be removed without touching the original, and the original without touching the copy", () => {
    const copied = duplicateStep(fresh(), 1);
    expect(counted(removeMove(copied, 2))).toEqual(["Cat cow 1/1", "Downward dog 1/1", "Child's pose 1/1"]);
    const originalGone = removeMove(copied, 1);
    expect(playOrder(moves, originalGone).segments.map((s) => s.stepId)).toEqual(["s0", "s3", "s2"]);
  });

  it("can be deleted for good, but a move from the cut cannot", () => {
    const copied = duplicateStep(fresh(), 1);
    expect(deleteCopy(copied, 2)).toEqual(fresh());
    expect(deleteCopy(copied, 1)).toBe(copied);
    expect(deleteCopy(copied, 9)).toBe(copied);
  });

  it("gets its own speed", () => {
    const version = setSpeed(duplicateStep(fresh(), 0), 1, 1.25);
    expect(order(version).slice(0, 2)).toEqual(["Cat cow@1", "Cat cow@1.25"]);
  });

  it("numbers copies in play order, counting only the ones that play", () => {
    let version = duplicateStep(duplicateStep(fresh(), 1), 1); // dog, dog copy, dog copy
    version = moveStep(version, 3, 0); // a copy goes first
    expect(counted(version)).toEqual([
      "Downward dog 1/3",
      "Cat cow 1/1",
      "Downward dog 2/3",
      "Downward dog 3/3",
      "Child's pose 1/1",
    ]);
    expect(counted(removeMove(version, 2))).toEqual([
      "Downward dog 1/2",
      "Cat cow 1/1",
      "Downward dog 2/2",
      "Child's pose 1/1",
    ]);
  });

  it("finds a step's place by id after moving it", () => {
    const version = moveStep(duplicateStep(fresh(), 0), 1, 3);
    expect(stepIndex(version, "s3")).toBe(3);
    expect(stepIndex(version, "nope")).toBe(-1);
  });

  it("ignores a bad index", () => {
    const version = fresh();
    expect(duplicateStep(version, 3)).toBe(version);
    expect(duplicateStep(version, -1)).toBe(version);
    expect(duplicateStep(version, 0.5)).toBe(version);
  });
});

describe("reorder", () => {
  it("moves a step later", () => {
    expect(order(moveStep(fresh(), 0, 2))).toEqual(["Downward dog@1", "Child's pose@1", "Cat cow@1"]);
  });

  it("moves a step earlier, keeping its changes and its id", () => {
    const version = moveStep(setSpeed(fresh(), 2, 0.75), 2, 0);
    expect(order(version)).toEqual(["Child's pose@0.75", "Cat cow@1", "Downward dog@1"]);
    expect(version.steps[0].id).toBe("s2");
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

  it("takes any speed in the range, rounded to the step", () => {
    let version = setSpeed(fresh(), 0, 0.85);
    version = setSpeed(version, 1, 0.83);
    version = setSpeed(version, 2, 1.475);
    expect(order(version)).toEqual(["Cat cow@0.85", "Downward dog@0.85", "Child's pose@1.5"]);
  });

  it("clamps a speed outside the range to its nearest end instead of resetting it to 1", () => {
    expect(order(setSpeed(fresh(), 0, 2))[0]).toBe("Cat cow@1.5");
    expect(order(setSpeed(fresh(), 0, 0.1))[0]).toBe("Cat cow@0.5");
    expect(order(setSpeed(fresh(), 0, -3))[0]).toBe("Cat cow@0.5");
  });

  it("ignores a bad index, and treats a speed that is not a number as normal speed", () => {
    const version = fresh();
    expect(setSpeed(version, 5, 0.75)).toBe(version);
    expect(setSpeed(version, 0.5, 0.75)).toBe(version);
    expect(order(setSpeed(setSpeed(version, 0, 0.75), 0, NaN))[0]).toBe("Cat cow@1");
  });
});

describe("clampSpeed", () => {
  it.each([
    [1, 1],
    [0.75, 0.75],
    [1.25, 1.25],
    [0.85, 0.85],
    [0.8500000001, 0.85],
    [0.1 + 0.2 + 0.55, 0.85],
    [0.87, 0.85],
    [0.88, 0.9],
    [0.5, 0.5],
    [1.5, 1.5],
    [0.49, 0.5],
    [9, 1.5],
    [-1, 0.5],
    [Infinity, 1],
    [NaN, 1],
    ["1.25", 1],
    [undefined, 1],
  ])("%s gives %s", (input, expected) => {
    expect(clampSpeed(input)).toBe(expected);
  });

  it("gives every step from 0.5 to 1.5 back unchanged, with no float noise", () => {
    for (let i = 0; i <= 20; i++) {
      const speed = Number((0.5 + i * 0.05).toFixed(2));
      expect(clampSpeed(speed)).toBe(speed);
      expect(String(clampSpeed(speed)).length).toBeLessThanOrEqual(4);
    }
  });
});

describe("reset to original", () => {
  it("undoes removes, copies, speeds and order", () => {
    let version = fresh();
    version = removeMove(version, 0);
    version = duplicateStep(version, 1);
    version = duplicateStep(version, 1);
    version = setSpeed(version, 2, 0.75);
    version = moveStep(version, 4, 0);
    version = moveStep(version, 3, 0);
    expect(resetToOriginal(version)).toEqual(fresh());
  });

  it("keeps a move whose only playing step was a copy", () => {
    const version = removeMove(duplicateStep(fresh(), 0), 0);
    expect(resetToOriginal(version)).toEqual(fresh());
  });
});

describe("a move list that changed after saving", () => {
  it("keeps changes for moves that still match, using the cutter's new name and times", () => {
    const saved = setSpeed(fresh(), 1, 0.75);
    const newCut: Move[] = [moves[0], { name: "Down dog", start: 40.3, end: 69.8 }, moves[2]];
    const result = reconcile(saved, newCut);
    expect(result.dropped).toEqual([]);
    expect(result.added).toEqual([]);
    expect(result.version.steps[1]).toEqual({ id: "s1", move: newCut[1], removed: false, speed: 0.75, copyOf: null });
  });

  it("keeps copies of a move that still matches, with their own speed and place, and the new name", () => {
    let saved = duplicateStep(fresh(), 1); // s0, s1, s3, s2
    saved = setSpeed(moveStep(saved, 2, 0), 0, 1.25); // s3 (copy, 1.25), s0, s1, s2
    const newCut: Move[] = [moves[0], { name: "Down dog", start: 40.2, end: 70 }, moves[2]];
    const result = playOrder(newCut, saved);
    expect(result.dropped).toEqual([]);
    expect(result.segments.map((s) => `${s.stepId} ${s.name}#${s.moveIndex}@${s.speed}`)).toEqual([
      "s3 Down dog#1@1.25",
      "s0 Cat cow#0@1",
      "s1 Down dog#1@1",
      "s2 Child's pose#2@1",
    ]);
  });

  it("drops a gone move together with its copies and reports them all", () => {
    let saved = duplicateStep(fresh(), 1); // s0, s1, s3, s2
    saved = moveStep(saved, 2, 0); // s3, s0, s1, s2
    const newCut = [moves[0], moves[2]];
    const result = playOrder(newCut, saved);
    expect(result.dropped.map((s) => `${s.id}<${s.copyOf}`)).toEqual(["s3<s1", "s1<null"]);
    expect(result.segments.map((s) => `${s.name}#${s.moveIndex}`)).toEqual(["Cat cow#0", "Child's pose#1"]);
  });

  it("drops a copy's move even when the copy was the only one playing", () => {
    const saved = removeMove(duplicateStep(fresh(), 1), 1);
    const result = playOrder([moves[0], moves[2]], saved);
    expect(result.dropped.map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(result.segments.map((s) => s.name)).toEqual(["Cat cow", "Child's pose"]);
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
    expect(result.version.steps.map((s) => s.id)).toEqual(["s2", "s0", "s3", "s4"]);
  });

  it("puts a new move after the copies right behind the earlier move", () => {
    const saved = duplicateStep(createVersion("vid1", [moves[0], moves[2]]), 0); // cat, cat copy, child
    const result = playOrder(moves, saved);
    expect(result.added.map((m) => m.name)).toEqual(["Downward dog"]);
    expect(counted(result.version)).toEqual(["Cat cow 1/2", "Cat cow 2/2", "Downward dog 1/1", "Child's pose 1/1"]);
  });

  it("puts a new move first when no earlier move was kept", () => {
    const newCut: Move[] = [{ name: "Warm up", start: 0, end: 10 }, ...moves];
    const result = playOrder(newCut, moveStep(fresh(), 0, 2));
    expect(result.added.map((m) => m.name)).toEqual(["Warm up"]);
    expect(result.segments.map((s) => s.name)).toEqual(["Warm up", "Downward dog", "Child's pose", "Cat cow"]);
  });

  it("an empty new cut drops everything without crashing", () => {
    const result = playOrder([], duplicateStep(fresh(), 0));
    expect(result.segments).toEqual([]);
    expect(result.dropped).toHaveLength(4);
  });

  it("two moves with the same times each match once, and a copy follows its own original", () => {
    const twice: Move[] = [
      { name: "Side plank", start: 10, end: 40 },
      { name: "Side plank", start: 10, end: 40 },
    ];
    const saved = duplicateStep(setSpeed(createVersion("vid1", twice), 1, 1.25), 1);
    const result = playOrder(twice, saved);
    expect(result.dropped).toEqual([]);
    expect(result.segments.map((s) => `${s.moveIndex}@${s.speed} ${s.copyNumber}/${s.copies}`)).toEqual([
      "0@1 1/1",
      "1@1.25 1/2",
      "1@1.25 2/2",
    ]);
  });
});

describe("saved preference helpers", () => {
  const cut: Move[] = [
    { name: "Cat cow", start: 10, end: 40 },
    { name: "Downward dog", start: 40, end: 70 },
  ];
  it("withSpeed puts every step at one speed (clamped)", async () => {
    const { withSpeed } = await import("./engine");
    expect(withSpeed(createVersion("v", cut), 0.9).steps.map((s) => s.speed)).toEqual([0.9, 0.9]);
    expect(withSpeed(createVersion("v", cut), 9).steps[0].speed).toBe(1.5);
  });
  it("movesOfVersion gives the moves in time order, without copies", async () => {
    const { movesOfVersion, moveStep, duplicateStep } = await import("./engine");
    const v = moveStep(duplicateStep(createVersion("v", cut), 0), 2, 0);
    expect(movesOfVersion(v).map((m) => m.name)).toEqual(["Cat cow", "Downward dog"]);
  });
  it("sameVersion is true only when the order, removals, speeds and copies all match", async () => {
    const { sameVersion, setSpeed, removeMove, moveStep } = await import("./engine");
    const v = createVersion("v", cut);
    expect(sameVersion(v, createVersion("v", cut))).toBe(true);
    expect(sameVersion(v, setSpeed(v, 0, 0.75))).toBe(false);
    expect(sameVersion(v, removeMove(v, 1))).toBe(false);
    expect(sameVersion(v, moveStep(v, 1, 0))).toBe(false);
  });
});

describe("rounds", () => {
  it("plays one row N times back to back at its speed, keeping one row", () => {
    const v = setRounds(setSpeed(fresh(), 1, 0.85), 1, 3);
    expect(v.steps).toHaveLength(3);
    expect(order(v)).toEqual(["Cat cow@1", "Downward dog@0.85", "Downward dog@0.85", "Downward dog@0.85", "Child's pose@1"]);
    expect(counted(v)).toEqual(["Cat cow 1/1", "Downward dog 1/3", "Downward dog 2/3", "Downward dog 3/3", "Child's pose 1/1"]);
    expect(playOrder(moves, v).segments.slice(1, 4).map((s) => [s.stepId, s.round, s.rounds])).toEqual([
      ["s1", 1, 3],
      ["s1", 2, 3],
      ["s1", 3, 3],
    ]);
  });

  it("goes from 1 to the most rounds; out of range or not whole leaves it unchanged; 1 round is stored as none", () => {
    const v = fresh();
    expect(setRounds(v, 0, 0)).toBe(v);
    expect(setRounds(v, 0, 11)).toBe(v);
    expect(setRounds(v, 0, 1.5)).toBe(v);
    expect(setRounds(v, 9, 2)).toBe(v);
    expect(setRounds(v, 0, 1)).toBe(v);
    const two = setRounds(v, 0, 2);
    expect(two.steps[0].rounds).toBe(2);
    expect(sameVersion(two, v)).toBe(false);
    const one = setRounds(two, 0, 1);
    expect("rounds" in one.steps[0]).toBe(false);
    expect(sameVersion(one, v)).toBe(true);
    expect(roundsOf({ rounds: 99 })).toBe(10);
    expect(roundsOf({})).toBe(1);
  });

  it("a removed row plays no round; reset takes rounds away; a new copy starts at 1 round", () => {
    const v = setRounds(fresh(), 1, 2);
    expect(order(removeMove(v, 1))).toEqual(["Cat cow@1", "Child's pose@1"]);
    expect(resetToOriginal(v).steps.every((s) => roundsOf(s) === 1)).toBe(true);
    expect(roundsOf(duplicateStep(v, 1).steps[2])).toBe(1);
  });

  it("an old version with copies (moved, at their own speed) plays exactly as before", () => {
    // Downward dog copied twice; one copy moved to the top at 1.25×, the other removed.
    let v = duplicateStep(duplicateStep(fresh(), 1), 1);
    v = setSpeed(moveStep(v, 2, 0), 0, 1.25);
    v = removeMove(v, 3);
    expect(order(v)).toEqual(["Downward dog@1.25", "Cat cow@1", "Downward dog@1", "Child's pose@1"]);
    expect(v.steps.map((s) => s.copyOf === null)).toEqual([false, true, true, false, true]);
    expect(playOrder(moves, v).segments.every((s) => s.round === 1 && s.rounds === 1)).toBe(true);
  });
});
