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
    expect(player.getState()).toMatchObject({ index: 0, phase: "playing", holdSeconds: 0, finished: false, extraSeconds: 0 });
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
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing", holdSeconds: 0, finished: false, extraSeconds: 0 });
  });

  it("with wait for me on it holds at the end of each segment; Space goes on to the next", () => {
    const { video, player, changes } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60, 1.5)], { waitForMe: true });
    video.at(39.75);
    expect(video.paused).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(player.getState()).toMatchObject({ index: 0, phase: "holding", holdSeconds: 2, finished: false, extraSeconds: 0 });
    player.next();
    expect(video.paused).toBe(false);
    expect(video.seeks).toEqual([10, 50]);
    expect(video.playbackRate).toBe(1.5);
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing", holdSeconds: 0, finished: false, extraSeconds: 0 });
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
      expect(player.getState()).toMatchObject({ index: 1, phase: "playing", holdSeconds: 0, finished: true, extraSeconds: 0 });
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

  it("with a copy earlier in my order, a scrub back into a removed move lands on the step next to where I was", () => {
    // Squat, a copy of Plank, Lunge, (Bridge 70-100 removed), Plank, Rest. QA E24: it landed on the copy and
    // Lunge and Plank played twice.
    const order = [seg("Squat", 10, 40), seg("Plank", 100, 130), seg("Lunge", 40, 70), seg("Plank", 100, 130), seg("Rest", 130, 160)];
    const { video, player } = setup(order);
    player.jumpTo(4);
    video.at(135);
    expect(player.getState().index).toBe(4);
    video.scrub(80);
    expect(video.currentTime).toBe(100);
    expect(player.getState().index).toBe(3);
    // Into the copied move itself: the same step, not the copy at the front.
    video.settle();
    player.jumpTo(4);
    video.at(135);
    video.scrub(110);
    expect(player.getState().index).toBe(3);
  });

  it("from the first move, the same scrub takes the copy that comes next in my order, so nothing is left out", () => {
    const order = [seg("Squat", 10, 40), seg("Plank", 100, 130), seg("Lunge", 40, 70), seg("Plank", 100, 130), seg("Rest", 130, 160)];
    const { video, player } = setup(order);
    video.at(15);
    video.scrub(80);
    expect(player.getState().index).toBe(1);
  });

  it("a scrub during a hold ends the hold and leaves the video paused", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Lunge", 50, 60)], { waitForMe: true });
    video.at(39.8);
    video.scrub(55);
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing", holdSeconds: 0, finished: false, extraSeconds: 0 });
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

describe("longer (+15 s)", () => {
  const two = () => [seg("Squat", 10, 40), seg("Plank", 50, 60)];

  it("adds a hold at the end of the segment that counts down, then goes on by itself", () => {
    const { video, player, changes } = setup(two(), { cueMuted: true });
    video.at(20);
    player.longer();
    expect(player.getState()).toMatchObject({ index: 0, phase: "playing", holdSeconds: 0, finished: false, extraSeconds: 15 });
    expect(changes.at(-1)?.extraSeconds).toBe(15);
    video.at(40);
    expect(video.paused).toBe(true);
    expect(video.seeks).toEqual([10]);
    expect(player.getState()).toMatchObject({ index: 0, phase: "holding", extraSeconds: 15 });
    vi.advanceTimersByTime(3000);
    expect(player.getState()).toMatchObject({ index: 0, phase: "holding", holdSeconds: 3, extraSeconds: 12 });
    vi.advanceTimersByTime(12000);
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing", holdSeconds: 0, finished: false, extraSeconds: 0 });
    expect(video.seeks).toEqual([10, 50]);
    expect(video.paused).toBe(false);
  });

  it("each press adds another 15 s, during the countdown too, up to the cap", () => {
    const { video, player } = setup(two(), { cueMuted: true });
    player.longer();
    player.longer();
    expect(player.getState().extraSeconds).toBe(30);
    video.at(40);
    vi.advanceTimersByTime(25000);
    expect(player.getState()).toMatchObject({ phase: "holding", extraSeconds: 5 });
    player.longer();
    expect(player.getState().extraSeconds).toBe(20);
    for (let i = 0; i < 6; i++) player.longer();
    expect(player.getState().extraSeconds).toBe(60);
  });

  it("Space in the countdown goes on at once; again replays the segment and drops the extra", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Plank", 50, 60), seg("Lunge", 70, 80)], { cueMuted: true });
    player.longer();
    video.at(40);
    player.next();
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing", extraSeconds: 0 });
    player.longer();
    player.again();
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing", extraSeconds: 0 });
  });

  it("does nothing with wait for me on, or on the last segment", () => {
    const { video, player } = setup(two(), { waitForMe: true, cueMuted: true });
    player.longer();
    expect(player.getState().extraSeconds).toBe(0);
    video.at(39.8);
    player.longer();
    expect(player.getState()).toMatchObject({ phase: "holding", extraSeconds: 0 });
    player.next();
    expect(player.getState().index).toBe(1);
    player.setWaitForMe(false);
    player.longer();
    expect(player.getState().extraSeconds).toBe(0);
  });

  it("switching wait for me on drops banked extra, and turns a countdown into a hold that waits", () => {
    const { video, player } = setup([seg("Squat", 10, 40), seg("Plank", 50, 60), seg("Lunge", 70, 80)], { cueMuted: true });
    player.longer();
    player.setWaitForMe(true);
    expect(player.getState().extraSeconds).toBe(0);
    player.setWaitForMe(false);
    player.longer();
    video.at(40);
    player.setWaitForMe(true);
    vi.advanceTimersByTime(30000);
    expect(player.getState()).toMatchObject({ index: 0, phase: "holding", extraSeconds: 0 });
    // Switching it off again in that hold goes on at once, as before.
    player.setWaitForMe(false);
    expect(player.getState()).toMatchObject({ index: 1, phase: "playing" });
  });

  it("a scrub inside the same segment keeps the extra; one to another segment drops it", () => {
    const { video, player } = setup(two(), { cueMuted: true });
    player.longer();
    video.scrub(25);
    expect(player.getState()).toMatchObject({ index: 0, extraSeconds: 15 });
    video.scrub(55);
    expect(player.getState()).toMatchObject({ index: 1, extraSeconds: 0 });
  });
});

