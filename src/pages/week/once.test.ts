import { describe, expect, it } from "vitest";
import { clickGate, isEcho } from "./once";

describe("clickGate (eval F3)", () => {
  it("lets the first click through and refuses the rest of a double or triple click", () => {
    const pass = clickGate(400);
    expect(pass(1, 1000)).toBe(true);
    expect(pass(2, 1120)).toBe(false);
    expect(pass(3, 1240)).toBe(false);
  });

  it("refuses a second tap soon after (touch can report each tap as a single), not one later", () => {
    const pass = clickGate(400);
    expect(pass(1, 1000)).toBe(true);
    expect(pass(1, 1200)).toBe(false);
    expect(pass(1, 1500)).toBe(true);
  });

  it("always lets the keyboard through (detail 0)", () => {
    const pass = clickGate(400);
    expect(pass(1, 1000)).toBe(true);
    expect(pass(0, 1010)).toBe(true);
    expect(pass(0, 1020)).toBe(true);
  });
});

describe("isEcho", () => {
  it("is the rest of the press that opened a panel: a 2nd click, or a pointer click right after", () => {
    expect(isEcho(2, 5000, 1000, 400)).toBe(true);
    expect(isEcho(1, 1200, 1000, 400)).toBe(true);
    expect(isEcho(1, 1500, 1000, 400)).toBe(false);
    expect(isEcho(0, 1001, 1000, 400)).toBe(false);
  });
});
