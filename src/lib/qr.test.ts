import { describe, expect, it } from "vitest";
import { qrModules } from "./qr";

describe("qrModules", () => {
  it("makes a square code with the three finder squares, growing with the text", () => {
    const small = qrModules("https://unrush-play.vercel.app/play/#p=1&v=abc");
    expect(small.length).toBeGreaterThanOrEqual(21);
    expect(small.every((row) => row.length === small.length)).toBe(true);
    // Finder pattern corners are dark.
    expect(small[0][0] && small[0][small.length - 1] && small[small.length - 1][0]).toBe(true);
    const big = qrModules(`https://unrush-play.vercel.app/play/#${"x".repeat(1500)}`);
    expect(big.length).toBeGreaterThan(small.length);
  });
});
