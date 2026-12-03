import watchPage from "./fixtures/watch-page.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubStorage } from "../classes/fake-storage.test-helper";
import { weekMessages } from "./content";
import { addVideoToWeek, listenForAddCurrent } from "./current";
import { loadWeek } from "./store";

const watch = watchPage;
const ID = "BPobdbmzY9o";
afterEach(() => vi.unstubAllGlobals());

describe("addVideoToWeek", () => {
  it("adds the open video with the facts from its watch page, then says it is already there", async () => {
    stubStorage();
    expect(await addVideoToWeek(ID, { title: "tab title", durationSeconds: 1 }, async () => watch)).toEqual({
      ok: true,
      added: true,
      title: "Total Body Yoga  -  20-Minute Deep Core Yoga",
    });
    expect((await loadWeek()).sources[ID]).toMatchObject({ channel: "Yoga With Adriene", durationSeconds: 1263, cutStatus: "not-cut" });
    expect(await addVideoToWeek(ID, { title: "x", durationSeconds: 1 }, async () => watch)).toMatchObject({ ok: true, added: false });
  });

  it("still adds the video from what the page shows when the watch page cannot be read", async () => {
    stubStorage();
    const answer = await addVideoToWeek(ID, { title: "Deep Core Yoga", durationSeconds: 1263.4 }, () => Promise.reject(new Error("x")));
    expect(answer).toEqual({ ok: true, added: true, title: "Deep Core Yoga" });
    expect((await loadWeek()).sources[ID]).toMatchObject({ title: "Deep Core Yoga", durationSeconds: 1263, channel: "" });
  });
});

describe("listenForAddCurrent", () => {
  it("answers only its own message, and refuses off a watch page", async () => {
    let listener: (m: unknown, s: unknown, r: (a: unknown) => void) => boolean | void = () => {};
    let open: { videoId: string; page: { title: string; durationSeconds: number } } | null = null;
    listenForAddCurrent({ runtime: { onMessage: { addListener: (l) => (listener = l) } } }, () => open, async () => watch);
    const reply = vi.fn();
    expect(listener({ type: "other" }, {}, reply)).toBeUndefined();
    listener({ type: weekMessages.addCurrent }, {}, reply);
    expect(reply).toHaveBeenCalledWith({ ok: false, added: false, title: "" });
    stubStorage();
    open = { videoId: ID, page: { title: "t", durationSeconds: 0 } };
    expect(listener({ type: weekMessages.addCurrent }, {}, reply)).toBe(true);
    await vi.waitFor(() => expect(reply).toHaveBeenLastCalledWith(expect.objectContaining({ ok: true, added: true })));
  });
});
