// A My Week session never dead-ends on a video that can't play (YouTube's error screen, or no moves).
import { describe, expect, it } from "vitest";
import type { SessionProgress } from "../../shared/types";
import { cardContent, sessionContent } from "./content";
import { stuckSessionRunner } from "./session-run";
import { describeCard } from "./view-v2";
import { sessionButton } from "./wiring-view";

const sess = (extra: Partial<SessionProgress> = {}): SessionProgress => ({
  sessionId: "s",
  sessionName: "Tuesday",
  position: 0,
  total: 2,
  label: "Tuesday · video 1 of 2",
  nextVideo: true,
  nextTitle: "Hips",
  ...extra,
});

describe("sessionButton", () => {
  it("is the card's usual button outside a session, and mid-video", () => {
    expect(sessionButton(undefined, true, true)).toBeNull();
    expect(sessionButton(sess(), false, false)).toBeNull();
  });

  it("offers the next video after the last move", () => {
    expect(sessionButton(sess(), true, false)).toMatchObject({ text: "Next video: Hips", rest: "skip" });
  });

  it("offers the next video at once when the video can't play", () => {
    expect(sessionButton(sess(), false, true)).toMatchObject({ text: "Next video: Hips", rest: "skip" });
  });

  it("offers Skip this video on the last video when it can't play", () => {
    const last = sess({ position: 1, nextVideo: false, nextTitle: undefined });
    expect(sessionButton(last, false, true)).toEqual({
      text: sessionContent.skipVideo,
      label: sessionContent.skipVideoLabel,
      rest: "skip",
    });
    // A last video that plays keeps its usual end (the session finishes by itself).
    expect(sessionButton(last, false, false)).toBeNull();
  });

  it("keeps Opening and Back to My Week as they were", () => {
    expect(sessionButton(sess({ opening: "Hips" }), false, true)).toMatchObject({ text: "Opening Hips…", rest: "" });
    expect(sessionButton(sess({ done: "Session done · 9 min" }), false, true)).toMatchObject({ rest: "week" });
  });
});

describe("the can't-play line", () => {
  it("says the video can't play when YouTube shows its error in a session", () => {
    const text = describeCard({ status: "error", moves: [], voice: "off", session: sess(), playerError: true });
    expect(text.statusText).toBe(sessionContent.cantPlay);
    const noMoves = describeCard({ status: "no-captions", message: "x", moves: [], voice: "off", session: sess(), playerError: true });
    expect(noMoves.statusText).toBe(sessionContent.cantPlay);
  });

  it("keeps the usual message outside a session or without YouTube's error", () => {
    expect(describeCard({ status: "error", moves: [], voice: "off", playerError: true }).statusText).toBe(cardContent.errorFallback);
    expect(describeCard({ status: "error", moves: [], voice: "off", session: sess() }).statusText).toBe(cardContent.errorFallback);
  });
});

describe("stuckSessionRunner", () => {
  it("is null off a session", () => {
    expect(stuckSessionRunner(null, "v", () => {})).toBeNull();
  });
});
