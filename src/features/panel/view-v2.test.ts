import { describe, expect, it } from "vitest";
import type { Move, PanelViewV2, PlayerStateV2 } from "../../shared/types";
import { cardContent, cardSettings, playingLines } from "./content";
import {
  NO_ACK,
  NO_FEATURES,
  ackText,
  cardParts,
  describeCard,
  resolveDrawer,
  resolveFeatures,
  rowState,
  updateAck,
  type CardFeatures,
} from "./view-v2";

const moves: Move[] = [
  { name: "Child's pose", start: 0, end: 65 },
  { name: "Downward dog", start: 65, end: 130 },
  { name: "Warrior two", start: 130, end: 200 },
];

function player(extra: Partial<PlayerStateV2> = {}): PlayerStateV2 {
  return {
    index: 0,
    phase: "playing",
    holdSeconds: 0,
    mode: "wait",
    speed: 1,
    extraHoldLeft: 0,
    finished: false,
    ...extra,
  };
}

function ready(extra: Partial<PanelViewV2> = {}): PanelViewV2 {
  return { status: "ready", moves, voice: "off", player: player(), ...extra };
}

describe("describeCard", () => {
  it("shows only the switch when off, even in a session", () => {
    const text = describeCard({ ...ready(), status: "off", session: { sessionId: "s", sessionName: "x", position: 0, total: 2 } });
    expect(text.mode).toBe("off");
    expect(text.sessionText).toBe("");
  });

  it("shows status messages with fallbacks", () => {
    expect(describeCard({ status: "loading", moves: [], voice: "off" }).statusText).toBe(cardContent.loading);
    expect(describeCard({ status: "error", moves: [], voice: "off" }).statusText).toBe(cardContent.errorFallback);
    expect(describeCard({ status: "error", message: "Boom", moves: [], voice: "off" }).statusText).toBe("Boom");
    expect(describeCard({ status: "no-captions", moves: [], voice: "off" }).statusText).toBe(
      cardContent.noCaptionsFallback,
    );
    expect(describeCard({ status: "ready", moves: [], voice: "off" }).statusText).toBe(cardContent.noMoves);
  });

  it("while playing shows the name, the pace line for the mode and progress", () => {
    const text = describeCard(ready({ player: player({ index: 1, mode: "flow" }) }));
    expect(text.mode).toBe("playing");
    expect(text.moveName).toBe("Downward dog");
    expect(text.pose).toBe("down-dog");
    expect(text.paceLine).toBe(playingLines.flow);
    expect(text.progressText).toBe("Move 2 of 3");
    expect(text.nextText).toBe("Next: Warrior two");
    expect(text.timerText).toBe("");
  });

  it("holding shows the waiting timer, next move and the Next button", () => {
    const text = describeCard(ready({ player: player({ index: 0, phase: "holding", holdSeconds: 12 }) }));
    expect(text.mode).toBe("hold");
    expect(text.timerText).toBe("Waiting for you · 0:12");
    expect(text.nextText).toBe("Next: Downward dog");
    expect(text.primary.command).toBe("next");
    expect(text.paceLine).toBe("");
  });

  it("after a wait the big button is Go on", () => {
    const text = describeCard(ready({ player: player({ phase: "waiting", holdSeconds: 3 }) }));
    expect(text.mode).toBe("hold");
    expect(text.primary.command).toBe("go");
    expect(text.primary.label).toBe(cardContent.go);
  });

  it("shows extra hold as +0:15", () => {
    expect(describeCard(ready({ player: player({ phase: "holding", extraHoldLeft: 15 }) })).extraText).toBe("+0:15");
    expect(describeCard(ready()).extraText).toBe("");
  });

  it("says Last move on the last move", () => {
    expect(describeCard(ready({ player: player({ index: 2 }) })).nextText).toBe(cardContent.lastMove);
  });

  it("treats a bad index as before the first move", () => {
    for (const index of [-1, 9, 1.5, Number.NaN]) {
      const text = describeCard(ready({ player: player({ index }) }));
      expect(text.currentIndex).toBe(-1);
      expect(text.moveName).toBe(cardContent.beforeFirstMove);
      expect(text.nextText).toBe("Next: Child's pose");
    }
  });

  it("shows Class done when finished", () => {
    const text = describeCard(ready({ player: player({ index: 2, finished: true }) }));
    expect(text.mode).toBe("finished");
    expect(text.moveName).toBe(cardContent.finished);
    expect(text.pose).toBe("rest");
  });

  it("shows session progress and the rest screen", () => {
    const session = { sessionId: "s", sessionName: "Morning", position: 1, total: 3, nextTitle: "Hips" };
    const playing = describeCard(ready({ session }));
    expect(playing.sessionText).toBe("Video 2 of 3");
    expect(playing.sessionNextText).toBe("Next: Hips");
    const rest = describeCard(ready({ session: { ...session, restLeft: 24 } }));
    expect(rest.mode).toBe("rest");
    expect(rest.timerText).toBe("Rest · 0:24");
    expect(rest.nextText).toBe("Next: Hips");
  });

  it("rest wins even while the next video is still loading", () => {
    const view: PanelViewV2 = {
      status: "loading",
      moves: [],
      voice: "off",
      session: { sessionId: "s", sessionName: "x", position: 0, total: 2, restLeft: 0 },
    };
    expect(describeCard(view).mode).toBe("rest");
  });

  it("maps voice states to words and toggle state", () => {
    expect(describeCard(ready({ voice: "listening" }))).toMatchObject({ voiceWord: "Listening", voiceOn: true });
    expect(describeCard(ready({ voice: "heard" }))).toMatchObject({ voiceWord: "Heard", voiceOn: true });
    expect(describeCard(ready({ voice: "denied" }))).toMatchObject({ voiceWord: "Mic blocked", voiceOn: false });
    expect(describeCard(ready({ voice: "unavailable" }))).toMatchObject({
      voiceWord: "Voice not available",
      voiceAvailable: false,
    });
    expect(describeCard(ready({ voice: "off" }))).toMatchObject({ voiceWord: "", voiceOn: false, voiceAvailable: true });
  });

  it("defaults pace and speed when there is no player yet", () => {
    const text = describeCard({ status: "loading", moves: [], voice: "off" });
    expect(text.paceMode).toBe("wait");
    expect(text.speed).toBe(1);
  });
});

