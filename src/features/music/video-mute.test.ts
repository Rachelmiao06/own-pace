import { afterEach, describe, expect, it, vi } from "vitest";
import { insteadSettings } from "./content";
import { loadMusicInstead, saveMusicInstead } from "./settings";
import { createVideoMute, type Mutable } from "./video-mute";

/** A fake page: one video, YouTube's mute button (on by default), a "by hand" flag and timers. Nothing makes sound. */
function page(opts: { button?: "works" | "none" | "dead"; muted?: boolean } = {}) {
  const video: Mutable = { muted: opts.muted ?? false };
  const listeners = new Map<string, Set<(e: { target: unknown }) => void>>();
  const timers: (() => void)[] = [];
  let hand = false;
  let current: Mutable | null = video;
  const presses: number[] = [];
  const fire = (type: string, target: unknown = current) => listeners.get(type)?.forEach((l) => l({ target }));
  const button = opts.button ?? "works";
  const deps = {
    video: () => current,
    pressMuteButton: () => {
      if (button === "none") return false;
      presses.push(1);
      // YouTube's button toggles the video's mute and the element reports it.
      if (button === "works" && current) {
        current.muted = !current.muted;
        fire("volumechange");
      }
      return true;
    },
    byHand: () => hand,
    listen: (type: string, l: (e: { target: unknown }) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(l);
      return () => listeners.get(type)!.delete(l);
    },
    setTimeout: (fn: () => void) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimeout: () => {},
  };
  const unmutedByHand = vi.fn();
  const mute = createVideoMute(deps, unmutedByHand);
  return {
    video,
    mute,
    unmutedByHand,
    presses,
    listeners,
    /** The person (or YouTube, with hand = false) changes the mute; the element reports it. */
    set(muted: boolean, byHand: boolean) {
      hand = byHand;
      if (current) current.muted = muted;
      fire("volumechange");
      hand = false;
    },
    swap(next: Mutable | null) {
      current = next;
    },
    runTimers() {
      timers.splice(0).forEach((fn) => fn());
    },
    fire,
  };
}

describe("muting the video for the calm music", () => {
  it("mutes with YouTube's own button and gives the sound back the same way", () => {
    const p = page();
    p.mute.mute();
    expect(p.video.muted).toBe(true);
    expect(p.presses.length).toBe(1);
    expect(p.mute.holding()).toBe(true);
    p.mute.restore();
    expect(p.video.muted).toBe(false);
    expect(p.presses.length).toBe(2);
    expect(p.mute.holding()).toBe(false);
    // Our own changes are never taken for the person's.
    expect(p.unmutedByHand).not.toHaveBeenCalled();
  });

  it("muting twice presses the button once", () => {
    const p = page();
    p.mute.mute();
    p.mute.mute();
    expect(p.presses.length).toBe(1);
    expect(p.video.muted).toBe(true);
  });

  it("never unmutes a video that was muted before (by the person)", () => {
    const p = page({ muted: true });
    p.mute.mute();
    expect(p.presses.length).toBe(0);
    expect(p.mute.holding()).toBe(false);
    p.mute.restore();
    expect(p.video.muted).toBe(true);
  });

  it("restore without a mute does nothing", () => {
    const p = page();
    p.mute.restore();
    expect(p.video.muted).toBe(false);
    expect(p.presses.length).toBe(0);
  });

  it("without YouTube's button, mutes and unmutes the video element", () => {
    const p = page({ button: "none" });
    p.mute.mute();
    expect(p.video.muted).toBe(true);
    p.mute.restore();
    expect(p.video.muted).toBe(false);
  });

  it("if the button does nothing, the element is muted after a moment and still unmuted on restore", () => {
    const p = page({ button: "dead" });
    p.mute.mute();
    expect(p.video.muted).toBe(false);
    p.runTimers();
    expect(p.video.muted).toBe(true);
    p.mute.restore();
    expect(p.video.muted).toBe(false);
    expect(p.unmutedByHand).not.toHaveBeenCalled();
  });

  it("if the button mutes, the check a moment later changes nothing", () => {
    const p = page();
    p.mute.mute();
    p.runTimers();
    expect(p.presses.length).toBe(1);
    expect(p.video.muted).toBe(true);
  });

  it("the person unmuting by hand wins: it lets go, reports it once, and does not mute again", () => {
    const p = page();
    p.mute.mute();
    p.set(false, true);
    expect(p.unmutedByHand).toHaveBeenCalledTimes(1);
    expect(p.mute.holding()).toBe(false);
    expect(p.video.muted).toBe(false);
    // Turning the switch off afterwards leaves their sound as they set it.
    p.mute.restore();
    expect(p.video.muted).toBe(false);
    expect(p.presses.length).toBe(1);
  });

  it("an unmute by hand during an ad still counts", () => {
    const p = page();
    p.mute.mute();
    p.mute.pause(true);
    p.set(false, true);
    expect(p.unmutedByHand).toHaveBeenCalledTimes(1);
  });

  it("YouTube dropping the mute on its own (no click) is put back, but not during an ad", () => {
    const p = page({ button: "none" });
    p.mute.mute();
    p.set(false, false);
    expect(p.video.muted).toBe(true);
    expect(p.unmutedByHand).not.toHaveBeenCalled();
    p.mute.pause(true);
    p.set(false, false);
    expect(p.video.muted).toBe(false);
    expect(p.unmutedByHand).not.toHaveBeenCalled();
  });

  it("ignores other media elements and volume-only changes (a fade around a jump)", () => {
    const p = page();
    p.mute.mute();
    p.fire("volumechange", { muted: false });
    p.fire("volumechange");
    expect(p.unmutedByHand).not.toHaveBeenCalled();
    expect(p.mute.holding()).toBe(true);
  });

  it("closing the tab gives the sound back, so YouTube does not remember the video as muted", () => {
    const p = page();
    p.mute.mute();
    p.fire("pagehide", null);
    expect(p.video.muted).toBe(false);
  });

  it("destroy gives the sound back and stops listening", () => {
    const p = page();
    p.mute.mute();
    p.mute.destroy();
    expect(p.video.muted).toBe(false);
    expect([...p.listeners.values()].every((set) => set.size === 0)).toBe(true);
  });

  it("with no video there is nothing to mute or restore", () => {
    const p = page();
    p.swap(null);
    p.mute.mute();
    p.mute.restore();
    expect(p.presses.length).toBe(0);
  });
});

describe("the saved calm-music choice", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubStorage(data: Record<string, unknown>) {
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: data[key] }),
          set: async (patch: Record<string, unknown>) => Object.assign(data, patch),
        },
      },
    });
    return data;
  }

  it("is off when nothing is saved, and remembers on and off", async () => {
    const data = stubStorage({});
    expect(await loadMusicInstead()).toBe(false);
    await saveMusicInstead(true);
    expect(data[insteadSettings.storageKey]).toBe(true);
    expect(await loadMusicInstead()).toBe(true);
    await saveMusicInstead(false);
    expect(await loadMusicInstead()).toBe(false);
  });

  it("is off when the saved value is odd or storage fails", async () => {
    stubStorage({ [insteadSettings.storageKey]: "yes" });
    expect(await loadMusicInstead()).toBe(false);
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("quota")) } } });
    expect(await loadMusicInstead()).toBe(false);
  });

  it("plays Calm a little louder than the old under-the-teacher level, and under the ceiling", () => {
    expect(insteadSettings.mood).toBe("calm");
    expect(insteadSettings.volume).toBeGreaterThan(0.3);
    expect(insteadSettings.volume).toBeLessThanOrEqual(0.6);
  });
});
