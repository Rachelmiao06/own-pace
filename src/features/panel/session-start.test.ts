import { afterEach, describe, expect, it, vi } from "vitest";
import { featureFlags } from "../../shared/flags";

// No class is saved or running; chrome.storage is not there in tests, which the classes feature treats as empty.
vi.stubGlobal("chrome", { storage: { local: { get: async () => ({}), set: async () => {} } } });
const { findAutoStart } = await import("./session-start");

const saved = { ...featureFlags };
afterEach(() => Object.assign(featureFlags, saved));

describe("findAutoStart", () => {
  const link = "https://www.youtube.com/watch?v=abcdefghijk#unrush=2.x";

  it("ignores a shared-version link quietly while sharing is hidden", async () => {
    featureFlags.share = false;
    expect(await findAutoStart(link, "abcdefghijk")).toBeNull();
  });

  it("starts from a shared-version link when sharing is on", async () => {
    featureFlags.share = true;
    expect(await findAutoStart(link, "abcdefghijk")).toEqual({ kind: "shared", code: "2.x" });
  });
});
