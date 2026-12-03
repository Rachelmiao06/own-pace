import { describe, expect, it, vi } from "vitest";
import { TOOLBAR_TOGGLE_MESSAGE } from "../../shared/ids";
import { onIconClick, start } from "./background";

/** A stand-in chrome whose tab answers `answer` (a function that throws stands for "no content script there"). */
function fakeChrome(answer: () => unknown) {
  let click: (tab: { id?: number }) => void = () => undefined;
  const create = vi.fn(async () => ({}));
  const sendMessage = vi.fn(async () => answer());
  const api = {
    action: { onClicked: { addListener: (listener: (tab: { id?: number }) => void) => (click = listener) } },
    tabs: { create, sendMessage },
    runtime: { getURL: (path: string) => `chrome-extension://abc/${path}` },
  };
  return { api, create, sendMessage, click: (tab: { id?: number }) => click(tab) };
}
const HOME = { url: "chrome-extension://abc/home.html" };

describe("toolbar icon", () => {
  it("on a YouTube video, switches Unrush on that tab and opens nothing", async () => {
    const c = fakeChrome(() => ({ handled: true }));
    await onIconClick(c.api, { id: 7 });
    expect(c.sendMessage).toHaveBeenCalledWith(7, { type: TOOLBAR_TOGGLE_MESSAGE });
    expect(c.create).not.toHaveBeenCalled();
  });

  it("on a tab without the content script (any other site), opens the home page", async () => {
    const c = fakeChrome(() => {
      throw new Error("Could not establish connection. Receiving end does not exist.");
    });
    await onIconClick(c.api, { id: 7 });
    expect(c.create).toHaveBeenCalledWith(HOME);
  });

  it("on a YouTube page with no video (home, search), opens the home page", async () => {
    const c = fakeChrome(() => ({ handled: false }));
    await onIconClick(c.api, { id: 7 });
    expect(c.create).toHaveBeenCalledWith(HOME);
  });

  it("with no tab id, opens the home page without asking any tab", async () => {
    const c = fakeChrome(() => ({ handled: true }));
    await onIconClick(c.api, {});
    expect(c.sendMessage).not.toHaveBeenCalled();
    expect(c.create).toHaveBeenCalledWith(HOME);
  });

  it("is wired to the icon's click when the worker starts", async () => {
    const c = fakeChrome(() => undefined);
    start(c.api);
    expect(c.create).not.toHaveBeenCalled();
    c.click({ id: 3 });
    await vi.waitFor(() => expect(c.create).toHaveBeenCalledWith(HOME));
  });
});
