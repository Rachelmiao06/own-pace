import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { indexAt, initialState, msUntilPause, pauseTimeOf, publicState, step } from "./tracker";
import type { TrackerEvent, TrackerState, VideoAction } from "./tracker";

// Three moves back to back: 10-40, 40-70, 70-100. Pause points are 39.7 and 69.7; the last has none.
const moves: Move[] = [
  { name: "Cat cow", start: 10, end: 40 },
  { name: "Downward dog", start: 40, end: 70 },
  { name: "Child's pose", start: 70, end: 100 },
];

const playingAt = (index: number, skipPauseFor = -1): TrackerState => ({
  index,
  phase: "playing",
  holdSeconds: 0,
  skipPauseFor,
});
const holdingAt = (index: number, holdSeconds = 0): TrackerState => ({
  index,
  phase: "holding",
  holdSeconds,
  skipPauseFor: -1,
});

/** Feeds events one after another and collects everything the video was told to do. */
function run(start: TrackerState, events: TrackerEvent[], list: Move[] = moves) {
  let state = start;
  const actions: VideoAction[] = [];
  for (const event of events) {
    const result = step(state, list, event);
    state = result.state;
    actions.push(...result.actions);
  }
  return { state, actions };
}

describe("indexAt", () => {
  it("is -1 before the first move and the last started move after that", () => {
    expect(indexAt(moves, 0)).toBe(-1);
    expect(indexAt(moves, 10)).toBe(0);
    expect(indexAt(moves, 39.9)).toBe(0);
    expect(indexAt(moves, 40)).toBe(1);
    expect(indexAt(moves, 500)).toBe(2);
  });

  it("counts a move as started when a seek lands a hair before it", () => {
    expect(indexAt(moves, 39.97)).toBe(1);
  });

  it("is -1 for an empty list", () => {
    expect(indexAt([], 50)).toBe(-1);
  });
});

describe("pauseTimeOf", () => {
  it("is 0.3 s before the next move starts", () => {
    expect(pauseTimeOf(moves, 0)).toBeCloseTo(39.7);
    expect(pauseTimeOf(moves, 1)).toBeCloseTo(69.7);
  });

  it("is null for the last move, before the first move and for an empty list", () => {
    expect(pauseTimeOf(moves, 2)).toBeNull();
    expect(pauseTimeOf(moves, -1)).toBeNull();
    expect(pauseTimeOf([], 0)).toBeNull();
  });

  it("uses the earlier of this move's end and the next move's start", () => {
    const gap: Move[] = [
      { name: "A", start: 0, end: 20 },
      { name: "B", start: 30, end: 60 },
    ];
    expect(pauseTimeOf(gap, 0)).toBeCloseTo(19.7);
    const overlap: Move[] = [
      { name: "A", start: 0, end: 35 },
      { name: "B", start: 30, end: 60 },
    ];
    expect(pauseTimeOf(overlap, 0)).toBeCloseTo(29.7);
  });

  it("never pauses a very short move the instant it starts", () => {
    const short: Move[] = [
      { name: "A", start: 10, end: 10.2 },
      { name: "B", start: 10.2, end: 30 },
    ];
    expect(pauseTimeOf(short, 0)).toBeCloseTo(10.1);
  });
});

describe("playing through a move", () => {
  it("starts from where the video already is", () => {
    expect(initialState(moves, 0)).toEqual(playingAt(-1));
    expect(initialState(moves, 45)).toEqual(playingAt(1));
  });

  it("enters the first move when its start is reached", () => {
    const { state, actions } = run(playingAt(-1), [{ type: "tick", time: 5 }, { type: "tick", time: 10.1 }]);
    expect(state).toEqual(playingAt(0));
    expect(actions).toEqual([]);
  });

  it("does nothing in the middle of a move", () => {
    const before = playingAt(0);
    const result = step(before, moves, { type: "tick", time: 25 });
    expect(result.state).toBe(before);
    expect(result.actions).toEqual([]);
  });

  it("pauses and holds at the pause point, still on the same move", () => {
    const result = step(playingAt(0), moves, { type: "tick", time: 39.7 });
    expect(result.state).toEqual(holdingAt(0));
    expect(result.actions).toEqual([{ type: "pause" }]);
  });

  it("does not pause just before the pause point", () => {
    expect(step(playingAt(0), moves, { type: "tick", time: 39.6 }).actions).toEqual([]);
  });

  it("still pauses when the tick comes a little late, after the next move has started", () => {
    const result = step(playingAt(0), moves, { type: "tick", time: 40.4 });
    expect(result.state).toEqual(holdingAt(0));
    expect(result.actions).toEqual([{ type: "pause" }]);
  });

  it("does not pause when the time is far past the boundary (a seek we were not told about)", () => {
    const result = step(playingAt(0), moves, { type: "tick", time: 55 });
    expect(result.state).toEqual(playingAt(1));
    expect(result.actions).toEqual([]);
  });

  it("follows the time backwards even without a seek event", () => {
    expect(step(playingAt(2), moves, { type: "tick", time: 15 }).state).toEqual(playingAt(0));
  });
});

