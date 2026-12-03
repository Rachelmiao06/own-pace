import { describe, expect, it } from "vitest";
import { FIGURE_GRID, FIGURE_STROKE, POSES, figureFor, matchPose, poseMarkup, type PoseId } from "./figures";

describe("matchPose", () => {
  const cases: [string, PoseId][] = [
    ["Mountain pose", "mountain"],
    ["Tadasana", "mountain"],
    ["Arms overhead", "overhead"],
    ["Reach up", "overhead"],
    ["Standing forward fold", "forward-fold"],
    ["Ragdoll", "forward-fold"],
    ["Low lunge", "lunge"],
    ["Crescent lunge right side", "lunge"],
    ["Downward dog", "down-dog"],
    ["Down dog", "down-dog"],
    ["Downward-facing dog", "down-dog"],
    ["Plank", "plank"],
    ["Chaturanga", "plank"],
    ["Push-ups", "plank"],
    ["Cobra", "cobra"],
    ["Upward dog", "cobra"],
    ["Up-dog", "cobra"],
    ["Sphinx", "cobra"],
    ["Child's pose", "child"],
    ["Child’s pose (rest)", "child"],
    ["Cat-cow", "cat-cow"],
    ["Cat cow stretch", "cat-cow"],
    ["Tabletop", "cat-cow"],
    ["Warrior two", "warrior"],
    ["Reverse warrior", "warrior"],
    ["Seated forward fold", "seated-fold"],
    ["Paschimottanasana", "seated-fold"],
    ["Savasana", "rest"],
    ["Final rest", "rest"],
    ["Lying twist", "rest"],
    // Chapter names from a real class (Yoga With Adriene, "20-Minute Yoga For Beginners").
    ["Standing posture awareness", "mountain"],
    ["Volcano pose", "overhead"],
    ["Volcano pose and fold", "forward-fold"],
    ["Low lunge and stretches", "lunge"],
    ["Cat-cow spinal movement", "cat-cow"],
    ["Downward-facing dog", "down-dog"],
    ["Child's pose and flow", "child"],
    ["Baby cobra pose", "cobra"],
    ["Plank pose", "plank"],
    // The cross-legged figure.
    ["Closing meditation", "seated"],
    ["Seated breathing", "seated"],
    ["Breath work", "seated"],
    ["Easy pose", "seated"],
    ["Seated twist", "seated"],
    // Combined names keep the more specific pose.
    ["Seated forward bend", "seated-fold"],
    ["Volcano pose with breath", "overhead"],
  ];
  it.each(cases)("%s -> %s", (name, pose) => {
    expect(matchPose(name)).toBe(pose);
  });

  it("gives the neutral standing figure when nothing matches", () => {
    expect(matchPose("Intro")).toBe("stand");
    expect(matchPose("")).toBe("stand");
    expect(matchPose("Warm up")).toBe("stand");
  });

  it("does not match a keyword inside another word", () => {
    // "cat" in "location", "cow" in "cowboy" would be wrong; "rest" in "restorative" too.
    expect(matchPose("Location check")).toBe("stand");
    expect(matchPose("Restorative intro")).toBe("stand");
  });

  it("is case-insensitive", () => {
    expect(matchPose("DOWNWARD DOG")).toBe("down-dog");
  });
});

describe("figure markup", () => {
  it("never contains the move name", () => {
    const name = '<img src=x onerror="alert(1)"> Downward dog';
    const svg = figureFor(name);
    expect(svg).not.toContain("img");
    expect(svg).not.toContain("alert");
    expect(svg).toBe(poseMarkup("down-dog"));
  });

  it("is a bold stick figure: round thick strokes, no fills, a hollow head", () => {
    for (const pose of Object.keys(POSES) as PoseId[]) {
      const svg = poseMarkup(pose);
      expect(svg).toContain(`viewBox="0 0 ${FIGURE_GRID} ${FIGURE_GRID}"`);
      expect(svg.match(/<path/g)).toHaveLength(1);
      // The head is a circle drawn with the same stroke and nothing inside it.
      expect(svg).toMatch(/<circle class="fig-head"[^>]*style="fill: none; stroke: var\(--op-text\)/);
      expect(svg.match(/stroke-linecap: round/g)).toHaveLength(2);
      expect(svg.match(/stroke-linejoin: round/g)).toHaveLength(2);
      expect(svg).not.toMatch(/fill: (?!none)/);
      expect(svg).not.toContain("vector-effect");
      // A few strokes at most.
      expect(POSES[pose].d.match(/M/g)?.length ?? 0).toBeLessThanOrEqual(3);
    }
  });

  it("strokes about a tenth of the figure's height", () => {
    expect(FIGURE_STROKE / FIGURE_GRID).toBeGreaterThan(0.08);
    expect(FIGURE_STROKE / FIGURE_GRID).toBeLessThan(0.12);
  });

  it("keeps every figure, with its stroke, inside the grid", () => {
    const half = FIGURE_STROKE / 2;
    for (const pose of Object.keys(POSES) as PoseId[]) {
      const { head, d } = POSES[pose];
      const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      for (const n of nums) {
        expect(n - half).toBeGreaterThanOrEqual(0);
        expect(n + half).toBeLessThanOrEqual(FIGURE_GRID);
      }
      expect(head.x - head.r - half).toBeGreaterThanOrEqual(0);
      expect(head.y - head.r - half).toBeGreaterThanOrEqual(0);
      expect(head.x + head.r + half).toBeLessThanOrEqual(FIGURE_GRID);
      expect(head.y + head.r + half).toBeLessThanOrEqual(FIGURE_GRID);
    }
  });
});
