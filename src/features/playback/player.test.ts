// The wiring, run against a fake <video> (tests have no browser). It checks the glue only:
// events in, pause/seek/play out, timers, and that destroy() leaves nothing behind.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Move, PlayerState } from "../../shared/types";
import { createPlayer, playerErrorShowing } from "./player";

const moves: Move[] = [
  { name: "Cat cow", start: 10, end: 40 },
  { name: "Downward dog", start: 40, end: 70 },
  { name: "Child's pose", start: 70, end: 100 },
];

class FakeVideo extends EventTarget {
  currentTime = 0;
  paused = false;
  playbackRate = 1;
  adClasses = new Set<string>();
  listenerCount = 0;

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
  /** Stands in for YouTube's #movie_player element. */
  closest(): { classList: { contains: (name: string) => boolean } } {
    return { classList: { contains: (name) => this.adClasses.has(name) } };
  }
  /** Playback reaching `time`. */
  at(time: number): void {
    this.currentTime = time;
    this.dispatchEvent(new Event("timeupdate"));
  }
  /** A real seek, with the browser's event order: seeking, timeupdate (new time), seeked. */
  seek(time: number): void {
    this.dispatchEvent(new Event("seeking"));
    this.currentTime = time;
    this.dispatchEvent(new Event("timeupdate"));
    this.dispatchEvent(new Event("seeked"));
  }
  /** The user scrubbing to `time`. */
  scrub(time: number): void {
    this.currentTime = time;
    this.dispatchEvent(new Event("seeked"));
  }
}

function setup(startTime = 0) {
  const video = new FakeVideo();
  video.currentTime = startTime;
  const changes: PlayerState[] = [];
  const player = createPlayer(video as unknown as HTMLVideoElement, moves, (s) => changes.push(s));
  return { video, changes, player };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createPlayer", () => {
  it("pauses at the end of a move and counts the hold once per second", () => {
    const { video, changes, player } = setup();
    video.at(10.2);
    video.at(39.75);
    expect(video.paused).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(player.getState()).toEqual({ index: 0, phase: "holding", holdSeconds: 3 });
    expect(changes.map((c) => `${c.index} ${c.phase} ${c.holdSeconds}`)).toEqual([
      "0 playing 0",
      "0 holding 0",
      "0 holding 1",
      "0 holding 2",
      "0 holding 3",
    ]);
    player.destroy();
  });

  it("uses a timer near the boundary, so the pause does not wait for the next timeupdate", () => {
    const { video, player } = setup();
    video.at(39.5); // 200 ms before the pause point
    expect(video.paused).toBe(false);
    video.currentTime = 39.7; // the video kept playing, but no timeupdate has fired yet
    vi.advanceTimersByTime(200);
    expect(video.paused).toBe(true);
    expect(player.getState().phase).toBe("holding");
    player.destroy();
  });

  it("next from a hold plays on into the next move without pausing again", () => {
    const { video, player } = setup(20);
    video.at(39.7);
    player.next();
    expect(video.paused).toBe(false);
    video.at(39.9);
    video.at(40.1);
    expect(video.paused).toBe(false);
    expect(player.getState()).toEqual({ index: 1, phase: "playing", holdSeconds: 0 });
    player.destroy();
  });

  it("YouTube's own play button during a hold is followed, not fought", () => {
    const { video, player } = setup(20);
    video.at(39.7);
    void video.play(); // the user, not us
    video.at(39.8);
    vi.advanceTimersByTime(1000);
    expect(video.paused).toBe(false);
    expect(player.getState().phase).toBe("playing");
    player.destroy();
  });

  it("a manual pause in the middle of a move is not a hold", () => {
    const { video, player } = setup();
    video.at(20);
    video.pause();
    vi.advanceTimersByTime(5000);
    expect(player.getState()).toEqual({ index: 0, phase: "playing", holdSeconds: 0 });
    player.destroy();
  });

  it("again and jumpTo seek and play; a scrub re-computes the move", () => {
    const { video, player } = setup(20);
    video.at(39.7);
    player.again();
    expect(video.currentTime).toBe(10);
    expect(video.paused).toBe(false);
    player.jumpTo(2);
    expect(video.currentTime).toBe(70);
    video.scrub(45);
    expect(player.getState().index).toBe(1);
    player.destroy();
  });

  it("does nothing while an ad is showing", () => {
    const { video, changes, player } = setup();
    video.adClasses.add("ad-showing");
    video.at(39.8);
    player.next();
    expect(video.paused).toBe(false);
    expect(video.currentTime).toBe(39.8);
    expect(changes).toEqual([]);
    video.adClasses.clear();
    video.at(12);
    expect(player.getState().index).toBe(0);
    player.destroy();
  });

  it("destroy removes every listener and timer", () => {
    const { video, changes, player } = setup(20);
    video.at(39.7);
    expect(player.getState().phase).toBe("holding");
    player.destroy();
    expect(video.listenerCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    const seen = changes.length;
    vi.advanceTimersByTime(5000);
    player.next();
    expect(changes.length).toBe(seen);
  });

  it("does not pause when the user skips to just past a boundary", () => {
    const { video, player } = setup(20);
    video.at(36);
    video.seek(40.5);
    expect(video.paused).toBe(false);
    expect(player.getState()).toEqual({ index: 1, phase: "playing", holdSeconds: 0 });
  });
});

