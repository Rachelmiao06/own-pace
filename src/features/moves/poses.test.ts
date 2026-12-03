import { describe, expect, it } from "vitest";
import { inferName, mainPose, posesIn } from "./poses";

const middle = { first: false, last: false, start: 600, duration: 1800 };

describe("posesIn", () => {
  it("finds poses in the teacher's own words", () => {
    expect(posesIn("step back to your downward facing dog").map((p) => p.name)).toEqual(["Downward dog"]);
    expect(posesIn("Child’s pose, big toes together").map((p) => p.name)).toEqual(["Child's pose"]);
    expect(posesIn("cat and cow to warm up the spine").map((p) => p.name)).toEqual(["Cat-cow"]);
    expect(posesIn("this is your temple pose").map((p) => p.name)).toEqual(["Goddess pose"]);
  });

  it("prefers the more specific name at the same place", () => {
    expect(posesIn("side plank on the right").map((p) => p.name)).toEqual(["Side plank"]);
    expect(posesIn("ten mountain climbers").map((p) => p.name)).toEqual(["Mountain climbers"]);
    expect(posesIn("warrior two, then reverse warrior").map((p) => p.name)).toEqual(["Warrior 2", "Reverse warrior"]);
  });

  it("does not take everyday phrases for exercises", () => {
    expect(posesIn("sit up nice and tall")).toEqual([]);
    expect(posesIn("hips up high knees slightly bent").map((p) => p.name)).not.toContain("High knees");
    expect(posesIn("fold on down")).toEqual([]);
  });

  it("weighs a pose the teacher is going into more than a passing mention", () => {
    const [going] = posesIn("come into downward dog");
    const [passing] = posesIn("downward dog helps the hamstrings");
    expect(going.weight).toBeGreaterThan(passing.weight);
  });

  it("counts a starting position (tabletop) for less than the move done from it", () => {
    expect(mainPose(["come onto all fours for cat cow"])).toBe("Cat-cow");
  });
});

describe("mainPose", () => {
  it("is the pose named most, the earliest on a tie, or null", () => {
    expect(mainPose(["low lunge", "into downward dog", "downward dog again"])).toBe("Downward dog");
    expect(mainPose(["plank", "cobra"])).toBe("Plank");
    expect(mainPose(["breathe in", "breathe out"])).toBeNull();
  });
});

describe("inferName", () => {
  it("calls a greeting at the start 'Welcome' and a goodbye at the end 'Closing'", () => {
    expect(inferName(["hi everyone, welcome back"], { ...middle, first: true, start: 0 }, true, false)).toBe("Welcome");
    expect(inferName(["thank you so much, namaste"], { ...middle, last: true }, false, false)).toBe("Closing");
  });

  it("tells rest and breathing from a flow", () => {
    expect(inferName(["relax completely", "let the body rest", "stillness"], middle, false, false)).toBe("Rest");
    expect(inferName(["inhale deeply", "exhale slowly", "breathe"], middle, false, false)).toBe("Breathing");
    expect(
      inferName(["inhale lift the arms", "exhale bend the knees and fold", "step the feet back", "press the hands"], middle, false, false),
    ).toBe("Flow");
  });

  it("never gives a number", () => {
    expect(inferName([""], middle, false, false)).toBe("Flow");
    expect(inferName(["wake up the body gently"], { ...middle, start: 30 }, false, false)).toBe("Warm-up");
  });
});
