// Finding the card's features: the one-time tip, the feedback after + (and −, a drop), the Undo time, and where a
// tooltip goes (it never covers the row being acted on).
import { describe, expect, it } from "vitest";
import { editContent, hintContent, tooltipContent, undoSettings } from "./content";
import { rowButtons, rowFeedback, skipTalkHint, type EditListView } from "./edit-view";
import { claimHint, dismissHint, hintFor, type HintStore } from "./hint-view";
import { undoMs } from "./moment-view";
import { tipIsStale, tipPosition } from "./tooltip";

/** A stand-in for chrome.storage.local that survives between "videos". */
function memoryStore(start?: unknown): HintStore & { value: unknown; writes: number } {
  const store = {
    value: start,
    writes: 0,
    get: async () => store.value,
    set: async (seen: true) => {
      store.value = seen;
      store.writes += 1;
    },
  };
  return store;
}

describe("one-time tip", () => {
  it("shows the first time a cut finishes, then never again on this browser", async () => {
    const store = memoryStore();
    expect(await claimHint(store, 12)).toBe(true);
    expect(store.value).toBe(true);
    // The next video, a reload, another tab: never again.
    expect(await claimHint(store, 8)).toBe(false);
    expect(await claimHint(store, 12)).toBe(false);
    expect(store.writes).toBe(1);
  });
  it("waits for a cut with moves: nothing to edit, nothing claimed", async () => {
    const store = memoryStore();
    expect(await claimHint(store, 0)).toBe(false);
    expect(store.writes).toBe(0);
    expect(await claimHint(store, 3)).toBe(true);
  });
  it("stays quiet once seen, and when storage cannot be read", async () => {
    expect(await claimHint(memoryStore(true), 5)).toBe(false);
    const broken: HintStore = { get: () => Promise.reject(new Error("no storage")), set: async () => {} };
    expect(await claimHint(broken, 5)).toBe(false);
  });
  it("still shows once when it cannot be remembered", async () => {
    const readOnly: HintStore = { get: async () => undefined, set: () => Promise.reject(new Error("full")) };
    expect(await claimHint(readOnly, 5)).toBe(true);
  });
  it("stays through a better cut of the same video, until ×; never on another video", async () => {
    const store = memoryStore();
    expect(await hintFor(store, "vid1", 6)).toBe(true);
    // A better cut rebuilds the card for the same video: the tip is still there.
    expect(await hintFor(store, "vid1", 9)).toBe(true);
    expect(await hintFor(store, "vid2", 9)).toBe(false);
    dismissHint();
    expect(await hintFor(store, "vid1", 9)).toBe(false);
    expect(store.writes).toBe(1);
  });
  it("says, in Edit moves, how to reorder and how to repeat a move", () => {
    expect(hintContent.text).toBe("Drag the handles to reorder moves. Use the copy icon to repeat a move.");
  });
});

describe("feedback after +", () => {
  const before = ["a", "b", "c"];
  const row = (id: string, removed = false) => ({ id, removed });
  it("finds the new copy right below its original", () => {
    expect(rowFeedback({ kind: "copy", id: "b" }, before, [row("a"), row("b"), row("b-copy"), row("c")])).toEqual({ id: "b-copy", kind: "added" });
  });
  it("finds the new copy wherever it landed", () => {
    expect(rowFeedback({ kind: "copy", id: "b" }, before, [row("a"), row("b"), row("c"), row("x")])).toEqual({ id: "x", kind: "added" });
  });
  it("shows nothing when no row was added", () => {
    expect(rowFeedback({ kind: "copy", id: "b" }, before, [row("a"), row("b"), row("c")])).toBeNull();
    expect(rowFeedback(null, before, [row("a"), row("z")])).toBeNull();
  });
  it("says Copy added with Undo for 4 s", () => {
    expect(undoMs({ type: "copy", id: "b" }, false)).toBe(4000);
    expect(undoSettings.copyMs).toBe(4000);
    expect(undoMs({ type: "skip", id: "b" }, false)).toBe(undoSettings.undoMs);
    expect(undoMs({ type: "move", id: "b", to: 0 }, true)).toBe(undoSettings.restartMs);
  });
});

describe("feedback after − and a drop", () => {
  it("draws the strike only once the row is skipped", () => {
    expect(rowFeedback({ kind: "skip", id: "b" }, ["a", "b"], [{ id: "a", removed: false }, { id: "b", removed: true }])).toEqual({ id: "b", kind: "skipped" });
    expect(rowFeedback({ kind: "skip", id: "b" }, ["a", "b"], [{ id: "a", removed: false }, { id: "b", removed: false }])).toBeNull();
  });
  it("settles the dropped row", () => {
    expect(rowFeedback({ kind: "move", id: "a" }, ["a", "b"], [{ id: "b", removed: false }, { id: "a", removed: false }])).toEqual({ id: "a", kind: "settled" });
    expect(rowFeedback({ kind: "move", id: "gone" }, ["a"], [{ id: "a", removed: false }])).toBeNull();
  });
});

