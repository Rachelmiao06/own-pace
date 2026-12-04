import watchPage from "./fixtures/watch-page.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubStorage } from "../classes/fake-storage.test-helper";
import { weekMessages } from "./content";
import { addVideoToWeek, listenForAddCurrent, scheduleOpenVideo } from "./current";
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
      title: "Total Body Yoga - 20-Minute Deep Core Yoga",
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

  it("with a day in the message (the popup's Schedule) puts the open video on that day; a bad day only saves it", async () => {
    let listener: (m: unknown, s: unknown, r: (a: unknown) => void) => boolean | void = () => {};
    listenForAddCurrent({ runtime: { onMessage: { addListener: (l) => (listener = l) } } }, () => ({ videoId: ID, page: { title: "t", durationSeconds: 0 } }), async () => watch);
    stubStorage();
    const reply = vi.fn();
    expect(listener({ type: weekMessages.addCurrent, date: "2026-12-05" }, {}, reply)).toBe(true);
    await vi.waitFor(() => expect(reply).toHaveBeenLastCalledWith(expect.objectContaining({ ok: true, date: "2026-12-05" })));
    const week = await loadWeek();
    expect(week.occurrences.map((o) => o.date)).toEqual(["2026-12-05"]);
    const other = vi.fn();
    listener({ type: weekMessages.addCurrent, date: "Saturday" }, {}, other);
    await vi.waitFor(() => expect(other).toHaveBeenLastCalledWith(expect.objectContaining({ ok: true, added: false })));
    expect((await loadWeek()).occurrences).toHaveLength(1);
  });
});

describe("scheduleOpenVideo", () => {
  it("puts the open video on the day as a one-video session; Save to Library alone makes no day entry", async () => {
    stubStorage();
    await addVideoToWeek(ID, { title: "t", durationSeconds: 0 }, async () => watch);
    let week = await loadWeek();
    expect(week.occurrences).toEqual([]);
    expect(week.unscheduled).toEqual([ID]);
    const answer = await scheduleOpenVideo(ID, { title: "t", durationSeconds: 0 }, "2026-12-05", async () => watch);
    expect(answer).toMatchObject({ ok: true, date: "2026-12-05" });
    week = await loadWeek();
    expect(week.occurrences).toEqual([{ id: answer.occurrenceId, sessionId: expect.any(String), date: "2026-12-05" }]);
    expect(week.sessions[week.occurrences[0].sessionId].sourceIds).toEqual([ID]);
    expect(week.unscheduled).toEqual([]);
  });

  it("refuses a date that is not a day", async () => {
    stubStorage();
    expect((await scheduleOpenVideo(ID, { title: "t", durationSeconds: 0 }, "Saturday", async () => watch)).ok).toBe(false);
  });
});