describe("next-move cue", () => {
  function withCue(segments: PlaySegment[], options: SegmentPlayerOptions = {}) {
    const said: string[] = [];
    const result = setup(segments, { cue: (text) => said.push(text), ...options });
    return { ...result, said };
  }

  it("says the next move once, 3 s before the segment ends", () => {
    const { video, said } = withCue([seg("Squat", 10, 40), seg("Plank", 50, 60)]);
    video.at(36.5);
    expect(said).toEqual([]);
    video.at(37.25);
    expect(said).toEqual(["Next: Plank"]);
    video.at(38);
    video.at(39.5);
    expect(said).toEqual(["Next: Plank"]);
  });

  it("playing straight on into the next part: a cue only after a quiet minute (issue #54)", () => {
    // Six parts of 30 s that follow each other in the video: no jump anywhere.
    const names = ["Squat", "Lunge", "Plank", "Bridge", "Twist", "Rest"];
    const { video, said } = withCue(names.map((name, i) => seg(name, i * 30, i * 30 + 30)));
    for (let t = 0; t <= 175; t += 0.5) {
      video.at(t);
      vi.advanceTimersByTime(500);
    }
    // The first change is announced, then nothing for a minute: 27 s, 87 s, 147 s.
    expect(said).toEqual(["Next: Lunge", "Next: Bridge", "Next: Rest"]);
  });

  it("a real jump is always announced, however recent the last cue", () => {
    const { video, said } = withCue([seg("Squat", 0, 30), seg("Lunge", 30, 60), seg("Plank", 200, 230)]);
    video.at(27.5);
    vi.advanceTimersByTime(5000);
    video.at(31);
    video.at(57.5);
    // Half a minute after the last cue, well inside the quiet minute, but the video is about to jump.
    expect(said).toEqual(["Next: Lunge", "Next: Plank"]);
  });

  it("says nothing between two parts with the same name that follow each other", () => {
    const { video, said } = withCue([seg("Lower body workout", 0, 30), seg("Lower body workout", 30, 60), seg("Squats", 60, 90)]);
    video.at(28);
    expect(said).toEqual([]);
    video.at(31);
    video.at(58);
    expect(said).toEqual(["Next: Squats"]);
  });

  it("counts real time, so it comes earlier in the video at a higher speed", () => {
    const { video, said } = withCue([seg("Squat", 10, 40, 2), seg("Plank", 50, 60)]);
    video.at(33.5);
    expect(said).toEqual([]);
    video.at(34.25);
    expect(said).toEqual(["Next: Plank"]);
  });

  it("says Again between two copies of the same move", () => {
    const { video, said } = withCue([seg("Squat", 10, 40), seg("Squat", 10, 40), seg("Plank", 50, 60)]);
    video.at(38);
    expect(said).toEqual(["Again: Squat"]);
  });

  it("says nothing before the last segment ends, or with wait for me on", () => {
    const last = withCue([seg("Squat", 10, 40)]);
    last.video.at(38);
    expect(last.said).toEqual([]);
    const waiting = withCue([seg("Squat", 10, 40), seg("Plank", 50, 60)], { waitForMe: true });
    waiting.video.at(38);
    expect(waiting.said).toEqual([]);
  });

  it("with extra time, it waits and comes 3 s before the countdown ends instead", () => {
    const { video, player, said } = withCue([seg("Squat", 10, 40), seg("Plank", 50, 60)]);
    player.longer();
    video.at(38);
    expect(said).toEqual([]);
    video.at(40);
    vi.advanceTimersByTime(11000);
    expect(said).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(player.getState().extraSeconds).toBe(3);
    expect(said).toEqual(["Next: Plank"]);
  });

  it("muted says nothing; unmuted it speaks again", () => {
    const { video, player, said } = withCue([seg("Squat", 10, 40), seg("Plank", 50, 60), seg("Lunge", 70, 80)], {
      cueMuted: true,
    });
    expect(player.getCueMuted()).toBe(true);
    video.at(38);
    expect(said).toEqual([]);
    video.at(40);
    player.setCueMuted(false);
    video.at(58);
    expect(said).toEqual(["Next: Lunge"]);
  });

  it("speaks by default (not muted)", () => {
    const { player } = withCue([seg("Squat", 10, 40)]);
    expect(player.getCueMuted()).toBe(false);
  });

  it("never cuts itself off: a cue within 4 s of the last one is skipped", () => {
    const { video, said } = withCue([seg("Squat", 10, 12), seg("Plank", 12, 14), seg("Lunge", 20, 30)]);
    video.at(10.5);
    expect(said).toEqual(["Next: Plank"]);
    video.at(12);
    vi.advanceTimersByTime(500);
    video.at(12.5);
    expect(said).toEqual(["Next: Plank"]);
  });

  it("is silent during an ad", () => {
    const { video, said } = withCue([seg("Squat", 10, 40), seg("Plank", 50, 60)]);
    video.adClasses.add("ad-showing");
    video.at(38);
    expect(said).toEqual([]);
  });
});

