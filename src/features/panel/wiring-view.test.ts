import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { featureFlags } from "../../shared/flags";
import type { Move, PanelViewV2, PlayerStateV2 } from "../../shared/types";
import { duplicateStep, moveStep, removeMove, restoreMove, setSpeed } from "../edit";
import { wiringContent, wiringSettings } from "./content";
import { freshVersion } from "./my-version";
import { describeCard } from "./view-v2";
import {
  NEW_PRACTICE,
  actionAllowed,
  adLine,
  adMoment,
  canLonger,
  changedCount,
  countPractice,
  extraWords,
  keyHandlers,
  plainNotice,
  practiceSummary,
  sharedNotice,
  shownOptions,
  type CardExtras,
} from "./wiring-view";

// The hidden extras' own tests run with every extra on; "with the extras hidden" below checks them off.
const savedFlags = { ...featureFlags };
beforeEach(() => Object.assign(featureFlags, { music: true, musicMoods: true, share: true, classes: true, practiceLog: true, holdLonger: true }));
afterEach(() => Object.assign(featureFlags, savedFlags));

const moves: Move[] = [
  { name: "Welcome", start: 0, end: 30, kind: "talk" },
  { name: "Cat cow", start: 30, end: 90 },
  { name: "Downward dog", start: 90, end: 150 },
  { name: "Low lunge", start: 150, end: 245 },
];
const played = moves.slice(1);

function player(extra: Partial<PlayerStateV2> = {}): PlayerStateV2 {
  return { index: 0, phase: "playing", holdSeconds: 0, mode: "wait", speed: 1, extraHoldLeft: 0, finished: false, ...extra };
}
const view = (extra: Partial<PanelViewV2> = {}): PanelViewV2 => ({
  status: "ready",
  moves: played,
  voice: "off",
  player: player(),
  ...extra,
});
const words = (v: PanelViewV2, extras: CardExtras = {}) => extraWords(describeCard(v), extras);

describe("canLonger", () => {
  const state = { index: 0, phase: "playing", finished: false, extraSeconds: 0 };
  it("acts while a part plays that is not the last, with Wait for me off", () => {
    expect(canLonger(state, false, 3)).toBe(true);
    expect(canLonger({ ...state, index: 1 }, false, 3)).toBe(true);
  });
  it("does nothing on the last part, before the first, after the end or with Wait for me on", () => {
    expect(canLonger({ ...state, index: 2 }, false, 3)).toBe(false);
    expect(canLonger({ ...state, index: -1 }, false, 3)).toBe(false);
    expect(canLonger({ ...state, finished: true }, false, 3)).toBe(false);
    expect(canLonger(state, true, 3)).toBe(false);
  });
  it("acts again in the countdown it made, but not in a plain hold", () => {
    expect(canLonger({ ...state, phase: "holding", extraSeconds: 12 }, false, 3)).toBe(true);
    expect(canLonger({ ...state, phase: "holding", extraSeconds: 0 }, false, 3)).toBe(false);
  });
});

describe("extraWords", () => {
  it("shows Hold longer while playing when the controller says it can act", () => {
    expect(words(view(), { canLonger: true }).longer).toBe(true);
    expect(words(view(), { canLonger: false }).longer).toBe(false);
    expect(words(view()).longer).toBe(false);
  });

  it("shows the extra time quietly while playing (the timer row with only the badge in it)", () => {
    const w = words(view({ player: player({ extraHoldLeft: 12 }) }), { canLonger: true });
    expect(w.timerRow).toBe(true);
    expect(w.timerText).toBe("");
    expect(describeCard(view({ player: player({ extraHoldLeft: 12 }) })).extraText).toBe("Holding 12 s longer");
    expect(words(view()).timerRow).toBe(false);
  });

  it("in the countdown Hold longer made, shows only the counting badge, not 'Waiting for you'", () => {
    const longerHold = view({ player: player({ phase: "holding", extraHoldLeft: 9, holdSeconds: 6 }) });
    const w = words(longerHold, { canLonger: true });
    expect(w.timerText).toBe("");
    expect(w.timerRow).toBe(true);
    expect(describeCard(longerHold).extraText).toBe("Holding 9 s longer");
    expect(w.longer).toBe(true);
    // A plain hold (Wait for me) keeps its own timer and no Hold longer.
    const plain = words(view({ player: player({ phase: "holding", holdSeconds: 7 }) }), { canLonger: false });
    expect(plain.timerText).toBe("Waiting for you · 0:07");
    expect(plain.longer).toBe(false);
  });

  it("turns the class rest into its line with Skip rest and Stop", () => {
    const resting = view({
      player: player({ finished: true }),
      session: { sessionId: "c1", sessionName: "Morning", position: 0, total: 2, nextTitle: "Hips", restLeft: 24 },
    });
    const w = words(resting, { restLine: "Next video in 0:24: Hips" });
    expect(w.rest).toBe(true);
    expect(w.restLine).toBe("Next video in 0:24: Hips");
    expect(w.timerRow).toBe(false);
    expect(w.longer).toBe(false);
    // Without a line from the controller it stays the card's own rest screen.
    expect(words(resting).rest).toBe(false);
  });
});

