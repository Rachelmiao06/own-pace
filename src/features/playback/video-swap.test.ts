import { describe, expect, it } from "vitest";
import { videoToSwitchTo } from "./video-swap";

describe("videoToSwitchTo", () => {
  const oldVideo = { name: "old" };
  const newVideo = { name: "new" };

  it("switches when a different element is on the page", () => {
    expect(videoToSwitchTo(oldVideo, newVideo)).toBe(newVideo);
  });

  it("keeps the current element when it is still the one on the page", () => {
    expect(videoToSwitchTo(oldVideo, oldVideo)).toBeNull();
  });

  it("keeps the current element while no video is on the page (mid-swap)", () => {
    expect(videoToSwitchTo(oldVideo, null)).toBeNull();
    expect(videoToSwitchTo(oldVideo, undefined)).toBeNull();
  });
});