describe("holding", () => {
  it("counts whole seconds", () => {
    const { state } = run(holdingAt(0), [{ type: "second" }, { type: "second" }, { type: "second" }]);
    expect(state).toEqual(holdingAt(0, 3));
  });

  it("does not count while playing", () => {
    expect(step(playingAt(0), moves, { type: "second" }).state).toEqual(playingAt(0));
  });

  it("ignores ticks, so a stray timeupdate cannot end the hold or pause twice", () => {
    const before = holdingAt(0, 4);
    const result = step(before, moves, { type: "tick", time: 39.7 });
    expect(result.state).toBe(before);
    expect(result.actions).toEqual([]);
  });
});

describe("next", () => {
  it("from a hold plays on without seeking, and the next move starts when its time comes", () => {
    const left = step(holdingAt(0, 12), moves, { type: "next", paused: true });
    expect(left.actions).toEqual([{ type: "play" }]);
    expect(publicState(left.state)).toEqual({ index: 0, phase: "playing", holdSeconds: 0 });

    const { state, actions } = run(left.state, [
      { type: "play" }, // the video reporting our own play
      { type: "tick", time: 39.75 },
      { type: "tick", time: 39.95 },
      { type: "tick", time: 40.2 },
    ]);
    expect(actions).toEqual([]);
    expect(state).toEqual(playingAt(1));
  });

  it("while playing jumps to the start of the next move", () => {
    const result = step(playingAt(0), moves, { type: "next", paused: false });
    expect(result.state).toEqual(playingAt(1));
    expect(result.actions).toEqual([{ type: "seek", time: 40 }, { type: "play" }]);
  });

  it("before the first move jumps to the first move", () => {
    const result = step(playingAt(-1), moves, { type: "next", paused: false });
    expect(result.state).toEqual(playingAt(0));
    expect(result.actions).toEqual([{ type: "seek", time: 10 }, { type: "play" }]);
  });

  it("after a manual pause in the middle of a move only resumes", () => {
    const before = playingAt(1);
    const result = step(before, moves, { type: "next", paused: true });
    expect(result.state).toBe(before);
    expect(result.actions).toEqual([{ type: "play" }]);
  });

  it("on the last move lets the video play out", () => {
    const before = playingAt(2);
    const result = step(before, moves, { type: "next", paused: false });
    expect(result.state).toBe(before);
    expect(result.actions).toEqual([]);
  });
});

describe("the last move", () => {
  it("never pauses, at its end or after it", () => {
    const { state, actions } = run(playingAt(2), [
      { type: "tick", time: 99.7 },
      { type: "tick", time: 100 },
      { type: "tick", time: 130 },
    ]);
    expect(state).toEqual(playingAt(2));
    expect(actions).toEqual([]);
  });

  it("is reached normally after the hold before it", () => {
    const { state, actions } = run(playingAt(1), [
      { type: "tick", time: 69.7 },
      { type: "next", paused: true },
      { type: "tick", time: 70.1 },
      { type: "tick", time: 99.9 },
    ]);
    expect(state).toEqual(playingAt(2));
    expect(actions).toEqual([{ type: "pause" }, { type: "play" }]);
  });
});

