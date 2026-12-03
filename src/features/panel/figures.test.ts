import { describe, expect, it } from "vitest";
import { POSES, bunCentre, figureFor, linesPath, matchPose, poseMarkup, poseViewBox, recognisedPose, type PoseId } from "./figures";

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

  it("says so when a name names no pose, so a row can show no figure instead of the same one", () => {
    // The HIIT video's rows (QA E34: all seven had the standing figure).
    for (const name of ["Jumping jacks", "Burpees", "High knees", "Take both hands", "Intro"]) expect(recognisedPose(name)).toBeNull();
    expect(recognisedPose("Low lunge, left")).toBe("lunge");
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

  it("is a stick figure: one ink path of lines, a head and a bun, with no fills", () => {
    for (const pose of Object.keys(POSES) as PoseId[]) {
      const svg = poseMarkup(pose);
      expect(svg.match(/<circle/g)).toHaveLength(2);
      expect(svg.match(/<path/g)).toHaveLength(1);
      expect(svg).toContain("stroke: var(--op-text)");
      expect(svg).toContain("stroke-linecap: round");
      expect(svg).toContain("fill: none");
      expect(svg).not.toMatch(/fill: var/);
      // Only absolute moves and lines, so the box can be read from the numbers.
      expect(linesPath(POSES[pose])).toMatch(/^[ML\d .-]+$/);
      // Two separate legs: one sub-path each.
      expect(POSES[pose].legs.match(/M/g)).toHaveLength(2);
    }
  });

  it("puts the bun just outside the head", () => {
    for (const pose of Object.keys(POSES) as PoseId[]) {
      const { head } = POSES[pose];
      const [x, y] = bunCentre(POSES[pose]);
      const distance = Math.hypot(x - head.x, y - head.y);
      expect(distance).toBeGreaterThan(head.r);
      expect(distance).toBeLessThan(head.r + 2);
    }
  });
});

describe("poseViewBox", () => {
  it("is a square that holds the whole head of every pose", () => {
    for (const pose of Object.keys(POSES) as PoseId[]) {
      const [x, y, w, h] = poseViewBox(pose).split(" ").map(Number);
      expect(w).toBe(h);
      const { head } = POSES[pose];
      expect(head.x - head.r).toBeGreaterThanOrEqual(x);
      expect(head.y - head.r).toBeGreaterThanOrEqual(y);
      expect(head.x + head.r).toBeLessThanOrEqual(x + w);
      expect(head.y + head.r).toBeLessThanOrEqual(y + h);
    }
  });

  it("centres a lying figure vertically", () => {
    const [, y, size] = poseViewBox("rest").split(" ").map(Number);
    // The rest figure lies around y = 40; the box's middle should be close to it.
    expect(Math.abs(y + size / 2 - 40)).toBeLessThan(4);
  });
});