describe("notices", () => {
  it("asks about a shared version with Yes and Keep mine (or No thanks without a version of my own)", () => {
    expect(sharedNotice(true)).toEqual({
      text: wiringContent.sharedAsk,
      answers: [
        { answer: "useShared", label: "Yes" },
        { answer: "keepMine", label: "Keep mine" },
      ],
    });
    expect(sharedNotice(false).answers[1].label).toBe("No thanks");
  });
  it("a plain notice has no answers", () => {
    expect(plainNotice("Link copied")).toEqual({ text: "Link copied", answers: [] });
  });
});

describe("practice counting", () => {
  it("adds time only while playing, from the second count on", () => {
    let c = countPractice(NEW_PRACTICE, 1000, true, 0);
    expect(c.playedMs).toBe(0);
    expect(c.startedAt).toBe(1000);
    c = countPractice(c, 2000, true, 0);
    c = countPractice(c, 3000, false, 1);
    c = countPractice(c, 4000, true, 1);
    expect(c.playedMs).toBe(2000);
    expect(c.maxIndex).toBe(1);
  });

  it("counts a long gap (a sleeping laptop) as at most a few seconds", () => {
    const c = countPractice(countPractice(NEW_PRACTICE, 0, true, 0), 600_000, true, 0);
    expect(c.playedMs).toBe(wiringSettings.maxTickGapMs);
  });

  it("does not start before the video plays", () => {
    const c = countPractice(NEW_PRACTICE, 500, false, -1);
    expect(c.startedAt).toBeNull();
    expect(practiceSummary({ ...c, playedMs: 120_000 }, true, 3)).toBeNull();
  });

  const after = (seconds: number, maxIndex = 1) => ({ playedMs: seconds * 1000, lastAt: 0, startedAt: 5, maxIndex });

  it("logs a stop only after a minute of playing; moves done are the parts before the furthest reached", () => {
    expect(practiceSummary(after(59), false, 3)).toBeNull();
    expect(practiceSummary(after(61, 2), false, 3)).toEqual({ startedAt: 5, minutes: 1, movesDone: 2, movesTotal: 3 });
  });

  it("logs a finished version after half a minute, with every move done and whole minutes", () => {
    expect(practiceSummary(after(29), true, 3)).toBeNull();
    expect(practiceSummary(after(30), true, 3)).toEqual({ startedAt: 5, minutes: 1, movesDone: 3, movesTotal: 3 });
    expect(practiceSummary(after(17.6 * 60), true, 3)?.minutes).toBe(18);
  });
});

describe("changedCount", () => {
  const fresh = () => freshVersion("abcdefghijk", moves, true);
  it("is 0 for a fresh version (with Skip intro and talk on, talk removed is not a change)", () => {
    expect(changedCount(fresh(), true)).toBe(0);
    expect(changedCount(freshVersion("abcdefghijk", moves))).toBe(0);
  });
  it("counts a removed move, a speed, a copy and talk put back", () => {
    let v = removeMove(fresh(), 1);
    expect(changedCount(v, true)).toBe(1);
    v = setSpeed(v, 2, 0.75);
    expect(changedCount(v, true)).toBe(2);
    v = duplicateStep(v, 3);
    expect(changedCount(v, true)).toBe(3);
    v = restoreMove(v, 0);
    expect(changedCount(v, true)).toBe(4);
  });
  it("by default, a skipped talk part is a change of the user's own", () => {
    expect(changedCount(removeMove(freshVersion("abcdefghijk", moves), 0))).toBe(1);
  });
  it("counts the moves that are out of their place in time", () => {
    // Low lunge to the front: it and every move it jumped over are out of place.
    expect(changedCount(moveStep(fresh(), 3, 0), true)).toBe(4);
    // Two neighbours swapped: two moves.
    expect(changedCount(moveStep(fresh(), 2, 1), true)).toBe(2);
  });
});

