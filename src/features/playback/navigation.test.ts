import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listenForNavigation, pageChange } from "./navigation";

describe("pageChange", () => {
  it("a new video id starts that video", () => {
    expect(pageChange(null, "aaaaaaaaaaa")).toEqual({ type: "video", videoId: "aaaaaaaaaaa" });
    expect(pageChange("aaaaaaaaaaa", "bbbbbbbbbbb")).toEqual({ type: "video", videoId: "bbbbbbbbbbb" });
  });

  it("the same video id again does nothing, so three signals start it once", () => {
    let current: string | null = null;
    let starts = 0;
    for (let i = 0; i < 3; i++) {
      const change = pageChange(current, "aaaaaaaaaaa");
      if (change?.type === "video") {
        current = change.videoId;
        starts++;
      }
    }
    expect(starts).toBe(1);
  });

  it("leaving a video is reported once, and not at all when there was none", () => {
    expect(pageChange("aaaaaaaaaaa", null)).toEqual({ type: "leave" });
    expect(pageChange(null, null)).toBeNull();
  });
});

describe("listenForNavigation", () => {
  const fakeDocument = new EventTarget();
  const fakeWindow = new EventTarget();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("window", fakeWindow);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("hears YouTube's event and the Navigation API, and stops cleanly", () => {
    const navigation = new EventTarget();
    vi.stubGlobal("navigation", navigation);
    const onSignal = vi.fn();
    const stop = listenForNavigation("yt-navigate-finish", onSignal);

    fakeDocument.dispatchEvent(new Event("yt-navigate-finish"));
    expect(onSignal).toHaveBeenCalledTimes(1);

    navigation.dispatchEvent(new Event("navigate"));
    expect(onSignal).toHaveBeenCalledTimes(1); // waits for the address bar to change
    vi.advanceTimersByTime(0);
    expect(onSignal).toHaveBeenCalledTimes(2);

    navigation.dispatchEvent(new Event("currententrychange"));
    expect(onSignal).toHaveBeenCalledTimes(3);

    navigation.dispatchEvent(new Event("navigate"));
    stop();
    vi.advanceTimersByTime(0);
    fakeDocument.dispatchEvent(new Event("yt-navigate-finish"));
    navigation.dispatchEvent(new Event("currententrychange"));
    expect(onSignal).toHaveBeenCalledTimes(3);
  });

  it("falls back to popstate without the Navigation API", () => {
    vi.stubGlobal("navigation", undefined);
    const onSignal = vi.fn();
    const stop = listenForNavigation("yt-navigate-finish", onSignal);
    fakeWindow.dispatchEvent(new Event("popstate"));
    expect(onSignal).toHaveBeenCalledTimes(1);
    stop();
    fakeWindow.dispatchEvent(new Event("popstate"));
    expect(onSignal).toHaveBeenCalledTimes(1);
  });
});
