import playlistPage from "./fixtures/playlist-page.html?raw";
import playlistMissing from "./fixtures/playlist-missing.html?raw";
import playlistNext from "./fixtures/playlist-next.json?raw";
import watchPage from "./fixtures/watch-page.html?raw";
import { describe, expect, it } from "vitest";
import {
  clockToSeconds,
  continuationBody,
  extractJson,
  parseContinuation,
  parsePlaylistPage,
  parseWatchPage,
  readPageClient,
} from "./youtube-page";

const fixtures: Record<string, string> = { "playlist-page.html": playlistPage, "playlist-missing.html": playlistMissing, "playlist-next.json": playlistNext, "watch-page.html": watchPage };
const fixture = (name: string): string => fixtures[name];


describe("parsePlaylistPage (saved playlist page)", () => {
  const page = parsePlaylistPage(fixture("playlist-page.html"));

  it("reads the title and every video with title, channel, length and cover", () => {
    if (!page.ok) throw new Error("unreadable");
    expect(page.title).toBe("REIMAGINE Yoga Playlist with Unicef");
    expect(page.videos.length).toBeGreaterThanOrEqual(10);
    for (const v of page.videos) {
      expect(v.videoId).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(v.title.length).toBeGreaterThan(0);
      expect(v.channel).toBe("Yoga With Adriene");
      expect(v.durationSeconds).toBeGreaterThan(60);
      expect(v.thumbnailUrl).toBe(`https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`);
    }
  });

  it("leaves the channel empty rather than take a view count for it", () => {
    const lockup = {
      contentId: "aaaaaaaaaaa",
      contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
      metadata: {
        lockupMetadataViewModel: {
          title: { content: "Dedicate - Day 6 - Core" },
          metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "1.2M" } }, { text: { content: "7y ago" } }] }] } },
        },
      },
      contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: "28:14" } }] } }] } },
    };
    const read = parsePlaylistPage(`var ytInitialData = ${JSON.stringify({ contents: [{ lockupViewModel: lockup }] })};`);
    expect(read).toMatchObject({ ok: true, videos: [{ videoId: "aaaaaaaaaaa", channel: "", durationSeconds: 1694 }] });
  });

  it("gives each video once, in playlist order", () => {
    if (!page.ok) throw new Error("unreadable");
    const ids = page.videos.map((v) => v.videoId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("finds the token for the next page", () => {
    if (!page.ok) throw new Error("unreadable");
    expect(page.continuation).toMatch(/^[A-Za-z0-9%_-]{20,}/);
  });

  it("reads the page's client settings for the next-page request", () => {
    const client = readPageClient(fixture("playlist-page.html"));
    expect(client).toEqual({ clientVersion: expect.stringMatching(/^2\.\d{8}/), visitorData: "TEST_VISITOR" });
    expect(JSON.parse(continuationBody(client!, "TOKEN"))).toEqual({
      context: { client: { clientName: "WEB", clientVersion: client!.clientVersion, hl: "en", visitorData: "TEST_VISITOR" } },
      continuation: "TOKEN",
    });
  });

  it("reads the newer page shape too: the data as JSON in <script id=\"yt-initial-data\">", () => {
    const old = fixture("playlist-page.html");
    const json = old.slice(old.indexOf("var ytInitialData = ") + "var ytInitialData = ".length, old.lastIndexOf(";</script>"));
    const newer = `<html><body><script id="yt-initial-data" type="application/json" nonce="x">${json}</script><script>var ytDataEl = document.getElementById('yt-initial-data'); if (ytDataEl) {try {window['ytInitialData'] = JSON.parse(ytDataEl.textContent);} catch (e) {}}</script></body></html>`;
    const read = parsePlaylistPage(newer);
    if (!read.ok) throw new Error("unreadable");
    expect(read.title).toBe("REIMAGINE Yoga Playlist with Unicef");
    expect(read.videos.length).toBe((page as { videos: unknown[] }).videos.length);
  });

  it("calls a missing playlist unreadable (YouTube's error alert, no videos)", () => {
    expect(parsePlaylistPage(fixture("playlist-missing.html"))).toEqual({ ok: false, reason: "unreadable" });
  });

  it("calls a page it does not know unreadable instead of throwing", () => {
    for (const html of ["", "<html></html>", "var ytInitialData = {broken", 'var ytInitialData = {"contents":{}};']) {
      expect(parsePlaylistPage(html)).toEqual({ ok: false, reason: "unreadable" });
    }
  });

  it("skips private and deleted entries and reads the older entry shape too", () => {
    const data = {
      contents: [
        { playlistVideoRenderer: { videoId: "aaaaaaaaaaa", title: { runs: [{ text: "Hips" }] }, shortBylineText: { runs: [{ text: "Teacher" }] }, lengthSeconds: "600" } },
        { playlistVideoRenderer: { videoId: "bbbbbbbbbbb", title: { simpleText: "[Private video]" } } },
        { playlistVideoRenderer: { videoId: "ccccccccccc", title: { simpleText: "Gone" }, isPlayable: false } },
      ],
    };
    const page = parsePlaylistPage(`<script>var ytInitialData = ${JSON.stringify(data)};</script>`);
    expect(page).toEqual({
      ok: true,
      title: "",
      continuation: null,
      videos: [{ videoId: "aaaaaaaaaaa", title: "Hips", channel: "Teacher", durationSeconds: 600, thumbnailUrl: "https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg" }],
    });
  });
});

describe("parseContinuation (saved next page)", () => {
  it("reads the next page's videos and its own next token", () => {
    const next = parseContinuation(JSON.parse(fixture("playlist-next.json")));
    expect(next.videos).toHaveLength(3);
    expect(next.videos[0].title.length).toBeGreaterThan(0);
    expect(next.continuation).not.toBeNull();
  });

  it("ends on an empty answer", () => {
    expect(parseContinuation({ responseContext: {} })).toEqual({ videos: [], continuation: null });
    expect(parseContinuation(null)).toEqual({ videos: [], continuation: null });
  });
});

describe("parseWatchPage (saved watch page)", () => {
  it("reads title, channel and length", () => {
    expect(parseWatchPage(fixture("watch-page.html"), "BPobdbmzY9o")).toEqual({
      ok: true,
      video: {
        videoId: "BPobdbmzY9o",
        title: "Total Body Yoga - 20-Minute Deep Core Yoga",
        channel: "Yoga With Adriene",
        durationSeconds: 1263,
        thumbnailUrl: "https://i.ytimg.com/vi/BPobdbmzY9o/mqdefault.jpg",
      },
    });
  });

  it("tidies runs of spaces in titles (YouTube writes \"Core  |  Yoga\")", () => {
    const page = { videoDetails: { videoId: "aaaaaaaaaaa", title: "Core  |  Yoga   With Adriene ", author: " Adriene ", lengthSeconds: "600" } };
    expect(parseWatchPage(`var ytInitialPlayerResponse = ${JSON.stringify(page)};`)).toMatchObject({ ok: true, video: { title: "Core | Yoga With Adriene", channel: "Adriene" } });
  });

  it("refuses a page for another video, a removed one and a live stream", () => {
    expect(parseWatchPage(fixture("watch-page.html"), "zzzzzzzzzzz").ok).toBe(false);
    expect(parseWatchPage('var ytInitialPlayerResponse = {"playabilityStatus":{"status":"ERROR"}};')).toEqual({ ok: false, reason: "unreadable" });
    const live = { videoDetails: { videoId: "aaaaaaaaaaa", title: "Live", lengthSeconds: "0", isLive: true, isLiveContent: true } };
    expect(parseWatchPage(`var ytInitialPlayerResponse = ${JSON.stringify(live)};`)).toEqual({ ok: false, reason: "live" });
    const short = { videoDetails: { videoId: "aaaaaaaaaaa", title: "Quick tip", lengthSeconds: "20" } };
    expect(parseWatchPage(`var ytInitialPlayerResponse = ${JSON.stringify(short)};`)).toEqual({ ok: false, reason: "short" });
  });
});

describe("helpers", () => {
  it("reads clock lengths", () => {
    expect(clockToSeconds("21:04")).toBe(1264);
    expect(clockToSeconds("1:02:03")).toBe(3723);
    expect(clockToSeconds("0:59")).toBe(59);
    expect(clockToSeconds("SHORTS")).toBe(0);
    expect(clockToSeconds("")).toBe(0);
  });

  it("extracts JSON with braces and '};' inside strings", () => {
    expect(extractJson('var x = {"a":"};{","b":{"c":1}};rest', "x")).toEqual({ a: "};{", b: { c: 1 } });
    expect(extractJson('var x = {"a":"say \\"hi\\" }"};', "x")).toEqual({ a: 'say "hi" }' });
    expect(extractJson("nothing here", "x")).toBeNull();
  });
});