describe("Ready (made with ready: true)", () => {
  // A → B → C reordered to B → A → C.
  const A = seg("A", 10, 40);
  const B = seg("B", 40, 70, 0.85);
  const C = seg("C", 70, 100);

  it("touches nothing until begin(), then starts at the first move of the order and plays", () => {
    const { video, player } = setup([B, A, C], { ready: true }, 5);
    video.paused = true;
    video.at(6);
    expect(video.seeks).toEqual([]);
    expect(video.playbackRate).toBe(1);
    expect(player.isReady()).toBe(true);
    player.begin();
    video.settle();
    expect(video.seeks).toEqual([40]);
    expect(video.playbackRate).toBe(0.85);
    expect(video.paused).toBe(false);
    expect(player.isReady()).toBe(false);
    expect(player.getState()).toMatchObject({ index: 0, phase: "playing" });
  });

  it("an edit while Ready changes the order Start begins with", () => {
    const { video, player } = setup([A, B, C], { ready: true });
    player.setSegments([B, A, C]);
    expect(video.seeks).toEqual([]);
    player.begin();
    expect(video.seeks).toEqual([40]);
  });

  it("a click on a move starts that move at once", () => {
    const { video, player } = setup([A, B, C], { ready: true });
    video.paused = true;
    player.jumpTo(2);
    expect(video.seeks).toEqual([70]);
    expect(video.paused).toBe(false);
    expect(player.getState().index).toBe(2);
  });

  it("YouTube's autoplay right after it was made is paused again; a later play begins where the video is", () => {
    const { video, player } = setup([A, B, C], { ready: true }, 50);
    void video.play();
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
    vi.advanceTimersByTime(2500);
    void video.play();
    expect(player.isReady()).toBe(false);
    expect(video.paused).toBe(false);
    // 50 s is inside B: it carries on there, no seek.
    expect(video.seeks).toEqual([]);
    expect(player.getState().index).toBe(1);
  });

  it("while A plays, reordering to B → A → C keeps A and its place", () => {
    const { video, player } = setup([A, B, C]);
    video.at(25);
    player.setSegments([B, A, C]);
    expect(player.getState().index).toBe(1);
    expect(video.seeks).toEqual([10]);
    // Restart from first move: jump to the first of the new order.
    player.jumpTo(0);
    video.settle();
    expect(video.seeks.at(-1)).toBe(40);
  });
});

