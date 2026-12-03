import { describe, expect, it, vi } from "vitest";
import { TOOLBAR_TOGGLE_MESSAGE } from "../../shared/ids";
import { listenForToolbarIcon, type MessageChrome } from "./toolbar";

function listen(toggle: () => boolean) {
  let listener: Parameters<MessageChrome["runtime"]["onMessage"]["addListener"]>[0] = () => undefined;
  listenForToolbarIcon({ runtime: { onMessage: { addListener: (l) => (listener = l) } } }, toggle);
  return (message: unknown) => {
    const reply = vi.fn();
    listener(message, {}, reply);
    return reply;
  };
}

describe("toolbar icon on the YouTube page", () => {
  it("switches Unrush and answers handled", () => {
    const toggle = vi.fn(() => true);
    const reply = listen(toggle)({ type: TOOLBAR_TOGGLE_MESSAGE });
    expect(toggle).toHaveBeenCalledOnce();
    expect(reply).toHaveBeenCalledWith({ handled: true });
  });

  it("answers not handled on a page with no video, so the worker opens the home page", () => {
    const reply = listen(() => false)({ type: TOOLBAR_TOGGLE_MESSAGE });
    expect(reply).toHaveBeenCalledWith({ handled: false });
  });

  it("ignores other messages", () => {
    const toggle = vi.fn(() => true);
    const reply = listen(toggle)({ type: "something-else" });
    expect(toggle).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });
});
