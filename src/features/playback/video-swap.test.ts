import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { throttled, videoToSwitchTo } from "./video-swap";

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

describe("throttled", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs a burst of calls once, after the wait", () => {
    let runs = 0;
    const t = throttled(() => (runs += 1), 250);
    for (let i = 0; i < 50; i += 1) t.call();
    expect(runs).toBe(0);
    vi.advanceTimersByTime(250);
    expect(runs).toBe(1);
    t.call();
    vi.advanceTimersByTime(250);
    expect(runs).toBe(2);
  });

  it("cancel drops a scheduled run", () => {
    let runs = 0;
    const t = throttled(() => (runs += 1), 250);
    t.call();
    t.cancel();
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
