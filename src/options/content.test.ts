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
