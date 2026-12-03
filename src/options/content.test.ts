import { describe, expect, it } from "vitest";
import { describeKey, optionsText } from "./content";

describe("describeKey", () => {
  it("says so when no key is saved", () => {
    expect(describeKey(null)).toBe(optionsText.noKey);
  });

  it("shows only the last four characters of a saved key", () => {
    const text = describeKey("abcdefgh12345678");
    expect(text).toContain("5678");
    expect(text).not.toContain("abcdefgh");
  });
});

describe("speed for new videos", () => {
  it("offers the usual speeds and keeps a saved one that is not among them", async () => {
    const { speedChoices, optionsText } = await import("./content");
    expect(speedChoices(0.9)).toEqual(optionsText.speed.choices);
    expect(speedChoices(1.5).at(-1)).toBe(1.5);
    expect(optionsText.speed.label(1)).toBe("1× (normal)");
  });
});
