// Fewer jumps, softer jumps (issue #26), against a fake <video> with a volume: segments that follow
// on play straight through, a short gap is passed fast and quiet, a real jump fades out and back in
// (and the user's volume always comes back), the "Next" transition, setSegments mid-play, and an ad
// at the start.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jumpSettings, shortSkipSettings } from "./content";
import { createFader } from "./fade";
import type { JumpMeasure } from "./jump-meter";
import { createSegmentPlayer } from "./segment-player";
import type { SegmentPlayerOptions } from "./segment-player";
import type { PlaySegment, SegmentPlayerState } from "./segments";

class FakeVideo extends EventTarget {
  private time = 0;
  paused = false;
  playbackRate = 1;
  preservesPitch = false;
  volume = 0.63;
  adClasses = new Set<string>();
  seeks: number[] = [];
  /** The rate at the moment of each seek, to check it was set while quiet. */
  ratesAtSeek: number[] = [];
  volumesAtSeek: number[] = [];
  failSeek = false;
  private pendingSeek = false;

  get currentTime(): number {
    return this.time;
  }
  set currentTime(value: number) {
    if (this.failSeek) throw new Error("gone");
    this.time = value;
    this.seeks.push(value);
    this.ratesAtSeek.push(this.playbackRate);
    this.volumesAtSeek.push(this.volume);
    this.pendingSeek = true;
  }
  pause(): void {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  play(): Promise<void> {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  }
  closest(): { classList: { contains: (name: string) => boolean } } {
    return { classList: { contains: (name) => this.adClasses.has(name) } };
  }
  settle(): void {
    if (!this.pendingSeek) return;
    this.pendingSeek = false;
    this.dispatchEvent(new Event("seeking"));
    this.dispatchEvent(new Event("timeupdate"));
    this.dispatchEvent(new Event("seeked"));
  }
  at(time: number): void {
    this.settle();
    this.time = time;
    this.dispatchEvent(new Event("timeupdate"));
  }
  drift(time: number): void {
    this.time = time;
  }
}

const seg = (name: string, start: number, end: number, speed = 1): PlaySegment => ({ name, start, end, speed });
const { fadeMs } = jumpSettings;

function setup(segments: PlaySegment[], options: SegmentPlayerOptions = {}, prepare?: (v: FakeVideo) => void) {
  const video = new FakeVideo();
  prepare?.(video);
  const changes: SegmentPlayerState[] = [];
  const player = createSegmentPlayer(video as unknown as HTMLVideoElement, segments, (s) => changes.push(s), options);
  video.settle();
  // The start's own fade-free seek is done; let its sound check finish.
  vi.advanceTimersByTime(fadeMs);
  return { video, changes, player };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("back-to-back segments", () => {
  it("play straight through with no seek; speed changes without one", () => {
    const { video, player } = setup([seg("Warm-up", 10, 40), seg("Squat", 40, 70, 1.25), seg("Lunge", 70.3, 90, 0.75)]);
    expect(video.seeks).toEqual([10]);
    video.at(40);
    expect(player.getState().index).toBe(1);
    expect(video.playbackRate).toBe(1.25);
    video.at(70);
    expect(player.getState().index).toBe(2);
    expect(video.playbackRate).toBe(0.75);
    expect(video.seeks).toEqual([10]);
    // No fade: the volume was never touched.
    expect(video.volume).toBe(0.63);
    expect(player.getState().transition).toBeNull();
  });

  it("keeps the pitch preserved when the speed changes", () => {
    const { video } = setup([seg("Squat", 10, 40, 1.25)]);
    expect(video.preservesPitch).toBe(true);
  });
});

describe("a short removed gap", () => {
  it("under the threshold is passed fast and quiet, not seeked; the volume comes back exactly", () => {
    const { video, player, changes } = setup([seg("Squat", 10, 40), seg("Lunge", 46, 60, 1.25)]);
    video.at(40);
    expect(video.seeks).toEqual([10]);
    expect(video.playbackRate).toBe(shortSkipSettings.fastSpeed);
    expect(player.getState()).toMatchObject({ index: 1, skipping: true });
    expect(changes.at(-1)).toMatchObject({ index: 1, skipping: true });
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0);
    video.at(46);
    expect(player.getState()).toMatchObject({ index: 1, skipping: false });
    expect(video.playbackRate).toBe(1.25);
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0.63);
    expect(video.seeks).toEqual([10]);
  });

  it("aims a timer at the end of the gap, so the fast part stops on time", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 46, 60)]);
    video.at(40);
    video.at(45.2);
    video.drift(46);
    // 0.8 s of video at 4x is 200 ms.
    vi.advanceTimersByTime(200);
    expect(player.getState().skipping).toBe(false);
    expect(video.playbackRate).toBe(1);
  });

  it("at or over the threshold is a real jump", () => {
    const { video } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], { fadeMs: 0 });
    video.at(39.7);
    expect(video.seeks).toEqual([10, 50]);
  });

  it('"play" plays the gap normally with the sound on; "seek" jumps as before', () => {
    const played = setup([seg("Squat", 10, 40), seg("Lunge", 46, 60, 1.25)], { shortSkip: "play" });
    played.video.at(40);
    expect(played.video.playbackRate).toBe(1);
    expect(played.player.getState().skipping).toBe(true);
    vi.advanceTimersByTime(fadeMs);
    expect(played.video.volume).toBe(0.63);
    played.video.at(46);
    expect(played.video.playbackRate).toBe(1.25);
    expect(played.video.seeks).toEqual([10]);

    const jumped = setup([seg("Squat", 10, 40), seg("Lunge", 46, 60)], { shortSkip: "seek", fadeMs: 0 });
    jumped.video.at(39.7);
    expect(jumped.video.seeks).toEqual([10, 46]);
  });

  it("a scrub during the fast part follows the user and brings the sound back", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 46, 60), seg("Plank", 80, 90)]);
    video.at(40);
    vi.advanceTimersByTime(fadeMs);
    video.dispatchEvent(new Event("seeking"));
    video.drift(85);
    video.dispatchEvent(new Event("seeked"));
    expect(player.getState()).toMatchObject({ index: 2, skipping: false });
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0.63);
  });
});

