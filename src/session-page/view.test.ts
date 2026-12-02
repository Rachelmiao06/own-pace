import { describe, expect, it } from "vitest";
import { addVideos, createSession, updateItem } from "../features/session/model";
import { hasChanges, newSessionId, savedLabel } from "./view";

describe("session page helpers", () => {
  it("labels saved sessions with their video count", () => {
    const s = createSession("s", new Date(0), "Hips");
    expect(savedLabel(s)).toBe("Hips (0 videos)");
    expect(savedLabel(addVideos(s, ["aaaaaaaaaaa"]))).toBe("Hips (1 video)");
    expect(savedLabel({ ...s, name: "  " })).toBe("My session (0 videos)");
  });

  it("makes a short id without dashes", () => {
    expect(newSessionId(() => "1234abcd-5678-90ef-aaaa-bbbbccccdddd")).toBe("1234abcd5678");
  });

  it("detects edits but not a new updatedAt", () => {
    const saved = addVideos(createSession("s", new Date(0), "Hips"), ["aaaaaaaaaaa"]);
    expect(hasChanges(saved, { ...saved, updatedAt: "2030-01-01T00:00:00.000Z" })).toBe(false);
    expect(hasChanges(saved, updateItem(saved, 0, { mode: "flow" }))).toBe(true);
    expect(hasChanges(null, createSession("n", new Date(0)))).toBe(false);
    expect(hasChanges(null, addVideos(createSession("n", new Date(0)), ["aaaaaaaaaaa"]))).toBe(true);
  });
});
