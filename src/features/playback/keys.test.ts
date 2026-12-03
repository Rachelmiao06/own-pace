import { describe, expect, it } from "vitest";
import { isImeKey, isTypingTarget, keyCommand, takesKey } from "./keys";
import type { KeyInfo } from "./keys";

const key = (over: Partial<KeyInfo>): KeyInfo => ({
  key: "",
  code: "",
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...over,
});

describe("keyCommand", () => {
  it("Space is next", () => {
    expect(keyCommand(key({ key: " ", code: "Space" }))).toBe("next");
  });

  it("a, A and Shift+ArrowLeft are again", () => {
    expect(keyCommand(key({ key: "a", code: "KeyA" }))).toBe("again");
    expect(keyCommand(key({ key: "A", code: "KeyA", shiftKey: true }))).toBe("again");
    expect(keyCommand(key({ key: "ArrowLeft", code: "ArrowLeft", shiftKey: true }))).toBe("again");
  });

  it("l and L are longer", () => {
    expect(keyCommand(key({ key: "l", code: "KeyL" }))).toBe("longer");
    expect(keyCommand(key({ key: "L", code: "KeyL", shiftKey: true }))).toBe("longer");
    expect(keyCommand(key({ key: "l", code: "KeyL", metaKey: true }))).toBeNull();
  });

  it("plain ArrowLeft stays with YouTube", () => {
    expect(keyCommand(key({ key: "ArrowLeft", code: "ArrowLeft" }))).toBeNull();
  });

  it("leaves shortcuts with Ctrl, Cmd or Alt alone", () => {
    expect(keyCommand(key({ key: "a", code: "KeyA", metaKey: true }))).toBeNull();
    expect(keyCommand(key({ key: "a", code: "KeyA", ctrlKey: true }))).toBeNull();
    expect(keyCommand(key({ key: " ", code: "Space", ctrlKey: true }))).toBeNull();
    expect(keyCommand(key({ key: "ArrowLeft", code: "ArrowLeft", shiftKey: true, altKey: true }))).toBeNull();
  });

  it("ignores other keys", () => {
    expect(keyCommand(key({ key: "k", code: "KeyK" }))).toBeNull();
    expect(keyCommand(key({ key: "Enter", code: "Enter" }))).toBeNull();
  });
});

describe("isTypingTarget", () => {
  it("is true for inputs, textareas and editable elements", () => {
    expect(isTypingTarget({ tagName: "INPUT" })).toBe(true);
    expect(isTypingTarget({ tagName: "textarea" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", getAttribute: () => "textbox" })).toBe(true);
  });

  it("is false for the page, the video and buttons", () => {
    expect(isTypingTarget({ tagName: "BODY" })).toBe(false);
    expect(isTypingTarget({ tagName: "VIDEO", isContentEditable: false })).toBe(false);
    expect(isTypingTarget({ tagName: "BUTTON", getAttribute: () => null })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget({})).toBe(false);
  });
});

describe("takesKey", () => {
  it("Space is ours only during a hold; while a move plays it stays YouTube's pause key", () => {
    expect(takesKey("next", "holding", false)).toBe(true);
    expect(takesKey("next", "playing", false)).toBe(false);
  });

  it("again is ours in both phases", () => {
    expect(takesKey("again", "holding", false)).toBe(true);
    expect(takesKey("again", "playing", false)).toBe(true);
    expect(takesKey("longer", "playing", false)).toBe(true);
    expect(takesKey("longer", "holding", false)).toBe(true);
  });

  it("takes nothing during an ad, so Space still pauses the ad", () => {
    expect(takesKey("next", "holding", true)).toBe(false);
    expect(takesKey("next", "playing", true)).toBe(false);
    expect(takesKey("again", "playing", true)).toBe(false);
    expect(takesKey("longer", "playing", true)).toBe(false);
  });
});

describe("isImeKey", () => {
  it("is true while an input method is composing (Chinese, Japanese)", () => {
    expect(isImeKey({ key: " ", isComposing: true })).toBe(true);
    expect(isImeKey({ key: "Process" })).toBe(true);
    expect(isImeKey({ key: "a", keyCode: 229 })).toBe(true);
  });

  it("is false for ordinary key presses", () => {
    expect(isImeKey({ key: " ", isComposing: false, keyCode: 32 })).toBe(false);
    expect(isImeKey({ key: "a", keyCode: 65 })).toBe(false);
    expect(isImeKey({ key: "A" })).toBe(false);
  });
});