describe("a real jump", () => {
  const list = [seg("Plank", 70, 100), seg("Squat", 10, 40, 1.25)];

  it("starts 0.3 s early, fades out, sets the speed and seeks while quiet, fades back in to the exact level", () => {
    const { video } = setup(list);
    video.at(99.6);
    expect(video.seeks).toEqual([70]);
    video.at(99.7);
    // Fading: no seek yet, the old speed still on.
    vi.advanceTimersByTime(fadeMs / 2);
    expect(video.seeks).toEqual([70]);
    expect(video.volume).toBeLessThan(0.63);
    expect(video.volume).toBeGreaterThan(0);
    expect(video.playbackRate).toBe(1);
    vi.advanceTimersByTime(fadeMs / 2);
    expect(video.seeks).toEqual([70, 10]);
    expect(video.volumesAtSeek.at(-1)).toBe(0);
    expect(video.playbackRate).toBe(1.25);
    expect(video.ratesAtSeek.at(-1)).toBe(1.25);
    // Still quiet until the seek lands.
    vi.advanceTimersByTime(500);
    expect(video.volume).toBe(0);
    video.settle();
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0.63);
  });

  it("ignores the old segment's ticks during the fade-out", () => {
    const { video, player } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.at(99.7);
    // The state already points at Squat; a tick at 99.8 must not be read as Squat having ended.
    video.at(99.8);
    expect(player.getState().index).toBe(1);
    vi.advanceTimersByTime(fadeMs);
    expect(video.seeks).toEqual([70, 10]);
  });

  it("restores the volume if the seek never lands", () => {
    const { video } = setup(list);
    video.at(99.7);
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0);
    vi.advanceTimersByTime(jumpSettings.landTimeoutMs + fadeMs);
    expect(video.volume).toBe(0.63);
  });

  it("restores the volume if the seek throws", () => {
    const { video } = setup(list);
    video.failSeek = true;
    video.at(99.7);
    vi.advanceTimersByTime(fadeMs * 2);
    expect(video.volume).toBe(0.63);
  });

  it("restores the exact volume on destroy in the middle of a fade", () => {
    const { video, player } = setup(list);
    video.at(99.7);
    vi.advanceTimersByTime(fadeMs / 2);
    expect(video.volume).toBeLessThan(0.63);
    player.destroy();
    expect(video.volume).toBe(0.63);
    vi.advanceTimersByTime(5000);
    expect(video.volume).toBe(0.63);
  });

  it("leaves a volume the user changed mid-fade alone", () => {
    const { video } = setup(list);
    video.at(99.7);
    vi.advanceTimersByTime(fadeMs / 2);
    video.volume = 0.9;
    vi.advanceTimersByTime(fadeMs * 4);
    video.settle();
    vi.advanceTimersByTime(fadeMs * 2);
    expect(video.volume).toBe(0.9);
  });

  it("a scrub during the fade-out cancels the jump", () => {
    const { video, player } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.at(99.7);
    video.dispatchEvent(new Event("seeking"));
    video.drift(55);
    video.dispatchEvent(new Event("seeked"));
    vi.advanceTimersByTime(fadeMs * 2);
    expect(video.seeks).toEqual([70]);
    expect(player.getState().index).toBe(2);
    expect(video.volume).toBe(0.63);
  });

  it("is not faded while paused (nothing to hear)", () => {
    const { video, player } = setup(list, { waitForMe: true });
    video.at(99.7);
    expect(video.paused).toBe(true);
    video.paused = true;
    player.jumpTo(1);
    // jumpTo presses play after the seek; the seek itself happened at once.
    expect(video.seeks).toEqual([70, 10]);
  });

  it("is measured: the gap and whether the target was buffered", () => {
    const jumps: JumpMeasure[] = [];
    const { video } = setup(list, { onJump: (j) => jumps.push(j) });
    video.at(99.7);
    vi.advanceTimersByTime(fadeMs);
    vi.advanceTimersByTime(120);
    video.settle();
    const jump = jumps.at(-1);
    expect(jump).toMatchObject({ from: 99.7, to: 10, buffered: false });
    expect(jump?.seekMs).toBe(120);
    expect(jump?.gapMs).toBe(120);
  });
});

