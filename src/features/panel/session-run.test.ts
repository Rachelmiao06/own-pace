import { afterEach, describe, expect, it, vi } from "vitest";
import { stubStorage } from "../classes/fake-storage.test-helper";
import type { WorkoutClass } from "../classes";
import { sessionContent } from "./content";
import { createSessionRunner, sessionMinutes } from "./session-run";
import { adLine, sessionAdLine } from "./wiring-view";
import { describeCard } from "./view-v2";

const cls = (ids: string[]): WorkoutClass => ({
  format: 1,
  id: "s1",
  name: "Tuesday mobility",
  items: ids.map((id) => ({ videoId: id, title: `Title ${id}`, creator: "", durationSeconds: 600 })),
  restSeconds: 0,
  updatedAt: "",
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function runner(order: string[], open = vi.fn(), at = 0, videoId = order[at]) {
  stubStorage();
  let saved = cls(order);
  const r = createSessionRunner({
    cls: saved,
    run: { classId: "s1", index: at },
    videoId,
    onChange: () => {},
    open,
    onDone: () => {},
    loadClass: async () => saved,
    loadVersionSeconds: async (id) => (id === "b" ? 900 : null),
  });
  return { r, open, reorder: (ids: string[]) => (saved = cls(ids)) };
}

describe("a My Week session on the card", () => {
  it("shows its context line and offers the next video, without moving on by itself", async () => {
    const { r, open } = runner(["a", "b", "c"]);
    expect(r.progress()).toMatchObject({ label: "1 of 3 · Title a", nextTitle: "Title b", nextVideo: true });
    r.finished();
    await vi.waitFor(() => expect(r.progress()?.nextVideo).toBe(true));
    expect(open).not.toHaveBeenCalled();
    r.destroy();
  });

  it("one click opens the next video in this tab, showing its title while it opens", async () => {
    const { r, open } = runner(["a", "b", "c"]);
    r.next();
    await vi.waitFor(() => expect(open).toHaveBeenCalledWith("https://www.youtube.com/watch?v=b#unrush-class=s1&i=1"));
    expect(r.progress()?.opening).toBe("Title b");
    r.destroy();
  });

  it("takes a reorder made on the home page into account for the next video", async () => {
    const { r, open, reorder } = runner(["a", "b", "c"]);
    reorder(["a", "c", "b"]);
    r.next();
    await vi.waitFor(() => expect(open).toHaveBeenCalledWith("https://www.youtube.com/watch?v=c#unrush-class=s1&i=1"));
    r.destroy();
  });

  it("after the last video ends: Session done with its length (saved versions counted), no Next video", async () => {
    const { r, open } = runner(["a", "b", "c"], vi.fn(), 2);
    expect(r.progress()?.nextVideo).toBe(false);
    r.finished();
    // a 600 + b 900 (its saved version) + c 600 = 2100 s = 35 min.
    await vi.waitFor(() => expect(r.progress()?.done).toBe("Workout complete · 35 min"));
    expect(open).not.toHaveBeenCalled();
    r.destroy();
  });

  it("the card draws the done state calmly", () => {
    const text = describeCard({
      status: "ready",
      moves: [{ name: "Fold", start: 0, end: 10 }],
      voice: "off",
      player: { index: 0, finished: true } as never,
      session: { sessionId: "s1", sessionName: "x", position: 2, total: 3, label: "x · video 3 of 3", done: "Workout complete · 35 min" },
    });
    expect(text).toMatchObject({ mode: "finished", moveName: "Workout complete · 35 min", sessionText: "x · video 3 of 3", nextText: "" });
  });

  it("says once, on the first video's ad, that YouTube may play an ad before each video", () => {
    const first = { label: "x · video 1 of 3", position: 0 };
    expect(sessionAdLine(adLine("start"), "start", first, sessionContent.adsNote)).toBe(`${adLine("start")} YouTube may play an ad before each video.`);
    expect(sessionAdLine(adLine("start"), "start", { ...first, position: 1 }, sessionContent.adsNote)).toBe(adLine("start"));
    expect(sessionAdLine(adLine("start"), "start", undefined, sessionContent.adsNote)).toBe(adLine("start"));
    expect(sessionAdLine("", undefined, first, sessionContent.adsNote)).toBe("");
  });

  it("a one-video session (scheduled from the card) shows just its name, no \"video 1 of 1\"", () => {
    expect(sessionContent.context("Hips", 1, 1)).toBe("Hips");
    expect(sessionContent.context("Hips", 2, 3, "Warm-up")).toBe("2 of 3 · Warm-up");
    // A video with no title yet: the workout's name.
    expect(sessionContent.context("Hips", 2, 3)).toBe("2 of 3 · Hips");
  });

  it("L15: a one-video workout named after its video repeats nothing (YouTube shows the title above)", () => {
    expect(sessionContent.context("20 Min Yoga", 1, 1, "20 Min Yoga")).toBe("");
    // A second workout of the same video gets " 2" after its name.
    expect(sessionContent.context("20 min yoga 2", 1, 1, "20 Min Yoga")).toBe("");
    expect(sessionContent.context("Morning hips", 1, 1, "20 Min Yoga")).toBe("Morning hips");
  });

  it("rounds minutes, at least one", () => {
    expect(sessionMinutes(2100)).toBe(35);
    expect(sessionMinutes(10)).toBe(1);
  });
});
