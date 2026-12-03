import { describe, expect, it } from "vitest";
import { readClassFragment, resumeRun } from "../classes";
import { createSession, emptyWeek } from "./model";
import { nextInSession, placeNow, sessionAsClass, startSessionUrl } from "./run";
import type { VideoFacts } from "./types";

const NOW = new Date("2026-12-03T10:00:00Z");
const v = (id: string): VideoFacts => ({ videoId: id.padEnd(11, "x"), title: `Video ${id}`, channel: "T", durationSeconds: 600, thumbnailUrl: "" });
const [A, B, C] = [v("a"), v("b"), v("c")];
const week = createSession(emptyWeek(), [A, B, C], "Tuesday mobility", "s1", NOW).week;

describe("a session as a class run", () => {
  it("shows the session to the classes machinery: same id, videos in order, no rest", () => {
    const cls = sessionAsClass(week, "s1")!;
    expect(cls).toMatchObject({ id: "s1", name: "Tuesday mobility", restSeconds: 0 });
    expect(cls.items.map((i) => i.videoId)).toEqual([A.videoId, B.videoId, C.videoId]);
    expect(sessionAsClass(week, "gone")).toBeNull();
  });

  it("starts at the first video with the run in the address fragment, which resumeRun reads back", async () => {
    const start = startSessionUrl(week, "s1")!;
    expect(start.url).toBe(`https://www.youtube.com/watch?v=${A.videoId}#unrush-class=s1&i=0`);
    expect(readClassFragment(start.url)).toEqual({ classId: "s1", index: 0 });
    const resumed = await resumeRun(start.url, async (id) => sessionAsClass(week, id));
    expect(resumed).toMatchObject({ run: { classId: "s1", index: 0 }, from: "address" });
  });

  it("goes to the next video, and ends after the last", () => {
    const cls = sessionAsClass(week, "s1")!;
    expect(nextInSession(cls, { classId: "s1", index: 0 }, A.videoId)).toEqual({
      run: { classId: "s1", index: 1 },
      url: `https://www.youtube.com/watch?v=${B.videoId}#unrush-class=s1&i=1`,
      title: "Video b",
    });
    expect(nextInSession(cls, { classId: "s1", index: 2 }, C.videoId)).toBeNull();
  });

  it("follows a reorder made during the session from the next video on", () => {
    // Playing A (place 0). On the page the order becomes C, A, B: after A comes B.
    const reordered = { ...week, sessions: { s1: { ...week.sessions.s1, sourceIds: [C.videoId, A.videoId, B.videoId] } } };
    const cls = sessionAsClass(reordered, "s1")!;
    expect(placeNow(cls, { classId: "s1", index: 0 }, A.videoId)).toBe(1);
    expect(nextInSession(cls, { classId: "s1", index: 0 }, A.videoId)?.run).toEqual({ classId: "s1", index: 2 });
  });

  it("has no start for an empty session", () => {
    const empty = { ...week, sessions: { s2: { id: "s2", name: "x", sourceIds: [], updatedAt: "" } } };
    expect(startSessionUrl(empty, "s2")).toBeNull();
  });
});
