import { describe, expect, it } from "vitest";
import {
  addPlaylist,
  addWorkoutOnDay,
  canRemove,
  libraryItems,
  removeFromLibrary,
  removePlaylist,
  useAll,
  workoutName,
} from "./library";
import { addSources, createSession, emptyWeek, readWeek, removeOccurrence, scheduleVideoFacts } from "./model";
import type { VideoFacts } from "./types";

const T1 = new Date("2026-12-01T10:00:00Z");
const T2 = new Date("2026-12-02T10:00:00Z");
const T3 = new Date("2026-12-03T10:00:00Z");
const video = (id: string, title = `Video ${id}`): VideoFacts => ({
  videoId: id.padEnd(11, "x"),
  title,
  channel: "Teacher",
  durationSeconds: 600,
  thumbnailUrl: "",
});
const W = video("w", "Warm-up");
const M = video("m", "Main");
const C = video("c", "Cool-down");
const S = video("s", "Single");
const ids = { session: "s1", occurrence: "o1" };

describe("the Library", () => {
  it("shows an imported playlist as one item, in playlist order, next to single videos, newest first", () => {
    const single = addSources(emptyWeek(), [S], T1).week;
    const week = addPlaylist(single, "PL1", "Saturday flow", [W, M, C], T2).week;
    const items = libraryItems(week);
    expect(items.map((i) => i.kind)).toEqual(["playlist", "video"]);
    const first = items[0];
    expect(first.kind === "playlist" && first.playlist.title).toBe("Saturday flow");
    expect(first.kind === "playlist" && first.sources.map((s) => s.title)).toEqual(["Warm-up", "Main", "Cool-down"]);
  });

  it("keeps a video in the Library when it is in a workout (Unscheduled is folded in)", () => {
    const week = createSession(addSources(emptyWeek(), [S], T1).week, [S], "", "s1", T2).week;
    expect(libraryItems(week).map((i) => i.kind === "video" && i.source.title)).toEqual(["Single"]);
    // In a workout: it cannot be removed until it leaves the workout.
    expect(canRemove(week, S.videoId)).toBe(false);
    expect(removeFromLibrary(week, S.videoId)).toBe(week);
  });

  it("importing the same playlist again adds only its new videos, at the end", () => {
    const once = addPlaylist(emptyWeek(), "PL1", "Flow", [W, M], T1).week;
    const twice = addPlaylist(once, "PL1", "Renamed", [M, C], T3);
    expect(twice.week.playlists.PL1).toEqual({ id: "PL1", title: "Flow", videoIds: [W.videoId, M.videoId, C.videoId], addedAt: T1.toISOString() });
    expect(twice.added).toEqual([C.videoId]);
  });

  it("removes a video from its playlist, and an emptied playlist goes", () => {
    let week = addPlaylist(emptyWeek(), "PL1", "Flow", [W], T1).week;
    week = removeFromLibrary(week, W.videoId);
    expect(week.sources).toEqual({});
    expect(week.playlists).toEqual({});
  });

  it("removing a playlist keeps its videos that a workout uses, as single videos", () => {
    let week = addPlaylist(emptyWeek(), "PL1", "Flow", [W, M], T1).week;
    week = createSession(week, [M], "", "s1", T2).week;
    week = removePlaylist(week, "PL1");
    expect(Object.keys(week.sources)).toEqual([M.videoId]);
    expect(libraryItems(week).map((i) => i.kind)).toEqual(["video"]);
  });

  it("removing a playlist keeps a video that was saved on its own before the import (QA L02)", () => {
    let week = addSources(emptyWeek(), [M], T1).week;
    week = addPlaylist(week, "PL1", "Flow", [W, M, C], T2).week;
    // While the playlist is there, the video sits inside it.
    expect(libraryItems(week).map((i) => i.kind)).toEqual(["playlist"]);
    week = removePlaylist(week, "PL1");
    expect(Object.keys(week.sources)).toEqual([M.videoId]);
    expect(libraryItems(week).map((i) => i.kind === "video" && i.source.title)).toEqual(["Main"]);
  });

  it("reads saved playlists back, and an older save with none", () => {
    const week = addPlaylist(emptyWeek(), "PL1", "Flow", [W, M], T1).week;
    expect(readWeek(JSON.parse(JSON.stringify(week))).playlists.PL1.videoIds).toEqual([W.videoId, M.videoId]);
    const old = { ...JSON.parse(JSON.stringify(week)) } as Record<string, unknown>;
    delete old.playlists;
    expect(readWeek(old).playlists).toEqual({});
  });
});

