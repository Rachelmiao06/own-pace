import { describe, expect, it } from "vitest";
import { pressGuard } from "./press-guard";

describe("pressGuard (eval F3: a double press never undoes itself)", () => {
  const clock = () => {
    let t = 1000;
    return { now: () => t, wait: (ms: number) => (t += ms) };
  };

  it("a single click counts", () => {
    const c = clock();
    const accept = pressGuard(400, c.now);
    expect(accept({ detail: 1 })).toBe(true);
  });

  it("the second click of a double-click or double tap is ignored", () => {
    const c = clock();
    const accept = pressGuard(400, c.now);
    expect(accept({ detail: 1 })).toBe(true);
    c.wait(120);
    expect(accept({ detail: 2 })).toBe(false);
    expect(accept({ detail: 3 })).toBe(false);
  });

  it("a repeat within the gap is ignored even when the browser counted it as a first click (redrawn control)", () => {
    const c = clock();
    const accept = pressGuard(400, c.now);
    expect(accept({ detail: 1 })).toBe(true);
    c.wait(150);
    expect(accept({ detail: 1 })).toBe(false);
  });

  it("a click after the gap counts again: two deliberate presses still work", () => {
    const c = clock();
    const accept = pressGuard(400, c.now);
    expect(accept({ detail: 1 })).toBe(true);
    c.wait(450);
    expect(accept({ detail: 1 })).toBe(true);
  });

  it("an ignored repeat does not push the gap further out", () => {
    const c = clock();
    const accept = pressGuard(400, c.now);
    accept({ detail: 1 });
    c.wait(300);
    expect(accept({ detail: 1 })).toBe(false);
    c.wait(150);
    expect(accept({ detail: 1 })).toBe(true);
  });

  it("keyboard presses (detail 0) always count", () => {
    const c = clock();
    const accept = pressGuard(400, c.now);
    expect(accept({ detail: 0 })).toBe(true);
    expect(accept({ detail: 0 })).toBe(true);
    expect(accept({ detail: 1 })).toBe(true);
    expect(accept({ detail: 0 })).toBe(true);
  });
});