describe("rowState", () => {
  it("marks done, current and to come", () => {
    expect([0, 1, 2].map((i) => rowState(i, 1, false))).toEqual(["done", "current", "todo"]);
    expect([0, 1].map((i) => rowState(i, -1, false))).toEqual(["todo", "todo"]);
    expect([0, 1].map((i) => rowState(i, 1, true))).toEqual(["done", "done"]);
  });
});

describe("acknowledgement", () => {
  it("shows a new command for ackMs, then hides it", () => {
    const a = updateAck(NO_ACK, "again", 1, 1000);
    expect(ackText(a, 1000)).toBe("Again");
    expect(ackText(a, 1000 + cardSettings.ackMs - 1)).toBe("Again");
    expect(ackText(a, 1000 + cardSettings.ackMs)).toBe("");
  });

  it("does not restart for the same command on the next tick", () => {
    const a = updateAck(NO_ACK, "skip", 1, 1000);
    expect(updateAck(a, "skip", 1, 2000)).toBe(a);
    expect(ackText(a, 1000)).toBe("Skipped");
  });

  it("says the new speed and shows again when the speed changes", () => {
    const a = updateAck(NO_ACK, "slower", 1, 0);
    expect(a.text).toBe("Slower: 1x");
    const b = updateAck(a, "slower", 0.75, 5000);
    expect(ackText(b, 5000)).toBe("Slower: 0.75x");
  });

  it("clears when there is no command", () => {
    const a = updateAck(NO_ACK, "next", 1, 0);
    expect(updateAck(a, undefined, 1, 10)).toBe(NO_ACK);
  });
});

describe("resolveDrawer", () => {
  it("keeps the card's own state when nothing is passed", () => {
    expect(resolveDrawer(true, undefined, undefined)).toEqual({ open: true, lastPassed: undefined });
  });
  it("follows a passed value only when it changes", () => {
    const first = resolveDrawer(false, undefined, true);
    expect(first).toEqual({ open: true, lastPassed: true });
    // The user closed it; the caller still passes true: stays closed.
    expect(resolveDrawer(false, true, true)).toEqual({ open: false, lastPassed: true });
    expect(resolveDrawer(true, true, false)).toEqual({ open: false, lastPassed: false });
  });
});

describe("features", () => {
  const all: CardFeatures = { extraCommands: true, paceModes: true, speed: true, voice: true, session: true };
  const session = { sessionId: "s", sessionName: "Morning", position: 1, total: 3, nextTitle: "Hips" };

  it("defaults every feature to off", () => {
    expect(resolveFeatures()).toEqual(NO_FEATURES);
    expect(Object.values(NO_FEATURES).every((v) => v === false)).toBe(true);
    expect(resolveFeatures({ speed: true })).toEqual({ ...NO_FEATURES, speed: true });
  });

  it("with no features shows only Again / Next and the Moves button", () => {
    const parts = cardParts(describeCard(ready({ voice: "listening", session })), NO_FEATURES);
    expect(parts).toEqual({
      actions: true,
      tools: false,
      session: false,
      sessionNext: false,
      settings: false,
      paceGroup: false,
      speedGroup: false,
      voice: false,
      footer: true,
      movesBtn: true,
      mic: false,
    });
  });

  it("with every feature shows every control while playing", () => {
    const parts = cardParts(describeCard(ready({ voice: "listening", session })), all);
    expect(Object.values(parts).every((v) => v === true)).toBe(true);
  });

  it("shows the settings row with only the groups that exist", () => {
    const parts = cardParts(describeCard(ready()), { ...NO_FEATURES, speed: true });
    expect(parts).toMatchObject({ settings: true, speedGroup: true, paceGroup: false });
  });

  it("hides the footer in a status message unless the mic exists", () => {
    const loading = describeCard({ status: "loading", moves: [], voice: "off" });
    expect(cardParts(loading, NO_FEATURES)).toMatchObject({ footer: false, mic: false, actions: false });
    expect(cardParts(loading, { ...NO_FEATURES, voice: true })).toMatchObject({ footer: true, mic: true, movesBtn: false });
  });

  it("shows nothing but the switch when off", () => {
    const parts = cardParts(describeCard({ status: "off", moves: [], voice: "listening" }), all);
    expect(parts).toMatchObject({ actions: false, tools: false, voice: false, footer: false, settings: false });
  });
});