describe("+ Add workout on a day", () => {
  it("makes one workout of picked videos, in order, named after their playlist, on that day", () => {
    const week = addPlaylist(emptyWeek(), "PL1", "Saturday flow", [W, M, C], T1).week;
    const out = addWorkoutOnDay(week, [W.videoId, M.videoId, C.videoId], "2026-12-05", ids, T2);
    expect(out.session).toMatchObject({ name: "Saturday flow", sourceIds: [W.videoId, M.videoId, C.videoId] });
    expect(out.occurrence).toEqual({ id: "o1", sessionId: "s1", date: "2026-12-05" });
    // The videos stay in the Library.
    expect(libraryItems(out.week)).toHaveLength(1);
  });

  it("one picked video reuses its one-video workout, and the same day gives back its entry", () => {
    const week = addSources(emptyWeek(), [S], T1).week;
    const first = addWorkoutOnDay(week, [S.videoId], "2026-12-05", ids, T2);
    const again = addWorkoutOnDay(first.week, [S.videoId], "2026-12-05", { session: "s2", occurrence: "o2" }, T3);
    expect(Object.keys(again.week.sessions)).toEqual(["s1"]);
    expect(again.week.occurrences).toHaveLength(1);
    expect(again.occurrence?.id).toBe("o1");
  });

  it("the same videos in the same order on the same day give back that workout, not a second one (QA L01)", () => {
    const week = addPlaylist(emptyWeek(), "PL1", "Flow", [W, M, C], T1).week;
    const first = addWorkoutOnDay(week, [M.videoId, C.videoId], "2026-12-04", ids, T2);
    const again = addWorkoutOnDay(first.week, [M.videoId, C.videoId], "2026-12-04", { session: "s2", occurrence: "o2" }, T3);
    expect(again.week).toBe(first.week);
    expect(again.occurrence?.id).toBe("o1");
    expect(again.session?.id).toBe("s1");
    // Another order is a new workout; another day is the same workout on one more day.
    const otherOrder = addWorkoutOnDay(first.week, [C.videoId, M.videoId], "2026-12-04", { session: "s3", occurrence: "o3" }, T3);
    expect(Object.keys(otherOrder.week.sessions)).toEqual(["s1", "s3"]);
    const otherDay = addWorkoutOnDay(first.week, [M.videoId, C.videoId], "2026-12-05", { session: "s4", occurrence: "o4" }, T3);
    expect(otherDay.week.occurrences.map((o) => o.date)).toEqual(["2026-12-04", "2026-12-05"]);
    expect(otherDay.session?.id).toBe("s1");
  });

  it("a playlist put on Saturday and then Sunday is one workout on two days (no \"Morning Yoga 2\")", () => {
    const week = addPlaylist(emptyWeek(), "PL1", "Morning Yoga", [W, M, C], T1).week;
    const all = [W.videoId, M.videoId, C.videoId];
    const sat = addWorkoutOnDay(week, all, "2026-12-05", ids, T2);
    const sun = addWorkoutOnDay(sat.week, all, "2026-12-06", { session: "s2", occurrence: "o2" }, T3);
    expect(Object.values(sun.week.sessions).map((x) => x.name)).toEqual(["Morning Yoga"]);
    expect(sun.week.occurrences.map((o) => [o.sessionId, o.date])).toEqual([["s1", "2026-12-05"], ["s1", "2026-12-06"]]);
    // Taking Saturday off leaves Sunday and the Library as they were.
    expect(libraryItems(sun.week)).toHaveLength(1);
  });

  it("a whole playlist scheduled twice on one day stays one workout (QA L01)", () => {
    const week = addPlaylist(emptyWeek(), "PL1", "Flow", [W, M, C], T1).week;
    const all = [W.videoId, M.videoId, C.videoId];
    const first = addWorkoutOnDay(week, all, "2026-12-06", ids, T2);
    const again = addWorkoutOnDay(first.week, all, "2026-12-06", { session: "s2", occurrence: "o2" }, T3);
    expect(Object.keys(again.week.sessions)).toEqual(["s1"]);
    expect(again.week.occurrences).toHaveLength(1);
  });

  it("picks from several places start as the first title + more, and nothing picked changes nothing", () => {
    const week = addPlaylist(addSources(emptyWeek(), [S], T1).week, "PL1", "Flow", [W, M], T1).week;
    expect(workoutName(week, [W.videoId, S.videoId])).toBe("Warm-up + 1 more");
    expect(workoutName(week, [M.videoId, W.videoId])).toBe("Flow");
    expect(addWorkoutOnDay(week, [], "2026-12-05", ids, T2).week).toBe(week);
    expect(addWorkoutOnDay(week, [W.videoId, M.videoId], "Saturday", ids, T2).occurrence).toBeNull();
  });

  it("Use all adds a playlist's videos in playlist order after the ones ticked, and again takes them out", () => {
    const week = addPlaylist(emptyWeek(), "PL1", "Flow", [W, M, C], T1).week;
    const p = week.playlists.PL1;
    expect(useAll([S.videoId, M.videoId], p)).toEqual([S.videoId, M.videoId, W.videoId, C.videoId]);
    expect(useAll([W.videoId, M.videoId, C.videoId, S.videoId], p)).toEqual([S.videoId]);
  });
});