describe("again and jumpTo", () => {
  it("again replays the current move from a hold", () => {
    const result = step(holdingAt(1, 7), moves, { type: "again", paused: true });
    expect(result.state).toEqual(playingAt(1));
    expect(result.actions).toEqual([{ type: "seek", time: 40 }, { type: "play" }]);
  });

  it("again replays the current move while playing", () => {
    const result = step(playingAt(1), moves, { type: "again", paused: false });
    expect(result.actions).toEqual([{ type: "seek", time: 40 }, { type: "play" }]);
  });

  it("after again, the same move pauses at its end again", () => {
    const { state, actions } = run(holdingAt(0, 3), [
      { type: "again", paused: true },
      { type: "seeked", time: 10 },
      { type: "play" },
      { type: "tick", time: 20 },
      { type: "tick", time: 39.7 },
    ]);
    expect(state).toEqual(holdingAt(0));
    expect(actions).toEqual([{ type: "seek", time: 10 }, { type: "play" }, { type: "pause" }]);
  });

  it("our own seek landing a hair early does not count as the move before and pause at once", () => {
    const { state, actions } = run(playingAt(0), [
      { type: "jumpTo", index: 1 },
      { type: "seeked", time: 39.98 },
      { type: "tick", time: 39.99 },
      { type: "tick", time: 40.2 },
    ]);
    expect(state).toEqual(playingAt(1));
    expect(actions).toEqual([{ type: "seek", time: 40 }, { type: "play" }]);
  });

  it("again before the first move only makes sure the video is running", () => {
    expect(step(playingAt(-1), moves, { type: "again", paused: true }).actions).toEqual([{ type: "play" }]);
    expect(step(playingAt(-1), moves, { type: "again", paused: false }).actions).toEqual([]);
  });

  it("jumpTo seeks to that move and plays, also out of a hold", () => {
    const result = step(holdingAt(0, 9), moves, { type: "jumpTo", index: 2 });
    expect(result.state).toEqual(playingAt(2));
    expect(result.actions).toEqual([{ type: "seek", time: 70 }, { type: "play" }]);
  });

  it("jumpTo ignores an index that is not in the list", () => {
    for (const index of [-1, 3, 1.5, Number.NaN]) {
      const before = holdingAt(0, 2);
      const result = step(before, moves, { type: "jumpTo", index });
      expect(result.state).toBe(before);
      expect(result.actions).toEqual([]);
    }
  });
});

describe("the user's own YouTube controls", () => {
  it("boundary loop guard: play during a hold leaves it and is not paused again at the same boundary", () => {
    const { state, actions } = run(playingAt(0), [
      { type: "tick", time: 39.7 }, // we pause here
      { type: "second" },
      { type: "play" }, // the user presses YouTube's play button
      { type: "tick", time: 39.71 },
      { type: "tick", time: 39.9 },
      { type: "tick", time: 40.0 },
      { type: "tick", time: 40.25 },
      { type: "tick", time: 40.9 },
    ]);
    expect(actions).toEqual([{ type: "pause" }]); // exactly one pause, no loop
    expect(state).toEqual(playingAt(1));
  });

  it("loop guard also holds when the pause came late, past the boundary", () => {
    const { state, actions } = run(playingAt(0), [
      { type: "tick", time: 40.3 },
      { type: "play" },
      { type: "tick", time: 40.35 },
      { type: "tick", time: 40.6 },
    ]);
    expect(actions).toEqual([{ type: "pause" }]);
    expect(state).toEqual(playingAt(1));
  });

  it("the guard covers one boundary only: the next move still pauses at its own end", () => {
    const { state, actions } = run(holdingAt(0), [
      { type: "play" },
      { type: "tick", time: 40.1 },
      { type: "tick", time: 69.7 },
    ]);
    expect(state).toEqual(holdingAt(1));
    expect(actions).toEqual([{ type: "pause" }]);
  });

  it("play while already playing changes nothing", () => {
    const before = playingAt(1);
    expect(step(before, moves, { type: "play" }).state).toBe(before);
  });

  it("seeking backwards re-computes the move and ends a hold", () => {
    const result = step(holdingAt(2, 5), moves, { type: "seeked", time: 12 });
    expect(result.state).toEqual(playingAt(0));
    expect(result.actions).toEqual([]);
  });

  it("seeking back inside the same move after leaving a hold makes its end pause again", () => {
    const { state, actions } = run(holdingAt(0), [
      { type: "play" },
      { type: "seeked", time: 30 },
      { type: "tick", time: 39.7 },
    ]);
    expect(state).toEqual(holdingAt(0));
    expect(actions).toEqual([{ type: "pause" }]);
  });

  it("seeking forwards re-computes the move without pausing", () => {
    const result = step(playingAt(0), moves, { type: "seeked", time: 85 });
    expect(result.state).toEqual(playingAt(2));
    expect(result.actions).toEqual([]);
  });

  it("seeking to before the first move gives index -1", () => {
    expect(step(playingAt(1), moves, { type: "seeked", time: 2 }).state).toEqual(playingAt(-1));
  });
});