describe("the transition state", () => {
  it('says "Next: <move>" for about a second after a real jump starts', () => {
    const { video, player, changes } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40)]);
    const startedAt = Date.now();
    video.at(99.7);
    expect(player.getState().transition).toEqual({ next: "Squat", until: startedAt + jumpSettings.transitionMs });
    expect(changes.at(-1)?.transition).toEqual({ next: "Squat", until: startedAt + jumpSettings.transitionMs });
    vi.advanceTimersByTime(fadeMs);
    video.settle();
    vi.advanceTimersByTime(jumpSettings.transitionMs);
    expect(player.getState().transition).toBeNull();
    expect(changes.at(-1)?.transition).toBeNull();
  });

  it("is not shown for segments that follow on, or for following the user's scrub", () => {
    const { video, changes } = setup([seg("Squat", 10, 40), seg("Lunge", 40, 60), seg("Plank", 80, 90)]);
    video.at(40);
    video.dispatchEvent(new Event("seeking"));
    video.drift(65);
    video.dispatchEvent(new Event("seeked"));
    expect(changes.every((c) => c.transition === null)).toBe(true);
  });
});

describe("setSegments", () => {
  it("replaces the play order mid-play without a jump, keeping the current segment and taking its new speed", () => {
    const { video, player, changes } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60), seg("Plank", 70, 80)]);
    video.at(20);
    player.setSegments([seg("Plank", 70, 80), seg("Squat", 10, 40, 1.25), seg("Squat", 10, 40, 1.25)]);
    expect(video.seeks).toEqual([10]);
    expect(player.getState().index).toBe(1);
    expect(video.playbackRate).toBe(1.25);
    expect(changes.at(-1)?.index).toBe(1);
    // It plays the new order on: the copy next (a seek back), then nothing.
    video.at(39.7);
    vi.advanceTimersByTime(fadeMs);
    expect(video.seeks).toEqual([10, 10]);
    expect(player.getState().index).toBe(2);
  });

  it("keeps a hold where it is", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], { waitForMe: true });
    video.at(39.7);
    vi.advanceTimersByTime(3000);
    player.setSegments([seg("Plank", 70, 80), seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    expect(player.getState()).toMatchObject({ index: 1, phase: "holding", holdSeconds: 3 });
    expect(video.seeks).toEqual([10]);
  });

  it("moves on (softly) only when the part playing was removed", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60), seg("Plank", 70, 80)]);
    video.at(20);
    player.setSegments([seg("Lunge", 50, 60), seg("Plank", 70, 80)]);
    expect(player.getState().index).toBe(0);
    expect(video.seeks).toEqual([10]);
    vi.advanceTimersByTime(fadeMs);
    expect(video.seeks).toEqual([10, 50]);
    video.settle();
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0.63);
  });

  it("an emptied list finishes; a list after the end stays finished", () => {
    const { player } = setup([seg("Squat", 10, 40)]);
    player.setSegments([]);
    expect(player.getState()).toMatchObject({ index: -1, finished: true });
  });
});

