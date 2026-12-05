import { describe, expect, it, vi } from "vitest";
import { POPUP_MESSAGE } from "../../shared/ids";
import { answerPopup, listenForPopup, videoTitle, type MessageChrome, type PopupLink } from "./toolbar";

/** A page whose switch is `on` (null: no video), wired like src/content/index.ts. */
function page(on: boolean | null): PopupLink & { setOn: ReturnType<typeof vi.fn> } {
  let state = on;
  return {
    isOn: () => state,
    setOn: vi.fn((next: boolean) => {
      state = next;
    }),
    title: () => "Yoga Morning Fresh",
  };
}

describe("popup on the YouTube page", () => {
  it("answers the switch's state and the title without changing anything", () => {
    const p = page(false);
    expect(answerPopup(p, { type: POPUP_MESSAGE })).toEqual({ on: false, title: "Yoga Morning Fresh" });
    expect(p.setOn).not.toHaveBeenCalled();
  });

  it("switches on and off when asked, and answers the new state", () => {
    const p = page(false);
    expect(answerPopup(p, { type: POPUP_MESSAGE, set: true })).toEqual({ on: true, title: "Yoga Morning Fresh" });
    expect(answerPopup(p, { type: POPUP_MESSAGE, set: false })).toMatchObject({ on: false });
    expect(p.setOn).toHaveBeenCalledTimes(2);
  });

  it("does not switch again when it is already in the asked state (a double click)", () => {
    const p = page(true);
    expect(answerPopup(p, { type: POPUP_MESSAGE, set: true })).toMatchObject({ on: true });
    expect(p.setOn).not.toHaveBeenCalled();
  });

  it("the toolbar icon opens Unrush on a video, or hides / shows the card when it is already on", () => {
    const off = page(false);
    expect(answerPopup(off, { type: POPUP_MESSAGE, open: true })).toMatchObject({ on: true });
    expect(off.setOn).toHaveBeenCalledWith(true);
    const toggleCard = vi.fn();
    const on = { ...page(true), toggleCard };
    expect(answerPopup(on, { type: POPUP_MESSAGE, open: true })).toMatchObject({ on: true });
    expect(on.setOn).not.toHaveBeenCalled();
    expect(toggleCard).toHaveBeenCalledTimes(1);
    // No video: nothing to open, the popup shows its own two buttons.
    expect(answerPopup(page(null), { type: POPUP_MESSAGE, open: true })).toBeNull();
  });

  it("answers null on a YouTube page with no video", () => {
    const p = page(null);
    expect(answerPopup(p, { type: POPUP_MESSAGE, set: true })).toBeNull();
    expect(p.setOn).not.toHaveBeenCalled();
  });

  it("listens only for the popup's message", () => {
    let listener: Parameters<MessageChrome["runtime"]["onMessage"]["addListener"]>[0] = () => undefined;
    listenForPopup({ runtime: { onMessage: { addListener: (l) => (listener = l) } } }, page(false));
    const reply = vi.fn();
    listener({ type: "other" }, {}, reply);
    expect(reply).not.toHaveBeenCalled();
    listener({ type: POPUP_MESSAGE }, {}, reply);
    expect(reply).toHaveBeenCalledWith({ on: false, title: "Yoga Morning Fresh" });
  });

  it("reads the video title from the tab title", () => {
    expect(videoTitle("(72) Yoga Morning Fresh | 35-Minute Morning Yoga - YouTube")).toBe(
      "Yoga Morning Fresh | 35-Minute Morning Yoga",
    );
    expect(videoTitle("(9+) Yoga - YouTube")).toBe("Yoga");
    expect(videoTitle("Plain title")).toBe("Plain title");
  });
});