describe("createPlayer when YouTube swaps the <video> element", () => {
  function setupSwap(startTime = 0) {
    const first = new FakeVideo();
    first.currentTime = startTime;
    let onPage: FakeVideo | null = first;
    let check: () => void = () => {};
    let watching = false;
    const player = createPlayer(first as unknown as HTMLVideoElement, moves, () => {}, {
      findVideo: () => onPage as unknown as HTMLVideoElement | null,
      watch: (onChange) => {
        check = onChange;
        watching = true;
        return () => {
          watching = false;
        };
      },
    });
    const swapTo = (next: FakeVideo | null): void => {
      onPage = next;
      check();
    };
    return { first, player, swapTo, isWatching: () => watching };
  }

  it("moves the listeners to the new element and keeps the move", () => {
    const { first, player, swapTo } = setupSwap();
    first.at(45);
    expect(player.getState().index).toBe(1);
    const second = new FakeVideo();
    second.currentTime = 45;
    swapTo(second);
    expect(first.listenerCount).toBe(0);
    expect(second.listenerCount).toBeGreaterThan(0);
    expect(player.getState().index).toBe(1);
    second.at(69.75);
    expect(second.paused).toBe(true);
    expect(player.getState().phase).toBe("holding");
    player.destroy();
  });

  it("keeps a hold: the new element is paused and next acts on it", () => {
    const { first, player, swapTo } = setupSwap(20);
    first.at(39.7);
    vi.advanceTimersByTime(2000);
    expect(player.getState()).toEqual({ index: 0, phase: "holding", holdSeconds: 2 });
    const second = new FakeVideo();
    second.currentTime = 39.7;
    swapTo(second);
    expect(second.paused).toBe(true);
    expect(player.getState()).toEqual({ index: 0, phase: "holding", holdSeconds: 2 });
    player.next();
    expect(second.paused).toBe(false);
    expect(first.paused).toBe(true);
    player.destroy();
  });

  it("ignores a moment with no video, and the same element found again", () => {
    const { first, player, swapTo } = setupSwap();
    const count = first.listenerCount;
    swapTo(null);
    swapTo(first);
    expect(first.listenerCount).toBe(count);
    player.destroy();
  });

  it("destroy stops watching and leaves no listener on the new element", () => {
    const { player, swapTo, isWatching } = setupSwap();
    const second = new FakeVideo();
    swapTo(second);
    expect(isWatching()).toBe(true);
    player.destroy();
    expect(isWatching()).toBe(false);
    expect(second.listenerCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps a hold when the new element starts playing on its own right after the swap", () => {
    const { first, player, swapTo } = setupSwap(20);
    first.at(39.7);
    const second = new FakeVideo();
    second.currentTime = 39.7;
    swapTo(second);
    vi.advanceTimersByTime(300);
    void second.play(); // autoplay, not the user
    expect(second.paused).toBe(true);
    expect(player.getState().phase).toBe("holding");
    // Later, a play is the user again and is followed.
    vi.advanceTimersByTime(1000);
    void second.play();
    expect(second.paused).toBe(false);
    expect(player.getState().phase).toBe("playing");
    player.destroy();
  });

  it("still pauses after a swap that happened between seeking and seeked", () => {
    const { first, player, swapTo } = setupSwap(20);
    first.dispatchEvent(new Event("seeking")); // the old element never sends its seeked
    const second = new FakeVideo();
    second.currentTime = 30;
    swapTo(second);
    second.at(39.75);
    expect(second.paused).toBe(true);
    expect(player.getState().phase).toBe("holding");
    player.destroy();
  });
});

describe("playerErrorShowing", () => {
  const page = (rects: number | null) => ({
    querySelector: (selector: string) => (selector === "#movie_player .ytp-error" && rects !== null ? { getClientRects: () => ({ length: rects }) } : null),
  });
  const asPage = (rects: number | null) => page(rects) as unknown as Pick<Document, "querySelector">;

  it("is true only while YouTube's error screen is drawn in the player", () => {
    expect(playerErrorShowing(asPage(1))).toBe(true);
    // Left in the page but not drawn, or not there at all.
    expect(playerErrorShowing(asPage(0))).toBe(false);
    expect(playerErrorShowing(asPage(null))).toBe(false);
    expect(playerErrorShowing(undefined)).toBe(false);
  });

  it("is true on a watch page YouTube marks as having no player (a removed video)", () => {
    const removed = {
      querySelector: (selector: string) => (selector === "ytd-watch-flexy[player-unavailable]" ? { getClientRects: () => ({ length: 1 }) } : null),
    } as unknown as Pick<Document, "querySelector">;
    expect(playerErrorShowing(removed)).toBe(true);
  });
});