describe("Ready and ads", () => {
  it("pauses the video at once, but never an ad: then only once the ad is over", () => {
    const plain = setup([seg("A", 10, 40)], { ready: true }, 5);
    expect(plain.video.paused).toBe(true);
    const video = new FakeVideo();
    video.adClasses.add("ad-showing");
    const player = createSegmentPlayer(video as unknown as HTMLVideoElement, [seg("A", 10, 40)], () => {}, { ready: true });
    expect(video.paused).toBe(false);
    video.adClasses.delete("ad-showing");
    vi.advanceTimersByTime(1000);
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
    expect(video.seeks).toEqual([]);
  });
  // Fake ad sequences (issue 114). An ad: the player gets "ad-showing" and YouTube plays it; when it ends YouTube drops the
  // class and plays the video by itself (its autoplay) a moment later.
  function readyWithAds(pre: number) {
    const video = new FakeVideo();
    video.currentTime = 0;
    video.seeks = [];
    const player = createSegmentPlayer(video as unknown as HTMLVideoElement, [seg("A", 10, 40), seg("B", 40, 70)], () => {}, {
      ready: true,
    });
    for (let i = 0; i < pre; i++) playAd(video, 15_000);
    return { video, player };
  }
  function playAd(video: FakeVideo, ms: number): void {
    video.adClasses.add("ad-showing");
    void video.play();
    vi.advanceTimersByTime(ms);
    video.adClasses.delete("ad-showing");
    // The short gap before YouTube plays what comes next (another ad or the video).
    vi.advanceTimersByTime(300);
  }
  /** YouTube playing the video by itself after the ads, `ms` after the last one ended. */
  function autoplay(video: FakeVideo, ms = 0): void {
    vi.advanceTimersByTime(ms);
    void video.play();
  }

  it.each([0, 1, 2, 3])("with %i pre-roll ad(s), YouTube's autoplay after them is paused back at Ready", (pre) => {
    const { video, player } = readyWithAds(pre);
    autoplay(video, 500);
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
    expect(video.seeks).toEqual([]);
    // Nothing more happens by itself.
    vi.advanceTimersByTime(10_000);
    expect(player.isReady()).toBe(true);
    expect(video.paused).toBe(true);
  });

  it("a play during the second ad is the ad's, not the user's: Ready holds and the ad is never paused", () => {
    const { video, player } = readyWithAds(1);
    // Ad two starts well after readyHoldMs: before the fix this began the version mid-ad.
    video.adClasses.add("ad-showing");
    void video.play();
    expect(player.isReady()).toBe(true);
    expect(video.paused).toBe(false);
    vi.advanceTimersByTime(15_000);
    expect(video.paused).toBe(false);
    video.adClasses.delete("ad-showing");
    autoplay(video, 100);
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
  });

  it("YouTube's play right as the ad ends, before the ad check has noticed, is paused too", () => {
    const { video, player } = readyWithAds(0);
    vi.advanceTimersByTime(5000);
    video.adClasses.add("ad-showing");
    void video.play();
    vi.advanceTimersByTime(15_000);
    video.adClasses.delete("ad-showing");
    void video.play();
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
  });

  it("the video set going after the ads with no play event seen is paused on the second look", () => {
    const { video, player } = readyWithAds(2);
    expect(video.paused).toBe(true);
    video.paused = false; // YouTube resumed it quietly
    vi.advanceTimersByTime(2500);
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
  });

  it("a mid-roll while Ready (after the user scrubbed) is left alone, then the video waits at Ready again", () => {
    const { video, player } = readyWithAds(0);
    vi.advanceTimersByTime(30_000);
    video.scrub(300);
    playAd(video, 20_000);
    autoplay(video, 200);
    expect(video.paused).toBe(true);
    expect(player.isReady()).toBe(true);
    expect(video.seeks).toEqual([]);
  });

  it("the user's own play after the ads are over begins the version where the video is", () => {
    const { video, player } = readyWithAds(2);
    autoplay(video, 300);
    expect(player.isReady()).toBe(true);
    vi.advanceTimersByTime(4000);
    video.drift(45);
    void video.play();
    expect(player.isReady()).toBe(false);
    expect(video.paused).toBe(false);
    expect(player.getState().index).toBe(1);
  });

  it("Start during an ad waits for it, then starts at the first move", () => {
    const { video, player } = readyWithAds(1);
    video.adClasses.add("ad-showing");
    void video.play();
    player.begin();
    expect(video.seeks).toEqual([]);
    video.adClasses.delete("ad-showing");
    vi.advanceTimersByTime(300);
    expect(player.isReady()).toBe(false);
    expect(video.seeks[0]).toBe(10);
    expect(video.paused).toBe(false);
  });

  it("a My Week start (not Ready) still plays straight on after two pre-rolls", () => {
    const video = new FakeVideo();
    video.adClasses.add("ad-showing");
    const player = createSegmentPlayer(video as unknown as HTMLVideoElement, [seg("A", 10, 40)], () => {}, { startIndex: 0 });
    void video.play();
    vi.advanceTimersByTime(15_000);
    video.adClasses.delete("ad-showing");
    vi.advanceTimersByTime(300);
    video.adClasses.add("ad-showing");
    void video.play();
    vi.advanceTimersByTime(15_000);
    video.adClasses.delete("ad-showing");
    vi.advanceTimersByTime(300);
    void video.play();
    expect(player.isReady()).toBe(false);
    expect(video.paused).toBe(false);
    expect(video.seeks[0]).toBe(10);
  });
});
