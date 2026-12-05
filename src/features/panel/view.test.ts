import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { dragTo, formatTime, movesSignature, scaleFromCorner } from "./view";

const moves: Move[] = [
  { name: "Child's pose", start: 0, end: 65 },
  { name: "Downward dog", start: 65, end: 130 },
  { name: "Warrior two", start: 130, end: 200 },
];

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

describe("scaleFromCorner", () => {
  const box = { width: 400, height: 80 };
  const room = { width: 2000, height: 1000 };
  it("grows by how far the corner is pulled, in proportion to the timer", () => {
    expect(scaleFromCorner(1.4, { dx: 200, dy: 0 }, box, room, 0.75, 2.5)).toBeCloseTo(2.1);
    expect(scaleFromCorner(1.4, { dx: -100, dy: 0 }, box, room, 0.75, 2.5)).toBeCloseTo(1.05);
  });
  it("a downward pull grows it too: the axis moved most decides", () => {
    // 40 px down is half the height; 20 px right is only 5% of the width.
    expect(scaleFromCorner(1, { dx: 20, dy: 40 }, box, room, 0.75, 2.5)).toBeCloseTo(1.5);
  });
  it("stays between the smallest and biggest size", () => {
    expect(scaleFromCorner(1.4, { dx: 5000, dy: 0 }, box, room, 0.75, 2.5)).toBe(2.5);
    expect(scaleFromCorner(1.4, { dx: -380, dy: 0 }, box, room, 0.75, 2.5)).toBe(0.75);
  });
  it("never grows past the player's edge", () => {
    // 600 px of room to the right: the timer can be 1.5 times as wide, no more.
    expect(scaleFromCorner(1, { dx: 900, dy: 0 }, box, { width: 600, height: 1000 }, 0.75, 2.5)).toBeCloseTo(1.5);
    expect(scaleFromCorner(1, { dx: 0, dy: 300 }, box, { width: 2000, height: 100 }, 0.75, 2.5)).toBeCloseTo(1.25);
  });
  it("keeps its size for an empty box", () => {
    expect(scaleFromCorner(1.4, { dx: 50, dy: 50 }, { width: 0, height: 0 }, room, 0.75, 2.5)).toBe(1.4);
  });
});
