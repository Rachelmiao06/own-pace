import { describe, expect, it } from "vitest";
import { autoFold, autoFoldWait, type AutoFoldInput } from "./auto-fold";

const base: AutoFoldInput = {
  movePlaying: true,
  openedOverVideo: false,
  collapsed: false,
  coversPlayer: true,
  editing: false,
  pointerOnCard: false,
  wasAutoFolded: false,
  playingForMs: 2000,
  delayMs: 1000,
};

describe("autoFold (eval F6: never fold under the pointer)", () => {
  it("folds over the video once the move has played a while and the pointer is elsewhere", () => {
    expect(autoFold(base)).toBe(true);
  });

  it("does not fold on the click that started the move: it waits about a second", () => {
    expect(autoFold({ ...base, playingForMs: 0 })).toBe(false);
    expect(autoFold({ ...base, playingForMs: 999 })).toBe(false);
    expect(autoFoldWait({ ...base, playingForMs: 300 })).toBe(700);
  });

  it("does not fold while the pointer is on the card, however long the move plays", () => {
    expect(autoFold({ ...base, pointerOnCard: true, playingForMs: 60000 })).toBe(false);
    expect(autoFoldWait({ ...base, pointerOnCard: true })).toBeNull();
  });

  it("does not fold while Edit moves is open", () => {
    expect(autoFold({ ...base, editing: true })).toBe(false);
    expect(autoFold({ ...base, editing: true, wasAutoFolded: true })).toBe(false);
  });

  it("once folded it stays folded when the pointer comes back onto the header (no flapping)", () => {
    expect(autoFold({ ...base, pointerOnCard: true, wasAutoFolded: true })).toBe(true);
  });

  it("never folds when the card is not on the player, is folded by hand, was opened for this move, or no move plays", () => {
    expect(autoFold({ ...base, coversPlayer: false })).toBe(false);
    expect(autoFold({ ...base, collapsed: true })).toBe(false);
    expect(autoFold({ ...base, openedOverVideo: true })).toBe(false);
    expect(autoFold({ ...base, movePlaying: false, wasAutoFolded: true })).toBe(false);
    expect(autoFoldWait({ ...base, movePlaying: false, playingForMs: 0 })).toBeNull();
  });
});