describe("an empty move list", () => {
  it("never pauses, never seeks and stays at -1", () => {
    const { state, actions } = run(
      initialState([], 30),
      [
        { type: "tick", time: 31 },
        { type: "seeked", time: 5 },
        { type: "play" },
        { type: "second" },
        { type: "next", paused: false },
        { type: "again", paused: false },
        { type: "jumpTo", index: 0 },
        { type: "tick", time: 999 },
      ],
      [],
    );
    expect(state).toEqual(playingAt(-1));
    expect(actions).toEqual([]);
  });

  it("next and again still resume a paused video", () => {
    expect(step(playingAt(-1), [], { type: "next", paused: true }).actions).toEqual([{ type: "play" }]);
    expect(step(playingAt(-1), [], { type: "again", paused: true }).actions).toEqual([{ type: "play" }]);
  });
});

describe("a single move", () => {
  it("is the last move, so it never pauses", () => {
    const one: Move[] = [{ name: "Only", start: 5, end: 50 }];
    const { state, actions } = run(initialState(one, 0), [{ type: "tick", time: 6 }, { type: "tick", time: 49.9 }], one);
    expect(state).toEqual(playingAt(0));
    expect(actions).toEqual([]);
  });
});

describe("msUntilPause", () => {
  it("gives real milliseconds to the pause point, allowing for playback speed", () => {
    expect(msUntilPause(playingAt(0), moves, 39.5, 1)).toBeCloseTo(200);
    expect(msUntilPause(playingAt(0), moves, 39.5, 2)).toBeCloseTo(100);
    expect(msUntilPause(playingAt(0), moves, 39.9, 1)).toBe(0);
  });

  it("is null when no pause is coming", () => {
    expect(msUntilPause(playingAt(2), moves, 99, 1)).toBeNull(); // last move
    expect(msUntilPause(playingAt(-1), moves, 5, 1)).toBeNull(); // before the first
    expect(msUntilPause(holdingAt(0), moves, 39.7, 1)).toBeNull(); // already holding
    expect(msUntilPause(playingAt(0, 0), moves, 39.8, 1)).toBeNull(); // user played past this boundary
    expect(msUntilPause(playingAt(0), moves, 39.5, 0)).toBeNull();
    expect(msUntilPause(playingAt(-1), [], 5, 1)).toBeNull();
  });
});

describe("a user seek across a boundary", () => {
  // The browser fires timeupdate with the NEW time before "seeked". Move 0 ends at 40.
  it("does not pause when the seek lands just past the boundary", () => {
    const { state, actions } = run(playingAt(0), [
      { type: "seeking" },
      { type: "tick", time: 40.5 },
      { type: "seeked", time: 40.5 },
    ]);
    expect(actions).toEqual([]);
    expect(state).toEqual(playingAt(1));
  });

  it("pauses again as usual once the seek is over", () => {
    const { state, actions } = run(playingAt(0), [
      { type: "seeking" },
      { type: "tick", time: 40.5 },
      { type: "seeked", time: 40.5 },
      { type: "tick", time: 69.7 },
    ]);
    expect(actions).toEqual([{ type: "pause" }]);
    expect(state.phase).toBe("holding");
    expect(state.index).toBe(1);
  });
});

describe("the <video> element is swapped", () => {
  it("drops a seek that will never finish, so the next pause still fires", () => {
    const { state, actions } = run(playingAt(0), [
      { type: "seeking" },
      { type: "switched" },
      { type: "tick", time: 39.7 },
    ]);
    expect(state).toMatchObject({ ...holdingAt(0), seeking: false });
    expect(actions).toEqual([{ type: "pause" }]);
  });

  it("changes nothing when no seek was under way", () => {
    const before = holdingAt(1, 3);
    expect(step(before, moves, { type: "switched" }).state).toBe(before);
  });
});