describe("Import into the Library (issue #97)", () => {
  it("keeps a playlist's picked videos in YouTube's order, whatever order they were picked in, across imports", () => {
    const order = [W, M, C].map((v) => v.videoId);
    const first = addPlaylist(emptyWeek(), "PL1", "Morning Yoga", [C, W], T1, order).week;
    expect(first.playlists.PL1.videoIds).toEqual([W.videoId, C.videoId]);
    const again = addPlaylist(first, "PL1", "Morning Yoga", [M], T2, order).week;
    expect(again.playlists.PL1.videoIds).toEqual(order);
    expect(again.occurrences).toEqual([]);
  });

  it("shows links pasted together in the order pasted, also after storage sorted the saved keys", () => {
    // "zz…" pasted before "aa…": chrome.storage gives sources back keyed in sorted order (aa first).
    const Z = video("zz", "Pasted first");
    const A = video("aa", "Pasted second");
    const saved = addSources(emptyWeek(), [Z, A], T1).week;
    const sorted = { ...saved, sources: { [A.videoId]: saved.sources[A.videoId], [Z.videoId]: saved.sources[Z.videoId] } };
    const titles = libraryItems(sorted).map((i) => (i.kind === "video" ? i.source.title : ""));
    expect(titles).toEqual(["Pasted first", "Pasted second"]);
  });
});

describe("one clear path from Library to Start (issue 118)", () => {
  it("names a new workout: one video its title, a playlist its name, hand-picked the first title + N more", () => {
    const week = addPlaylist(addSources(emptyWeek(), [S, C], T1).week, "PL1", "Flow", [W, M], T1).week;
    expect(workoutName(week, [S.videoId])).toBe("Single");
    expect(workoutName(week, [W.videoId, M.videoId])).toBe("Flow");
    expect(workoutName(week, [C.videoId, W.videoId, S.videoId])).toBe("Cool-down + 2 more");
    expect(workoutName(week, [])).toBe("");
  });

  it("an import never makes a workout or puts anything on a day", () => {
    const start = emptyWeek();
    const one = addSources(start, [S], T1).week;
    const list = addPlaylist(one, "PL1", "Flow", [W, M, C], T2).week;
    for (const w of [one, list]) {
      expect(w.sessions).toEqual({});
      expect(w.occurrences).toEqual([]);
    }
    expect(Object.keys(list.sources)).toHaveLength(4);
  });

  it("Schedule on a video gives one card on that day, named after the video, even next to an old 'New workout 3'", () => {
    let week = addSources(emptyWeek(), [S], T1).week;
    week = createSession(week, [S], "New workout 3", "old", T1).week;
    const out = scheduleVideoFacts(week, S, "2026-12-05", ids, T2);
    expect(out.week.occurrences).toHaveLength(1);
    // The old one-video workout is reused (no duplicate record), and the card shows the video's title.
    expect(out.occurrence?.sessionId).toBe("old");
    // A one-video workout the user named is theirs: Schedule makes the video its own workout instead.
    let named = createSession(addSources(emptyWeek(), [S], T1).week, [S], "Morning flow", "mine", T1).week;
    named = scheduleVideoFacts(named, S, "2026-12-05", ids, T2).week;
    const placed = named.sessions[named.occurrences[0].sessionId];
    expect(placed.name).toBe("Single");
    expect(named.sessions.mine.name).toBe("Morning flow");
  });

  it("Remove from calendar takes off only that day's entry: the workout and the video stay in the Library", () => {
    const week = addSources(emptyWeek(), [S], T1).week;
    const placed = scheduleVideoFacts(week, S, "2026-12-05", ids, T2).week;
    const out = removeOccurrence(placed, "o1");
    expect(out.week.occurrences).toEqual([]);
    expect(out.week.sessions.s1).toBeDefined();
    expect(libraryItems(out.week).map((i) => (i.kind === "video" ? i.source.videoId : i.playlist.id))).toEqual([S.videoId]);
  });
});