describe("ads", () => {
  it("says which ad it is: before the practice, in the middle, or none worth a line", () => {
    expect(adMoment(true, false, false)).toBe("start");
    expect(adMoment(true, false, true)).toBe("middle");
    expect(adMoment(false, false, true)).toBeUndefined();
    // After my version has finished an ad holds nothing up.
    expect(adMoment(true, true, true)).toBeUndefined();
  });

  it("gives the card one plain line, and none without an ad", () => {
    expect(adLine("start")).toBe("An ad is playing. Your practice starts when it ends.");
    expect(adLine("middle")).toBe("An ad is playing. Your practice carries on when it ends.");
    expect(adLine(undefined)).toBe("");
  });
});

describe("with the extras hidden (Rachel, 2026-12-03)", () => {
  const off = { music: false, musicMoods: false, share: false, classes: false, practiceLog: false, holdLonger: false };
  const playing = { index: 0, phase: "playing", finished: false, extraSeconds: 0 };

  it("is how FlowQ ships: every extra off but the calm-music switch (2026-12-06), whose mood picker stays hidden", () => {
    expect(savedFlags).toEqual({ ...off, music: true });
  });

  it("the calm-music switch is shown, but a mood choice does nothing while the mood picker is hidden", () => {
    const shipped = { ...off, music: true };
    expect(shownOptions({ waitForMe: true, skipTalk: false, mirror: false, fullTimer: false, cues: true, music: false }, shipped).music).toBe(false);
    expect(actionAllowed({ type: "mood", mood: "warm" }, shipped)).toBe(false);
    expect(actionAllowed({ type: "mood", mood: "warm" }, { ...shipped, musicMoods: true })).toBe(true);
  });

  it("Hold longer: no button and the L key is left to YouTube", () => {
    expect(canLonger(playing, false, 3, off)).toBe(false);
    expect(keyHandlers(() => ({ longer: () => {} }), off)).toEqual({});
    // On, both are there.
    expect(canLonger(playing, false, 3, { ...off, holdLonger: true })).toBe(true);
    expect(keyHandlers(() => ({ longer: () => {} }), { ...off, holdLonger: true }).longer).toBeTypeOf("function");
  });

  it("music, share and classes: no switch, and their actions do nothing", () => {
    expect(shownOptions({ waitForMe: true, skipTalk: false, mirror: false, fullTimer: false, cues: true, music: true }, off)).toEqual({ waitForMe: true, skipTalk: false, mirror: false, fullTimer: false, cues: true });
    for (const action of [
      { type: "share" },
      { type: "pickClass" },
      { type: "addToClass", classId: null },
      { type: "mood", mood: "calm" },
      { type: "answer", answer: "useShared" },
    ] as const) {
      expect(actionAllowed(action, off)).toBe(false);
    }
    // "rest" also drives a My Week session ("Next video"), which is never hidden.
    expect(actionAllowed({ type: "rest", what: "skip" }, off)).toBe(true);
    // Undo and the new cut's question are not extras.
    expect(actionAllowed({ type: "answer", answer: "undo" }, off)).toBe(true);
    expect(actionAllowed({ type: "answer", answer: "useNewCut" }, off)).toBe(true);
  });

  it("practice log: nothing is recorded", () => {
    const count = { playedMs: 5 * 60_000, lastAt: 1, startedAt: 1, maxIndex: 2 };
    expect(practiceSummary(count, true, 3, off)).toBeNull();
    expect(practiceSummary(count, true, 3, { ...off, practiceLog: true })).not.toBeNull();
  });
});

describe("a coarser Gemini cut is offered, not swapped in", () => {
  it("says how many moves Gemini found, with Use them and Keep these", async () => {
    const { newCutNotice } = await import("./wiring-view");
    expect(newCutNotice(6)).toEqual({
      text: "Gemini found 6 moves",
      answers: [
        { answer: "useNewCut", label: "Use them" },
        { answer: "keepMyCut", label: "Keep these" },
      ],
    });
    // Without a count it is the old question about saved changes.
    expect(newCutNotice().text).toBe(wiringContent.newCutAsk);
  });
});
