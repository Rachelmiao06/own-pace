import { describe, expect, it } from "vitest";
import { shortName } from "./names";

describe("shortName", () => {
  it("drops what adds nothing at a glance", () => {
    expect(shortName("Part the Wild Horse's Mane on Both Side…")).toBe("Part the Wild Horse's Mane");
    expect(shortName("Part the Wild Horse's Mane on Both Sides")).toBe("Part the Wild Horse's Mane");
    expect(shortName("Curve Back Arms on Both Sides (Repulse…")).toBe("Curve Back Arms");
    expect(shortName("Wave Hands Like Clouds 雲手")).toBe("Wave Hands Like Clouds");
    expect(shortName("Jade Lady Weaves Shuttles 左右穿梭")).toBe("Jade Lady Weaves Shuttles");
    expect(shortName("Tree pose, right, left")).toBe("Tree pose");
  });

  it("keeps a name that has nothing to drop, or would become empty", () => {
    expect(shortName("Squats")).toBe("Squats");
    expect(shortName("野马分鬃")).toBe("野马分鬃");
    expect(shortName("(warm-up)")).toBe("(warm-up)");
  });
});
