import { describe, expect, it, vi } from "vitest";
import { start } from "./background";

describe("toolbar icon", () => {
  it("opens the home page in a new tab when clicked", () => {
    let click: () => void = () => undefined;
    const create = vi.fn(async () => ({}));
    start({
      action: { onClicked: { addListener: (listener) => (click = listener) } },
      tabs: { create },
      runtime: { getURL: (path) => `chrome-extension://abc/${path}` },
    });
    expect(create).not.toHaveBeenCalled();
    click();
    expect(create).toHaveBeenCalledWith({ url: "chrome-extension://abc/home.html" });
  });
});
