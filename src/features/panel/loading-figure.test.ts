import { describe, expect, it } from "vitest";
import { cardContent } from "./content";
import { LOADING_FIGURE } from "./loading-figure";

/** Every x,y pair in an SVG path made only of absolute M and L commands. */
const points = (d: string): Array<[number, number]> =>
  [...d.matchAll(/[ML]([\d.]+)[ ,]([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe("loading figure", () => {
  const f = LOADING_FIGURE;
  const all = [f.ground, f.legs, f.upper.body, f.upper.arms].flatMap(points);

  it("stays inside its soft circle", () => {
    for (const [x, y] of all) {
      expect(Math.hypot(x - f.circle.cx, y - f.circle.cy)).toBeLessThanOrEqual(f.circle.r);
    }
  });

  it("reaches its arms up above its head and stands on the ground line", () => {
    const hands = points(f.upper.arms).map(([, y]) => y);
    expect(Math.min(...hands)).toBeLessThan(f.upper.head.cy - f.upper.head.r);
    const groundY = points(f.ground)[0][1];
    expect(Math.max(...points(f.legs).map(([, y]) => y))).toBeLessThanOrEqual(groundY);
  });

  it("sways around the hip, where the body meets the legs", () => {
    expect(points(f.upper.body).at(-1)).toEqual([f.hip.x, f.hip.y]);
    expect(points(f.legs)[0]).toEqual([f.hip.x, f.hip.y]);
  });

  it("has its words in content.ts", () => {
    expect(cardContent.loadingTitle).toBe("Reading the video");
    expect(cardContent.loadingHint).toBe("Finding the moves · the video keeps playing");
  });
});
