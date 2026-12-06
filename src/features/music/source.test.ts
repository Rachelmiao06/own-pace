import { describe, expect, it } from "vitest";
import { trackSettings as s } from "./content";
import { type AudioLike, createTrackSource } from "./source";

/** Fake <audio> elements on a fake clock: nothing is loaded or heard. */
function rig(opts: { active?: boolean; refuseOnce?: boolean; duration?: number } = {}) {
  let now = 0;
  let refuse = opts.refuseOnce ?? false;
  let tickFn: (() => void) | null = null;
  const made: (AudioLike & { played: number; paused: boolean })[] = [];
  let gesture: (() => void) | null = null;
  let active = opts.active ?? true;
  const source = createTrackSource(
    {
      audio: (src) => {
        const a = {
          src,
          volume: 1,
          currentTime: 0,
          duration: opts.duration ?? 100,
          paused: true,
          played: 0,
          play() {
            if (refuse) {
              refuse = false;
              return Promise.reject(new Error("NotAllowedError"));
            }
            a.paused = false;
            a.played++;
            return Promise.resolve();
          },
          pause() {
            a.paused = true;
          },
        };
        made.push(a);
        return a;
      },
      url: (path) => `ext://${path}`,
      now: () => now,
      hasBeenActive: () => active,
      onGesture: (fn) => {
        gesture = fn;
        return () => {
          gesture = null;
        };
      },
      setInterval: (fn) => {
        tickFn = fn;
        return 1;
      },
      clearInterval: () => {
        tickFn = null;
      },
    },
    ["a.mp3", "b.mp3"],
  );
  /** Moves the clock in tick steps; playing elements advance their time. */
  const advance = (ms: number) => {
    for (let t = 0; t < ms; t += s.tickMs) {
      now += s.tickMs;
      for (const a of made) if (!a.paused) a.currentTime += s.tickMs / 1000;
      tickFn?.();
    }
  };
  return {
    source,
    made,
    advance,
    playing: () => made.filter((a) => !a.paused),
    click: () => {
      active = true;
      gesture?.();
    },
    ticking: () => tickFn !== null,
  };
}

describe("the track source", () => {
  it("plays the first track from the extension's files and fades in over about a second", () => {
    const r = rig();
    r.source.setVolume(0.6);
    r.source.play();
    expect(r.source.state()).toBe("playing");
    expect(r.made[0]?.src).toBe("ext://a.mp3");
    expect(r.made[0]?.volume).toBe(0);
    r.advance(500);
    expect(r.made[0]?.volume).toBeCloseTo(0.3, 1);
    r.advance(600);
    expect(r.made[0]?.volume).toBeCloseTo(0.6, 5);
  });

  it("never jumps: each step changes the volume by less than a 1 s fade allows", () => {
    const r = rig();
    r.source.setVolume(1);
    r.source.play();
    let last = 0;
    for (let i = 0; i < 30; i++) {
      r.advance(s.tickMs);
      const v = r.made[0]!.volume;
      expect(Math.abs(v - last)).toBeLessThanOrEqual(s.tickMs / (s.fadeSeconds * 1000) + 1e-9);
      last = v;
    }
  });

  it("fades out over about a second, then lets the audio go and stops ticking", () => {
    const r = rig();
    r.source.play();
    r.advance(1200);
    r.source.stop();
    expect(r.source.state()).toBe("stopping");
    r.advance(500);
    expect(r.made[0]?.volume).toBeCloseTo(0.5, 1);
    r.advance(600);
    expect(r.source.state()).toBe("off");
    expect(r.playing()).toHaveLength(0);
    expect(r.made[0]?.src).toBe("");
    expect(r.ticking()).toBe(false);
  });

  it("play during the fade-out turns around from where it is", () => {
    const r = rig();
    r.source.play();
    r.advance(1200);
    r.source.stop();
    r.advance(500);
    r.source.play();
    expect(r.source.state()).toBe("playing");
    expect(r.made).toHaveLength(1);
    r.advance(1100);
    expect(r.made[0]?.volume).toBeCloseTo(1, 5);
  });

  it("crossfades into the next track over about 2 s before the end, and loops", () => {
    const r = rig({ duration: 10 });
    r.source.play();
    r.advance(8100);
    expect(r.made).toHaveLength(2);
    expect(r.made[1]?.src).toBe("ext://b.mp3");
    r.advance(1000);
    expect(r.made[0]!.volume + r.made[1]!.volume).toBeCloseTo(1, 1);
    r.advance(1100);
    expect(r.made[0]?.paused).toBe(true);
    expect(r.made[1]?.volume).toBeCloseTo(1, 5);
    // b ends the same way and a comes back.
    r.advance(8000);
    expect(r.made[2]?.src).toBe("ext://a.mp3");
  });

  it("switching the list blends into the new first track", () => {
    const r = rig();
    r.source.play();
    r.advance(1200);
    r.source.setTracks(["c.mp3", "d.mp3"]);
    expect(r.made[1]?.src).toBe("ext://c.mp3");
    r.advance(2100);
    expect(r.made[0]?.paused).toBe(true);
    expect(r.playing().map((a) => a.src)).toEqual(["ext://c.mp3"]);
  });

  it("switching the list while off: the next play starts the new list", () => {
    const r = rig();
    r.source.setTracks(["c.mp3"]);
    r.source.play();
    expect(r.made[0]?.src).toBe("ext://c.mp3");
  });

  it("waits for the first click or key when the page has had none, and stop cancels the wait", () => {
    const r = rig({ active: false });
    r.source.play();
    expect(r.source.state()).toBe("waiting");
    expect(r.made).toHaveLength(0);
    r.click();
    expect(r.source.state()).toBe("playing");
    expect(r.playing()).toHaveLength(1);

    const q = rig({ active: false });
    q.source.play();
    q.source.stop();
    expect(q.source.state()).toBe("off");
    q.click();
    expect(q.made).toHaveLength(0);
  });

  it("if the browser refuses to play, it waits for a click and starts fresh", async () => {
    const r = rig({ refuseOnce: true });
    r.source.play();
    await Promise.resolve();
    await Promise.resolve();
    expect(r.source.state()).toBe("waiting");
    r.click();
    expect(r.source.state()).toBe("playing");
    expect(r.made[0]?.src).toBe("");
    expect(r.playing()).toHaveLength(1);
  });

  it("ducks under the chime and comes back", () => {
    const r = rig();
    r.source.play();
    r.advance(1200);
    r.source.duck(1000);
    expect(r.made[0]?.volume).toBeCloseTo(s.duckLevel, 5);
    r.advance(1100);
    expect(r.made[0]?.volume).toBeCloseTo(1, 5);
  });

  it("stopNow (the tab closing) stops at once", () => {
    const r = rig();
    r.source.play();
    r.source.stopNow();
    expect(r.source.state()).toBe("off");
    expect(r.playing()).toHaveLength(0);
  });

  it("reports each state change once", () => {
    const r = rig();
    const seen: string[] = [];
    r.source.onState((st) => seen.push(st));
    r.source.play();
    r.source.play();
    r.source.stop();
    r.advance(1100);
    expect(seen).toEqual(["playing", "stopping", "off"]);
  });
});