describe("ads", () => {
  it("an ad at the start: nothing happens until it ends, then it goes to the first segment", () => {
    const { video, player } = setup([seg("Squat", 30, 60, 1.25)], {}, (v) => v.adClasses.add("ad-showing"));
    expect(video.seeks).toEqual([]);
    expect(video.playbackRate).toBe(1);
    vi.advanceTimersByTime(5000);
    expect(video.seeks).toEqual([]);
    video.adClasses.clear();
    video.drift(0);
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(video.seeks).toEqual([30]);
    expect(video.playbackRate).toBe(1.25);
    video.settle();
    expect(player.getState()).toMatchObject({ index: 0, phase: "playing" });
  });

  it("tries the start seek again if YouTube drops it right after the ad", () => {
    const { video } = setup([seg("Squat", 30, 60)], {}, (v) => v.adClasses.add("ad-showing"));
    video.adClasses.clear();
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(video.seeks).toEqual([30]);
    // YouTube puts the video back at 0 with no events: the seek was lost.
    video.drift(0);
    vi.advanceTimersByTime(jumpSettings.adCheckMs * 2);
    expect(video.seeks).toEqual([30, 30]);
    video.settle();
    vi.advanceTimersByTime(jumpSettings.adCheckMs * 10);
    expect(video.seeks).toEqual([30, 30]);
  });

  it("an ad during a fade-out: the volume goes back for the ad, and the jump happens after it", () => {
    const { video } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40)]);
    video.at(99.7);
    video.adClasses.add("ad-showing");
    vi.advanceTimersByTime(fadeMs);
    expect(video.volume).toBe(0.63);
    expect(video.seeks).toEqual([70]);
    video.adClasses.clear();
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    vi.advanceTimersByTime(fadeMs);
    expect(video.seeks).toEqual([70, 10]);
  });

  it("setSegments during an ad waits for it to end", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.at(20);
    video.adClasses.add("ad-showing");
    video.drift(3);
    player.setSegments([seg("Lunge", 50, 60), seg("Squat", 10, 40)]);
    expect(player.getState().index).toBe(0);
    video.adClasses.clear();
    video.drift(20);
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(player.getState().index).toBe(1);
    expect(video.seeks).toEqual([10]);
  });
});

describe("ads: the state says so, and nothing is done to the video (issue #47)", () => {
  it("a pre-roll: ad is true from the start, false once my version has started", () => {
    const { video, player, changes } = setup([seg("Squat", 30, 60, 1.25)], {}, (v) => v.adClasses.add("ad-showing"));
    expect(player.getState()).toMatchObject({ ad: true, index: 0 });
    expect(changes[0]).toMatchObject({ ad: true });
    video.adClasses.clear();
    video.drift(0);
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(player.getState().ad).toBe(false);
    expect(changes[changes.length - 1]).toMatchObject({ ad: false, index: 0 });
  });

  it("two ads in a row are one wait: nothing starts between them", () => {
    const { video, player } = setup([seg("Squat", 30, 60)], {}, (v) => v.adClasses.add("ad-showing"));
    // The second ad starts with the class still on the player: the checks in between see an ad every time.
    video.drift(0);
    vi.advanceTimersByTime(jumpSettings.adCheckMs * 40);
    expect(video.seeks).toEqual([]);
    expect(player.getState().ad).toBe(true);
    video.adClasses.clear();
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(video.seeks).toEqual([30]);
    expect(player.getState().ad).toBe(false);
  });

  it("a mid-roll during a slowed move: no jump, no cue, commands dropped; then the same move at its speed", () => {
    const said: string[] = [];
    const { video, player, changes } = setup([seg("Squat", 10, 40, 0.75), seg("Lunge", 70, 90)], { announce: (t) => said.push(t) });
    video.at(20);
    expect(video.playbackRate).toBe(0.75);
    // The ad takes over the element: its own clock and speed.
    video.adClasses.add("ad-showing");
    video.playbackRate = 1;
    video.at(39.9);
    expect(player.getState()).toMatchObject({ ad: true, index: 0 });
    expect(changes[changes.length - 1].ad).toBe(true);
    video.at(45);
    player.next();
    player.jumpTo(1);
    expect(video.seeks).toEqual([10]);
    expect(player.getState().index).toBe(0);
    expect(said).toEqual([]);
    expect(video.playbackRate).toBe(1);
    // The ad ends: YouTube is back in the move.
    video.adClasses.clear();
    video.drift(20.5);
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(player.getState()).toMatchObject({ ad: false, index: 0, phase: "playing" });
    expect(video.playbackRate).toBe(0.75);
    expect(video.seeks).toEqual([10]);
  });

  it("an ad arriving just before a jump: the jump is made after the ad, to the right move at its speed", () => {
    const { video, player } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40, 1.25)]);
    video.at(99);
    video.adClasses.add("ad-showing");
    video.at(3);
    expect(player.getState()).toMatchObject({ ad: true, index: 0 });
    video.adClasses.clear();
    video.drift(99);
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(player.getState().ad).toBe(false);
    expect(video.seeks).toEqual([70]);
    video.at(99.8);
    vi.advanceTimersByTime(fadeMs);
    expect(video.seeks).toEqual([70, 10]);
    expect(video.playbackRate).toBe(1.25);
    expect(player.getState().index).toBe(1);
  });

  it("an edit during a pre-roll is the list that starts after the ad, with one seek", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], {}, (v) => v.adClasses.add("ad-showing"));
    player.setSegments([seg("Lunge", 50, 60), seg("Squat", 10, 40)]);
    video.adClasses.clear();
    video.drift(0);
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(video.seeks).toEqual([50]);
    expect(player.getState()).toMatchObject({ index: 0, ad: false });
  });
});

