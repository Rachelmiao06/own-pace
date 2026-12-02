import { describe, expect, it } from "vitest";
import type { Session } from "../../shared/types";
import { DEFAULT_REST } from "./content";
import { addVideos, createItem, createSession, itemLabel, moveItem, removeItem, updateItem } from "./model";

const now = new Date("2026-12-02T10:00:00Z");
const withThree = (): Session => addVideos(createSession("s1", now), ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"]);
const ids = (s: Session): string[] => s.items.map((i) => i.videoId);

describe("session model", () => {
  it("creates items with the default pace and rest", () => {
    expect(createItem("aaaaaaaaaaa")).toEqual({
      videoId: "aaaaaaaaaaa",
      title: "",
      settings: { mode: "wait", speed: 1, skippedStarts: [] },
      restAfter: DEFAULT_REST,
    });
  });

  it("moves items up and down and ignores moves off the ends", () => {
    const s = withThree();
    expect(ids(moveItem(s, 1, -1))).toEqual(["bbbbbbbbbbb", "aaaaaaaaaaa", "ccccccccccc"]);
    expect(ids(moveItem(s, 1, 1))).toEqual(["aaaaaaaaaaa", "ccccccccccc", "bbbbbbbbbbb"]);
    expect(moveItem(s, 0, -1)).toBe(s);
    expect(moveItem(s, 2, 1)).toBe(s);
    expect(moveItem(s, 7, 1)).toBe(s);
    // The original is untouched.
    expect(ids(s)).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"]);
  });

  it("removes an item", () => {
    expect(ids(removeItem(withThree(), 0))).toEqual(["bbbbbbbbbbb", "ccccccccccc"]);
    expect(ids(removeItem(withThree(), 5))).toHaveLength(3);
  });

  it("updates pace, speed and rest, and ignores values that are not offered", () => {
    let s = updateItem(withThree(), 1, { mode: "flow", speed: 0.75, restAfter: 60 });
    expect(s.items[1].settings).toEqual({ mode: "flow", speed: 0.75, skippedStarts: [] });
    expect(s.items[1].restAfter).toBe(60);
    s = updateItem(s, 1, { speed: 2 as never, restAfter: 45, mode: "fast" as never });
    expect(s.items[1].settings.speed).toBe(0.75);
    expect(s.items[1].settings.mode).toBe("flow");
    expect(s.items[1].restAfter).toBe(60);
  });

  it("stores skipped starts sorted and without repeats", () => {
    const s = updateItem(withThree(), 0, { skippedStarts: [90, 30, 90, -1, Number.NaN] });
    expect(s.items[0].settings.skippedStarts).toEqual([30, 90]);
  });

  it("labels an item by title, else by video id", () => {
    expect(itemLabel(createItem("aaaaaaaaaaa"))).toBe("aaaaaaaaaaa");
    expect(itemLabel(createItem("aaaaaaaaaaa", "Morning flow"))).toBe("Morning flow");
  });
});
