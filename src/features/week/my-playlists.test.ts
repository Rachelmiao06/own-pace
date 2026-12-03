// Browse my playlists (issue #97): reading youtube.com/feed/playlists through a YouTube tab, signed in or out.
import signedOut from "./fixtures/my-playlists-signed-out.html?raw";
import signedIn from "./fixtures/my-playlists-signed-in.html?raw";
import { describe, expect, it, vi } from "vitest";
import { weekMessages, weekSettings, weekText } from "./content";
import { readMyPlaylists, readPlaylist, readRequest, type Fetcher } from "./reader";
import { parseMyPlaylists, videoCount } from "./youtube-page";

describe("parseMyPlaylists", () => {
  it("says signed out on the real signed-out page", () => {
    expect(parseMyPlaylists(signedOut)).toEqual({ ok: true, signedIn: false });
  });

  it("lists the signed-in user's playlists once each, in page order, with counts and covers", () => {
    const page = parseMyPlaylists(signedIn);
    if (!page.ok || !page.signedIn) throw new Error(JSON.stringify(page));
    expect(page.playlists).toEqual([
      { listId: "LL", title: "Liked videos", count: 42, thumbnailUrl: "https://i.ytimg.com/vi/k2Aw9vZm_0E/hqdefault.jpg" },
      { listId: "WL", title: "Watch later", count: 7, thumbnailUrl: "https://i.ytimg.com/vi/k2Aw9vZm_0E/hqdefault.jpg" },
      { listId: "PLxMorningYoga000000000000000000000", title: "Morning Yoga", count: 3, thumbnailUrl: "https://i.ytimg.com/vi/k2Aw9vZm_0E/hqdefault.jpg" },
      { listId: "PLxOlderShape0000000000000000000000", title: "Stretch breaks", count: 1, thumbnailUrl: "https://i.ytimg.com/vi/CRKmB-78elI/hqdefault.jpg" },
    ]);
  });

  it("signed in with no playlists is an empty list; a page it cannot place is unreadable", () => {
    expect(parseMyPlaylists('"LOGGED_IN":true var ytInitialData = {"contents":{}};')).toEqual({ ok: true, signedIn: true, playlists: [] });
    expect(parseMyPlaylists("<html>nothing here</html>")).toEqual({ ok: false, reason: "unreadable" });
  });

  it("reads counts in YouTube's words", () => {
    expect(videoCount("12 videos")).toBe(12);
    expect(videoCount("1 video")).toBe(1);
    expect(videoCount("1,204 videos")).toBe(1204);
    expect(videoCount("No videos")).toBe(0);
    expect(videoCount("Updated today")).toBeNull();
  });
});

describe("readMyPlaylists", () => {
  it("fetches the playlists page and answers signed in or out", async () => {
    const urls: string[] = [];
    const answer = await readMyPlaylists(async (url) => (urls.push(url), signedOut));
    expect(urls).toEqual([weekSettings.myPlaylistsUrl]);
    expect(answer).toEqual({ ok: true, kind: "myPlaylists", signedIn: false, playlists: [] });
    const inAnswer = await readMyPlaylists(async () => signedIn);
    expect(inAnswer).toMatchObject({ ok: true, kind: "myPlaylists", signedIn: true });
  });

  it("gives a problem to retry when the page fails or cannot be read", async () => {
    const problem = { ok: false, problem: weekText.myPlaylistsUnreadable };
    expect(await readMyPlaylists(() => Promise.reject(new Error("offline")))).toEqual(problem);
    expect(await readMyPlaylists(async () => "<html></html>")).toEqual(problem);
  });

  it("is a read request the YouTube tab answers", () => {
    expect(readRequest({ type: weekMessages.read, kind: "myPlaylists" })).toEqual({ type: weekMessages.read, kind: "myPlaylists" });
  });
});

describe("Watch later and Liked videos", () => {
  it("are tried (their owner's browser can read them); a mix is still never fetched", async () => {
    const get = vi.fn<Fetcher>(async () => "<html></html>");
    await readPlaylist("WL", get);
    await readPlaylist("LL", get);
    expect(get).toHaveBeenCalledTimes(2);
    expect(await readPlaylist("RDxyz", get)).toMatchObject({ ok: false, fallback: true });
    expect(get).toHaveBeenCalledTimes(2);
  });
});
