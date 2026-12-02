import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { holdSpeech } from "./announce";
import { announceText } from "./content";

const moves: Move[] = [
  { name: "Cat cow", start: 10, end: 40 },
  { name: "Downward dog", start: 40, end: 70 },
];

describe("holdSpeech", () => {
  it("says the video is holding and names the move that comes next", () => {
    expect(holdSpeech(moves, 0)).toBe(announceText.holdThenNext("Downward dog"));
    expect(holdSpeech(moves, 0)).toContain("Downward dog");
  });

  it("still says it is a hold when there is no next move", () => {
    expect(holdSpeech(moves, 1)).toBe(announceText.hold);
    expect(holdSpeech([], 0)).toBe(announceText.hold);
  });
});
