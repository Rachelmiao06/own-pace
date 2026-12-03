// "My version" playback, run against a fake <video> (tests have no browser): jumps between
// out-of-order segments, a repeated stretch, speed per segment, wait-for-me off and on, the end of
// the list, the user scrubbing, ads and a swapped element.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSegmentPlayer } from "./segment-player";
import type { SegmentPlayerOptions } from "./segment-player";
import type { PlaySegment, SegmentPlayerState } from "./segments";

class FakeVideo extends EventTarget {
  private time = 0;
  paused = false;
  playbackRate = 1;
  adClasses = new Set<string>();
  listenerCount = 0;
  /** Every time something set currentTime (a seek), in order. */
  seeks: number[] = [];
  private pendingSeek = false;

  get currentTime(): number {
    return this.time;
  }
  set currentTime(value: number) {
    this.time = value;
    this.seeks.push(value);
    this.pendingSeek = true;
  }
  addEventListener(...args: Parameters<EventTarget["addEventListener"]>): void {
    this.listenerCount++;
    super.addEventListener(...args);
  }
  removeEventListener(...args: Parameters<EventTarget["removeEventListener"]>): void {
    this.listenerCount--;
    super.removeEventListener(...args);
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
  /** The browser finishing a seek we asked for, with its event order: seeking, timeupdate, seeked. */
  settle(): void {
    if (!this.pendingSeek) return;
    this.pendingSeek = false;
    this.dispatchEvent(new Event("seeking"));
    this.dispatchEvent(new Event("timeupdate"));
    this.dispatchEvent(new Event("seeked"));
  }
  /** Playback reaching `time` (finishing any seek first). */
  at(time: number): void {
    this.settle();
    this.time = time;
    this.dispatchEvent(new Event("timeupdate"));
  }
  /** Time running on with no event. */
  drift(time: number): void {
    this.time = time;
  }
  /** The user scrubbing to `time` with YouTube's bar. */
  scrub(time: number): void {
    this.dispatchEvent(new Event("seeking"));
    this.time = time;
    this.dispatchEvent(new Event("timeupdate"));
    this.dispatchEvent(new Event("seeked"));
  }
}

const seg = (name: string, start: number, end: number, speed = 1): PlaySegment => ({ name, start, end, speed });

function setup(segments: PlaySegment[], options: SegmentPlayerOptions = {}, startTime = 0) {
  const video = new FakeVideo();
  video.currentTime = startTime;
  video.seeks = [];
  video.settle();
  const changes: SegmentPlayerState[] = [];
  const player = createSegmentPlayer(video as unknown as HTMLVideoElement, segments, (s) => changes.push(s), options);
  video.settle();
  return { video, changes, player };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createSegmentPlayer", () => {
  it("starts at the first segment in play order, even when it is later in the video", () => {
    const { video, player } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40)]);
    expect(video.seeks).toEqual([70]);
    expect(player.getState()).toEqual({ index: 0, phase: "playing", holdSeconds: 0, finished: false });
    expect(video.paused).toBe(false);
  });

  it("jumps between out-of-order segments and skips the gaps", () => {
    const { video, player, changes } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.at(99.5);
    expect(player.getState().index).toBe(0);
    video.at(100);
    expect(video.seeks).toEqual([70, 10]);
    expect(player.getState().index).toBe(1);
    expect(video.paused).toBe(false);
    video.at(40);
    expect(video.seeks).toEqual([70, 10, 50]);
    expect(player.getState().index).toBe(2);
    // Our own seeks were not taken for the user scrubbing.
    expect(changes.map((c) => c.index)).toEqual([1, 2]);
  });

  it("uses a timer near the end, so the jump does not wait for the next timeupdate", () => {
    const { video, player } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40)]);
    video.at(99.6);
    // Time runs on between timeupdates.
    video.drift(100);
    vi.advanceTimersByTime(400);
    expect(player.getState().index).toBe(1);
    expect(video.seeks).toEqual([70, 10]);
  });

  it("plays a repeated stretch twice", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.at(40);
    expect(video.seeks).toEqual([10, 10]);
    expect(player.getState().index).toBe(1);
    // A tick back at the start of the stretch belongs to the second pass, not the first.
    video.at(12);
    expect(player.getState().index).toBe(1);
    video.at(40);
    expect(player.getState().index).toBe(2);
    expect(video.seeks).toEqual([10, 10, 50]);
  });

  it("sets each segment's speed, without a seek when the next move follows on in the video", () => {
    const { video, player } = setup([seg("Warm-up", 10, 40, 0.75), seg("Squat", 40, 70, 1.25), seg("Plank", 80, 90, 1)]);
    expect(video.playbackRate).toBe(0.75);
    video.at(40);
    expect(player.getState().index).toBe(1);
    expect(video.playbackRate).toBe(1.25);
    expect(video.seeks).toEqual([10]);
    video.at(70);
    expect(video.playbackRate).toBe(1);
    expect(video.seeks).toEqual([10, 80]);
  });

  it("with wait for me off (the default) it flows straight through", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    expect(player.getWaitForMe()).toBe(false);
    video.at(39.75);
    expect(video.paused).toBe(false);
    expect(player.getState().phase).toBe("playing");
    video.at(40);
    expect(video.paused).toBe(false);
    expect(player.getState()).toEqual({ index: 1, phase: "playing", holdSeconds: 0, finished: false });
  });

  it("with wait for me on it holds at the end of each segment; Space goes on to the next", () => {
    const { video, player, changes } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60, 1.5)], { waitForMe: true });
    video.at(39.75);
    expect(video.paused).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(player.getState()).toEqual({ index: 0, phase: "holding", holdSeconds: 2, finished: false });
    player.next();
    expect(video.paused).toBe(false);
    expect(video.seeks).toEqual([10, 50]);
    expect(video.playbackRate).toBe(1.5);
    expect(player.getState()).toEqual({ index: 1, phase: "playing", holdSeconds: 0, finished: false });
    expect(changes.map((c) => `${c.index} ${c.phase} ${c.holdSeconds}`)).toEqual([
      "0 holding 0",
      "0 holding 1",
      "0 holding 2",
      "1 playing 0",
    ]);
  });

  it("again in a hold replays the segment; YouTube's play button in a hold goes on", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], { waitForMe: true });
    video.at(39.8);
    player.again();
    expect(video.seeks).toEqual([10, 10]);
    expect(player.getState()).toMatchObject({ index: 0, phase: "playing" });
    video.at(39.8);
    expect(player.getState().phase).toBe("holding");
    void video.play();
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing" });
    expect(video.seeks).toEqual([10, 10, 50]);
  });

  it("the switch can change while playing; turning it off in a hold goes on at once", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60), seg("Plank", 70, 80)]);
    player.setWaitForMe(true);
    video.at(39.8);
    expect(player.getState().phase).toBe("holding");
    player.setWaitForMe(false);
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing" });
    expect(video.paused).toBe(false);
    video.at(60);
    expect(player.getState().index).toBe(2);
  });

  it("pauses after the last segment, with or without wait for me", () => {
    for (const waitForMe of [false, true]) {
      const { video, player } = setup([seg("Plank", 70, 100), seg("Squat", 10, 40)], { waitForMe });
      video.at(100);
      if (waitForMe) player.next();
      // No hold after the last one, wait for me or not: the version is over.
      video.at(40);
      expect(video.paused).toBe(true);
      expect(player.getState()).toEqual({ index: 1, phase: "playing", holdSeconds: 0, finished: true });
      // Nothing comes after the end; "next" does not restart it, "again" replays the last one.
      player.next();
      expect(video.paused).toBe(true);
      player.again();
      expect(video.currentTime).toBe(10);
      expect(player.getState().finished).toBe(false);
    }
  });

  it("follows the user's scrub into another segment and takes its speed", () => {
    const { video, player } = setup([seg("Plank", 70, 100, 1), seg("Squat", 10, 40, 0.5), seg("Lunge", 50, 60)]);
    video.at(75);
    video.scrub(20);
    expect(player.getState().index).toBe(1);
    expect(video.playbackRate).toBe(0.5);
    // No seek back: the scrub is respected.
    expect(video.seeks).toEqual([70]);
    video.at(40);
    expect(player.getState().index).toBe(2);
  });

  it("a scrub inside the current pass of a repeated stretch keeps that pass", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Squat", 10, 40)]);
    video.at(40);
    expect(player.getState().index).toBe(1);
    video.at(15);
    video.scrub(25);
    expect(player.getState().index).toBe(1);
  });

  it("a scrub into a removed move skips ahead to the next kept one; past the last, it lets the video be", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.at(15);
    video.scrub(44);
    expect(video.currentTime).toBe(50);
    expect(player.getState().index).toBe(1);
    video.settle();
    expect(player.getState().index).toBe(1);
    video.scrub(90);
    expect(player.getState().finished).toBe(true);
    expect(video.paused).toBe(false);
    expect(video.currentTime).toBe(90);
  });

  it("a scrub during a hold ends the hold and leaves the video paused", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], { waitForMe: true });
    video.at(39.8);
    video.scrub(55);
    expect(player.getState()).toEqual({ index: 1, phase: "playing", holdSeconds: 0, finished: false });
    expect(video.paused).toBe(true);
  });

  it("jumpTo starts a segment from its start at its speed", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60, 2)]);
    video.pause();
    player.jumpTo(1);
    expect(video.currentTime).toBe(50);
    expect(video.playbackRate).toBe(2);
    expect(video.paused).toBe(false);
    player.jumpTo(5);
    expect(player.getState().index).toBe(1);
  });

  it("does nothing while an ad is showing", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)]);
    video.adClasses.add("ad-showing");
    video.at(40);
    player.next();
    expect(player.getState().index).toBe(0);
    expect(video.seeks).toEqual([10]);
  });

  it("an empty list does nothing", () => {
    const { video, player } = setup([]);
    video.at(5);
    player.next();
    expect(video.seeks).toEqual([]);
    expect(player.getState().index).toBe(-1);
  });

  it("follows a swapped <video> and keeps the segment's speed", () => {
    let notify = (): void => {};
    let current = new FakeVideo();
    const findVideo = () => current as unknown as HTMLVideoElement;
    const first = current;
    const player = createSegmentPlayer(first as unknown as HTMLVideoElement, [seg("Squat", 10, 40, 0.75), seg("Lunge", 50, 60)], () => {}, {
      findVideo,
      watch: (cb) => {
        notify = cb;
        return () => {};
      },
    });
    first.settle();
    current = new FakeVideo();
    current.currentTime = 20;
    current.settle();
    notify();
    expect(first.listenerCount).toBe(0);
    expect(current.playbackRate).toBe(0.75);
    current.at(40);
    expect(player.getState().index).toBe(1);
    player.destroy();
  });

  it("destroy removes every listener and timer", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], { waitForMe: true });
    video.at(39.8);
    player.destroy();
    expect(video.listenerCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