describe("tooltips", () => {
  it("gives each row control short words, and its label starts with them", () => {
    const move = rowButtons({ removed: false, isCopy: false, name: "Plank" });
    expect(move.copy?.tip).toBe("Duplicate move");
    expect(move.minus.tip).toBe("Skip move");
    expect(move.minus.text).toBe("Skip");
    expect(move.copy?.label.startsWith(tooltipContent.plus)).toBe(true);
    expect(move.minus.label.startsWith(tooltipContent.skip)).toBe(true);
    expect(rowButtons({ removed: false, isCopy: true, name: "Plank" }).minus.tip).toBe("Remove this copy");
    const skipped = rowButtons({ removed: true, isCopy: false, name: "Plank" });
    expect(skipped.minus.tip).toBe("Play this move again");
    expect(skipped.minus.label.startsWith(tooltipContent.restore)).toBe(true);
  });
  const tip = { width: 120, height: 24 };
  const row = { left: 8, top: 200, right: 352, bottom: 244 };
  const plus = { left: 300, top: 208, right: 328, bottom: 236 };
  it("sits above the row it belongs to, so the row stays in view", () => {
    const at = tipPosition(plus, row, tip, 360, 6, 4);
    expect(at.side).toBe("above");
    expect(at.top + tip.height).toBeLessThanOrEqual(row.top);
  });
  it("goes below the row when there is no room above", () => {
    const top = { ...row, top: 10, bottom: 54 };
    const at = tipPosition({ ...plus, top: 18, bottom: 46 }, top, tip, 360, 6, 4);
    expect(at.side).toBe("below");
    expect(at.top).toBeGreaterThanOrEqual(top.bottom);
  });
  it("stays inside the card's sides", () => {
    expect(tipPosition({ left: 340, top: 208, right: 356, bottom: 236 }, row, tip, 360, 6, 4).left).toBe(360 - 4 - 120);
    expect(tipPosition({ left: 0, top: 208, right: 10, bottom: 236 }, row, tip, 360, 6, 4).left).toBe(4);
  });
  it("a timeline part's tooltip goes below the timeline, never up over the move's title (issue 128)", () => {
    const timeline = { left: 16, top: 140, right: 344, bottom: 160 };
    const at = tipPosition({ left: 100, top: 140, right: 140, bottom: 160 }, timeline, tip, 360, 6, 4, "below");
    expect(at.side).toBe("below");
    expect(at.top).toBeGreaterThanOrEqual(timeline.bottom);
  });
});

describe("stale tooltips (issue 128)", () => {
  const shown = { connected: true, visible: true, words: "Push-up to reach through", moveIndex: 3 };
  it("stays while the same control, words and move are on screen", () => {
    expect(tipIsStale(shown, { words: "Push-up to reach through", moveIndex: 3 })).toBe(false);
  });
  it("goes when the card moves on to another move", () => {
    expect(tipIsStale(shown, { words: "Push-up to reach through", moveIndex: 4 })).toBe(true);
  });
  it("goes when the control was redrawn away, hidden, or renamed", () => {
    expect(tipIsStale({ ...shown, connected: false }, { words: shown.words, moveIndex: 3 })).toBe(true);
    expect(tipIsStale({ ...shown, visible: false }, { words: shown.words, moveIndex: 3 })).toBe(true);
    expect(tipIsStale(shown, { words: "Squats", moveIndex: 3 })).toBe(true);
  });
});

describe("Skip intro and talk with nothing to skip", () => {
  const list = (tags: string[][]): EditListView => ({
    changed: false,
    note: "",
    rows: tags.map((t, i) => ({ id: String(i), index: i, name: `m${i}`, time: "0:00", removed: false, isCopy: false, speed: 1, tags: t, state: "todo", playIndex: i })),
  });

  it("says quietly that the video has no intro or talk when the switch is on and no row is talk", () => {
    expect(skipTalkHint(list([[], ["0.75×"], ["Copy"]]), true)).toBe("No intro or talk in this video");
  });

  it("keeps the usual hint when off, when there is talk, or before there is a list", () => {
    expect(skipTalkHint(list([[], []]), false)).toBe(editContent.skipTalkHint);
    expect(skipTalkHint(list([["Intro"], []]), true)).toBe(editContent.skipTalkHint);
    expect(skipTalkHint(list([[], ["Outro"]]), true)).toBe(editContent.skipTalkHint);
    expect(skipTalkHint(undefined, true)).toBe(editContent.skipTalkHint);
  });
});