describe("switching on does not move the video (issue #47)", () => {
  it("in the middle of a kept move: no seek, that move, at its speed", () => {
    const { video, player } = setup([seg("Warm-up", 0, 40), seg("Squat", 40, 70, 0.75), seg("Lunge", 70, 90)], {}, (v) => v.drift(55));
    expect(video.seeks).toEqual([]);
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing" });
    expect(video.playbackRate).toBe(0.75);
    // It goes on from there as usual.
    video.at(70);
    expect(player.getState().index).toBe(2);
    expect(video.playbackRate).toBe(1);
  });

  it("in a removed part: on to the next kept move", () => {
    const { video, player } = setup([seg("Warm-up", 0, 40), seg("Lunge", 70, 90)], {}, (v) => v.drift(55));
    expect(video.seeks).toEqual([70]);
    expect(player.getState().index).toBe(1);
  });

  it("in the first seconds of the video: from the first move of my order, wherever that is", () => {
    const { video, player } = setup([seg("Lunge", 70, 90), seg("Warm-up", 0, 40)], {}, (v) => v.drift(4));
    expect(video.seeks).toEqual([70]);
    expect(player.getState().index).toBe(0);
  });
});

describe("switching off leaves the speed as it was (issue #47)", () => {
  it("puts back the speed from before my version", () => {
    const { video, player } = setup([seg("Squat", 10, 40, 0.75)], {}, (v) => (v.playbackRate = 1.25));
    expect(video.playbackRate).toBe(0.75);
    player.destroy();
    expect(video.playbackRate).toBe(1.25);
  });

  it("does not fight a speed the user picked in YouTube's menu meanwhile", () => {
    const { video, player } = setup([seg("Squat", 10, 40, 0.75)]);
    video.playbackRate = 1.5;
    video.dispatchEvent(new Event("ratechange"));
    player.destroy();
    expect(video.playbackRate).toBe(1.5);
  });

  it("switched off during an ad: the speed goes back when the ad is over", () => {
    const { video, player } = setup([seg("Squat", 10, 40, 0.75)]);
    video.at(20);
    video.adClasses.add("ad-showing");
    video.playbackRate = 1;
    player.destroy();
    // YouTube puts the element's speed from before the ad back.
    video.playbackRate = 0.75;
    video.adClasses.clear();
    vi.advanceTimersByTime(jumpSettings.adCheckMs);
    expect(video.playbackRate).toBe(1);
  });
});

describe("createFader when timers run late", () => {
  it("is done at the first late timer instead of counting six slow steps", () => {
    const video = { volume: 0.8 };
    const fader = createFader(() => video, 150, 6);
    // Every one of our 25 ms timers fires a second late (a throttled or very busy page).
    const realSetTimeout = globalThis.setTimeout;
    const slow = vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void) => realSetTimeout(fn, 1000)) as typeof setTimeout);
    let quiet = false;
    fader.down(() => (quiet = true));
    vi.advanceTimersByTime(1000);
    expect(quiet).toBe(true);
    expect(video.volume).toBe(0);
    fader.up();
    vi.advanceTimersByTime(1000);
    expect(video.volume).toBe(0.8);
    expect(fader.isLowered()).toBe(false);
    slow.mockRestore();
  });
});

describe("createFader", () => {
  it("ends exactly on the user's level and does nothing when nothing was lowered", () => {
    const video = { volume: 0.37 };
    const fader = createFader(() => video, 100, 4);
    fader.up();
    expect(video.volume).toBe(0.37);
    let quiet = false;
    fader.down(() => (quiet = true));
    vi.advanceTimersByTime(100);
    expect(quiet).toBe(true);
    expect(video.volume).toBe(0);
    fader.up();
    vi.advanceTimersByTime(100);
    expect(video.volume).toBe(0.37);
    expect(fader.isLowered()).toBe(false);
  });
});
