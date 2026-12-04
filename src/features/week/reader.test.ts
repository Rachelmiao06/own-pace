import playlistPage from "./fixtures/playlist-page.html?raw";
import playlistMissing from "./fixtures/playlist-missing.html?raw";
import playlistNext from "./fixtures/playlist-next.json?raw";
import watchPage from "./fixtures/watch-page.html?raw";
import { describe, expect, it, vi } from "vitest";
import { weekMessages, weekSettings, weekText } from "./content";
import { listenForWeekReads, readPlaylist, readRequest, readVideo, type Fetcher } from "./reader";

const fixtures: Record<string, string> = { "playlist-page.html": playlistPage, "playlist-missing.html": playlistMissing, "playlist-next.json": playlistNext, "watch-page.html": watchPage };
const fixture = (name: string): string => fixtures[name];

const LIST = "PLui6Eyny-UzzFckMa9jGU0HixjaQXhlpN";

describe("readPlaylist", () => {
  it("reads the page, then the next page, and stops on an empty answer", async () => {
    const calls: string[] = [];
    const get: Fetcher = async (url, init) => {
      calls.push(init?.method ?? "GET");
      if (url.includes("/playlist?")) return fixture("playlist-page.html");
      return calls.length === 2 ? fixture("playlist-next.json") : '{"responseContext":{}}';
    };
    const answer = await readPlaylist(LIST, get);
    if (!answer.ok || answer.kind !== "playlist") throw new Error(JSON.stringify(answer));
    expect(answer.title).toBe("REIMAGINE Yoga Playlist with Unicef");
    expect(calls).toEqual(["GET", "POST", "POST"]);
    const ids = answer.videos.map((v) => v.videoId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(answer.truncated).toBe(false);
  });

  it("keeps what it read when a next page fails", async () => {
    const get: Fetcher = async (url) => {
      if (url.includes("/playlist?")) return fixture("playlist-page.html");
      throw new Error("offline");
    };
    const answer = await readPlaylist(LIST, get);
    expect(answer).toMatchObject({ ok: true, kind: "playlist", truncated: true });
  });

  it("stops at the most videos it reads", async () => {
    const max = weekSettings.maxPlaylistVideos;
    weekSettings.maxPlaylistVideos = 5;
    try {
      const get: Fetcher = async (url) => (url.includes("/playlist?") ? fixture("playlist-page.html") : fixture("playlist-next.json"));
      const answer = await readPlaylist(LIST, get);
      expect(answer).toMatchObject({ ok: true, truncated: true });
      if (answer.ok && answer.kind === "playlist") expect(answer.videos).toHaveLength(5);
    } finally {
      weekSettings.maxPlaylistVideos = max;
    }
  });

  it("gives the fallback for a missing playlist, a mix, or a failed read", async () => {
    // The words fit a wrong or private link (QA L08).
    expect(weekText.playlistUnreadable).toBe("Couldn't read this playlist. Check the link, or make the playlist public or unlisted.");
    const fallback = { ok: false, problem: weekText.playlistUnreadable, fallback: true };
    expect(await readPlaylist(LIST, async () => fixture("playlist-missing.html"))).toEqual(fallback);
    expect(await readPlaylist(LIST, () => Promise.reject(new Error("x")))).toEqual(fallback);
    const never = vi.fn<Fetcher>();
    expect(await readPlaylist("RDBPobdbmzY9o", never)).toEqual(fallback);
    expect(never).not.toHaveBeenCalled();
  });
});

describe("readVideo", () => {
  it("reads one video from its watch page", async () => {
    expect(await readVideo("BPobdbmzY9o", async () => fixture("watch-page.html"))).toMatchObject({
      ok: true,
      kind: "video",
      video: { title: "Total Body Yoga - 20-Minute Deep Core Yoga", durationSeconds: 1263 },
    });
  });

  it("says plainly when it cannot", async () => {
    expect(await readVideo("BPobdbmzY9o", () => Promise.reject(new Error("x")))).toEqual({ ok: false, problem: weekText.videoUnreadable });
    expect(await readVideo("zzzzzzzzzzz", async () => fixture("watch-page.html"))).toEqual({ ok: false, problem: weekText.videoUnreadable });
  });
});

describe("messages", () => {
  it("accepts only well-formed read requests", () => {
    expect(readRequest({ type: weekMessages.read, kind: "video", videoId: "x" })).not.toBeNull();
    expect(readRequest({ type: weekMessages.read, kind: "playlist", listId: "PL1" })).not.toBeNull();
    expect(readRequest({ type: weekMessages.read, kind: "video" })).toBeNull();
    expect(readRequest({ type: "unrush:popup" })).toBeNull();
    expect(readRequest(null)).toBeNull();
  });

  it("answers a read request and keeps the reply open; ignores other messages", async () => {
    let listener: Parameters<Parameters<typeof listenForWeekReads>[0]["runtime"]["onMessage"]["addListener"]>[0] = () => {};
    listenForWeekReads({ runtime: { onMessage: { addListener: (l) => (listener = l) } } }, async () => fixture("watch-page.html"));
    const reply = vi.fn();
    expect(listener({ type: "other" }, {}, reply)).toBeUndefined();
    expect(listener({ type: weekMessages.read, kind: "video", videoId: "BPobdbmzY9o" }, {}, reply)).toBe(true);
    await vi.waitFor(() => expect(reply).toHaveBeenCalledWith(expect.objectContaining({ ok: true, kind: "video" })));
  });
});
