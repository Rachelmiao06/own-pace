import { describe, expect, it } from "vitest";
import type { Move, PanelViewV2, PlayerStateV2 } from "../../shared/types";
import { cardContent, cardSettings } from "./content";
import {
  NO_ACK,
  NO_FEATURES,
  ackText,
  cardParts,
  describeCard,
  describeHeader,
  resolveDrawer,
  resolveFeatures,
  rowState,
  updateAck,
  type CardFeatures,
  upNextText,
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

  it("while playing shows the name and the move's place in words, nothing else", () => {
    const text = describeCard(ready({ player: player({ index: 1, mode: "flow" }) }));
    expect(text.mode).toBe("playing");
    expect(text.moveName).toBe("Downward dog");
    expect(text.progressText).toBe("Move 2 of 3");
    // No "Pauses when this move ends" line, no timer.
    expect(text.paceLine).toBe("");
    expect(text.timerText).toBe("");
    // While playing, Next move is a quiet button without the move name.
    expect(text.primary.label).toBe("Next move");
    expect(text.primary.ariaLabel).toBe("Skip to the next move now");
  });

  it("holding shows the waiting timer and a Next button that names the next move", () => {
    const text = describeCard(ready({ player: player({ index: 0, phase: "holding", holdSeconds: 7 }) }));
    expect(text.mode).toBe("hold");
    expect(text.timerText).toBe("Waiting for you · 0:07");
    expect(text.primary).toEqual({ command: "next", label: "Next: Downward dog", ariaLabel: "Next move: Downward dog" });
    expect(text.progressText).toBe("");
    expect(text.paceLine).toBe("");
  });

  it("holding on the last move offers a plain Next", () => {
    const text = describeCard(ready({ player: player({ index: 2, phase: "holding" }) }));
    expect(text.primary).toMatchObject({ command: "next", label: cardContent.next });
  });

  it("after a wait the big button is Go on", () => {
    const text = describeCard(ready({ player: player({ phase: "waiting", holdSeconds: 3 }) }));
    expect(text.mode).toBe("hold");
    expect(text.primary.command).toBe("go");
    expect(text.primary.label).toBe(cardContent.go);
  });

  it("says the extra hold in words, counting down", () => {
    expect(describeCard(ready({ player: player({ extraHoldLeft: 15 }) })).extraText).toBe("Holding 15 s longer");
    expect(describeCard(ready({ player: player({ phase: "holding", extraHoldLeft: 9 }) })).extraText).toBe(
      "Holding 9 s longer",
    );
    expect(describeCard(ready({ player: player({ extraHoldLeft: 75 }) })).extraText).toBe("Holding 1:15 longer");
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

describe("header", () => {
  it("shows the cover, the creator and the length", () => {
    const header = describeHeader({ ...ready(), videoId: "vNyJuQuuMC8", author: "Yoga With Adriene", duration: 1265 });
    expect(header).toEqual({
      thumbUrl: "https://i.ytimg.com/vi/vNyJuQuuMC8/mqdefault.jpg",
      badge: "21:05",
      title: "Yoga With Adriene",
      meta: "21 min",
    });
    expect(describeCard({ ...ready(), videoId: "vNyJuQuuMC8" }).header.thumbUrl).toContain("vNyJuQuuMC8");
  });

  it("gives my version's length once it is known, so the header and the time-left line agree (QA E21)", () => {
    const view = { ...ready(), videoId: "vNyJuQuuMC8", duration: 1265, timeLeft: { left: 400, total: 1500 } };
    const header = describeHeader(view);
    expect(header.meta).toBe("25 min");
    // The cover's badge is still the video's own length.
    expect(header.badge).toBe("21:05");
  });

  it("puts the video's title in bold and the creator with the length under it (the reference card)", () => {
    const header = describeHeader({ ...ready(), videoId: "vNyJuQuuMC8", author: "Action Jacquelyn", videoTitle: "Daily Stretch", duration: 720 });
    expect(header.title).toBe("Daily Stretch");
    expect(header.meta).toBe("Action Jacquelyn · 12 min");
  });

  it("leaves out what it does not know", () => {
    expect(describeHeader({ status: "loading", moves: [], voice: "off" })).toEqual({ thumbUrl: "", badge: "", title: "", meta: "" });
    expect(describeHeader({ status: "loading", moves: [], voice: "off", duration: 600 }).meta).toBe("10 min");
  });

  it("never builds a cover address from anything but a valid video id", () => {
    for (const videoId of ["", "short", '"><img src=x>', "vNyJuQuuMC8/../x"]) {
      expect(describeHeader({ ...ready(), videoId }).thumbUrl).toBe("");
    }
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
    expect(ackText(a, 1000)).toBe("Repeat move");
    expect(ackText(a, 1000 + cardSettings.ackMs - 1)).toBe("Repeat move");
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

  it("with no features shows only Again / Next and the move list", () => {
    const parts = cardParts(describeCard(ready({ voice: "listening", session })), NO_FEATURES);
    expect(parts).toEqual({
      actions: true,
      list: true,
      tools: false,
      session: false,
      sessionNext: false,
      settings: false,
      paceGroup: false,
      speedGroup: false,
      voice: false,
      footer: false,
      // Three moves fit on the card, so there is no "All moves" button.
      movesBtn: false,
      mic: false,
    });
  });

  it("offers All moves only when there are more moves than fit", () => {
    const many: Move[] = Array.from({ length: cardSettings.compactRows + 1 }, (_, i) => ({ name: `Move ${i}`, start: i * 60, end: i * 60 + 60 }));
    expect(cardParts(describeCard(ready({ moves: many })), NO_FEATURES).movesBtn).toBe(true);
    expect(cardParts(describeCard({ status: "loading", moves: [], voice: "off" }), NO_FEATURES)).toMatchObject({ list: false, movesBtn: false });
  });

  it("with every feature shows every control while playing", () => {
    const parts = cardParts(describeCard(ready({ voice: "listening", session })), all);
    const { movesBtn, ...rest } = parts;
    expect(Object.values(rest).every((v) => v === true)).toBe(true);
    expect(movesBtn).toBe(false);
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


describe("upNextText", () => {
  it("names what plays after the current move in the play order", () => {
    const order = [{ name: "B" }, { name: "A" }, { name: "C" }];
    expect(upNextText(order, 1)).toBe("Up next: C");
    expect(upNextText(order, 2)).toBe("Last move");
    expect(upNextText(order, -1)).toBe("");
  });
});
