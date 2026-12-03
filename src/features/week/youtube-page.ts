// Reading YouTube's own pages: a playlist page, the next page of a playlist, and a watch page. Pure: text in,
// facts out, so it is tested on saved pages (fixtures/). No API key: these are the pages anyone's browser gets.
// YouTube changes its page shapes now and then; everything here looks for a few well-known names anywhere in the
// data instead of following one exact path, and an unexpected shape gives "unreadable", never an error.

import { weekSettings } from "./content";
import type { VideoFacts } from "./types";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** What a playlist page (or its next page) gives. */
export interface PlaylistPage {
  ok: true;
  title: string;
  videos: VideoFacts[];
  /** Token for the next page, or null when this was the last. */
  continuation: string | null;
}

/** Enough of the page's client settings to ask YouTube for the next page, like the page itself does. */
export interface PageClient {
  clientVersion: string;
  visitorData: string;
}

export type Unreadable = { ok: false; reason: "unreadable" };
const UNREADABLE: Unreadable = { ok: false, reason: "unreadable" };

/**
 * The JSON object assigned to `name` in a page's scripts (`var ytInitialData = {…};`). Reads to the matching
 * closing brace, minding strings, so a `};` inside a title cannot cut it short. null when absent or broken.
 */
export function extractJson(html: string, name: string, elementId?: string): unknown {
  // The usual forms first, so the name inside some other script cannot be taken for the assignment. Since
  // 2026-12-03 YouTube also serves (to some browsers) the data as JSON in its own element,
  // `<script id="yt-initial-data" type="application/json">{…}</script>`, which the page parses itself.
  const forms = [
    ...(elementId ? [`id="${elementId}"`] : []),
    `var ${name} = `,
    `window["${name}"] = `,
    `${name} = `,
  ];
  const found = forms.map((f) => ({ form: f, at: html.indexOf(f), len: f.length })).find((f) => f.at >= 0);
  if (!found) return null;
  const start = found.form.startsWith("id=") ? html.indexOf("{", html.indexOf(">", found.at)) : found.at + found.len;
  if (start < 0 || html[start] !== "{") return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (ch === "\\") i += 1;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Calls `visit` on every object inside `root`, depth first, in document order. */
function walk(root: unknown, visit: (key: string, value: Json) => void): void {
  const stack: [string, unknown][] = [["", root]];
  while (stack.length) {
    const [key, value] = stack.pop()!;
    if (Array.isArray(value)) {
      for (let i = value.length - 1; i >= 0; i -= 1) stack.push([key, value[i]]);
    } else if (isObj(value)) {
      visit(key, value);
      const entries = Object.entries(value);
      for (let i = entries.length - 1; i >= 0; i -= 1) stack.push(entries[i]);
    }
  }
}

/** "21:04" → 1264, "1:02:03" → 3723. Anything else → 0. */
export function clockToSeconds(text: string): number {
  const m = /^\s*(?:(\d+):)?(\d{1,2}):(\d{2})\s*$/.exec(text);
  if (!m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** One line, single spaces: YouTube titles often carry runs of spaces ("Core  |  Yoga With Adriene"). */
export const tidy = (t: string): string => t.replace(/\s+/g, " ").trim();

/** Text from YouTube's two text shapes: `{ simpleText }` or `{ runs: [{ text }] }` (or `{ content }`), tidied. */
function text(v: unknown): string {
  if (!isObj(v)) return "";
  if (typeof v.simpleText === "string") return tidy(v.simpleText);
  if (typeof v.content === "string") return tidy(v.content);
  if (Array.isArray(v.runs)) return tidy(v.runs.map((r) => (isObj(r) ? str(r.text) : "")).join(""));
  return "";
}

/** A playlist entry that is not a real video any more. */
const GONE = /^\[(private|deleted) video\]$/i;

/** The newer playlist entry ("lockupViewModel"). */
function fromLockup(l: Json): VideoFacts | null {
  const id = str(l.contentId);
  if (!VIDEO_ID.test(id) || (l.contentType !== undefined && l.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO")) return null;
  let title = "";
  let channel = "";
  let duration = 0;
  walk(l.metadata, (key, v) => {
    if (key !== "lockupMetadataViewModel" || title) return;
    title = text(v.title);
    // The channel is the first metadata text that links to a channel. Not just the first text: on some entries
    // the channel is left out and the first text is the view count ("1.2M").
    walk(v.metadata, (k, part) => {
      if (!channel && k === "text" && Array.isArray(part.commandRuns) && JSON.stringify(part.commandRuns).includes("browseEndpoint")) {
        channel = text(part);
      }
    });
  });
  walk(l.contentImage, (key, v) => {
    if (!duration && key === "thumbnailBadgeViewModel") duration = clockToSeconds(str(v.text));
  });
  if (!title || GONE.test(title)) return null;
  return { videoId: id, title, channel, durationSeconds: duration, thumbnailUrl: weekSettings.thumbnail(id) };
}

/** The older playlist entry ("playlistVideoRenderer"). */
function fromRenderer(r: Json): VideoFacts | null {
  const id = str(r.videoId);
  const title = text(r.title);
  if (!VIDEO_ID.test(id) || !title || GONE.test(title) || r.isPlayable === false) return null;
  const seconds = Number(str(r.lengthSeconds)) || clockToSeconds(text(r.lengthText));
  return { videoId: id, title, channel: text(r.shortBylineText), durationSeconds: seconds, thumbnailUrl: weekSettings.thumbnail(id) };
}

/** Every video in a page's data (or a next-page answer), in order, each once, plus the next-page token. */
export function readPlaylistData(data: unknown): { videos: VideoFacts[]; continuation: string | null } {
  const videos: VideoFacts[] = [];
  const seen = new Set<string>();
  let continuation: string | null = null;
  walk(data, (key, v) => {
    let found: VideoFacts | null = null;
    if (key === "lockupViewModel") found = fromLockup(v);
    else if (key === "playlistVideoRenderer") found = fromRenderer(v);
    else if (key === "continuationCommand" && continuation === null && typeof v.token === "string") continuation = v.token;
    if (found && !seen.has(found.videoId)) {
      seen.add(found.videoId);
      videos.push(found);
    }
  });
  return { videos, continuation };
}

/** A playlist page's videos, or unreadable (private, removed, a mix, or a page shape we do not know). */
export function parsePlaylistPage(html: string): PlaylistPage | Unreadable {
  const data = extractJson(html, "ytInitialData", "yt-initial-data");
  if (!isObj(data)) return UNREADABLE;
  const { videos, continuation } = readPlaylistData(data.contents ?? {});
  if (videos.length === 0) return UNREADABLE;
  let title = "";
  walk(data.metadata, (key, v) => {
    if (key === "playlistMetadataRenderer" && !title) title = str(v.title);
  });
  return { ok: true, title, videos, continuation };
}

/** The next page of a playlist (YouTube's browse answer). An answer with no videos ends the reading. */
export function parseContinuation(json: unknown): { videos: VideoFacts[]; continuation: string | null } {
  if (!isObj(json)) return { videos: [], continuation: null };
  const read = readPlaylistData(json.onResponseReceivedActions ?? json);
  return read.videos.length ? read : { videos: [], continuation: null };
}

/** The page's client version and visitor data (from its `ytcfg.set({...})`), needed to ask for the next page. */
export function readPageClient(html: string): PageClient | null {
  const version = /"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/.exec(html)?.[1];
  if (!version) return null;
  return { clientVersion: version, visitorData: /"VISITOR_DATA":"([^"]+)"/.exec(html)?.[1] ?? "" };
}

/** The body YouTube's page sends for the next page of a playlist. */
export function continuationBody(client: PageClient, token: string): string {
  const c: Json = { clientName: "WEB", clientVersion: client.clientVersion, hl: "en" };
  if (client.visitorData) c.visitorData = client.visitorData;
  return JSON.stringify({ context: { client: c }, continuation: token });
}

export type WatchPage =
  | { ok: true; video: VideoFacts }
  | { ok: false; reason: "unreadable" | "live" | "short" };

/**
 * One video's facts from its watch page. A live stream and a Short (under a minute; a Short's watch link looks like
 * any other) are refused; a private or removed video is unreadable.
 */
export function parseWatchPage(html: string, expectedId?: string): WatchPage {
  const player = extractJson(html, "ytInitialPlayerResponse", "yt-initial-player-response");
  if (!isObj(player) || !isObj(player.videoDetails)) return UNREADABLE;
  const d = player.videoDetails;
  const id = str(d.videoId);
  if (!VIDEO_ID.test(id) || (expectedId && id !== expectedId)) return UNREADABLE;
  if (d.isLive === true || (d.isLiveContent === true && !Number(d.lengthSeconds))) return { ok: false, reason: "live" };
  const title = tidy(str(d.title));
  if (!title) return UNREADABLE;
  const seconds = Number(str(d.lengthSeconds)) || 0;
  if (seconds > 0 && seconds < weekSettings.minVideoSeconds) return { ok: false, reason: "short" };
  return {
    ok: true,
    video: {
      videoId: id,
      title,
      channel: tidy(str(d.author)),
      durationSeconds: Number(str(d.lengthSeconds)) || 0,
      thumbnailUrl: weekSettings.thumbnail(id),
    },
  };
}

/** One of the signed-in user's own playlists, from youtube.com/feed/playlists. */
export interface MyPlaylist {
  /** YouTube's list id ("PL…", or "WL" / "LL" for Watch later and Liked videos). */
  listId: string;
  title: string;
  /** How many videos YouTube says it holds; null when the page does not say. */
  count: number | null;
  /** Cover address; "" when none. */
  thumbnailUrl: string;
}

export type MyPlaylistsPage = { ok: true; signedIn: false } | { ok: true; signedIn: true; playlists: MyPlaylist[] } | Unreadable;

const LIST_ID = /^[A-Za-z0-9_-]{2,64}$/;

/** "12 videos" / "1 video" / "No videos" → 12 / 1 / 0; anything else → null. */
export function videoCount(label: string): number | null {
  if (/^\s*no videos?\s*$/i.test(label)) return 0;
  const m = /([\d,.]+)\s*videos?\b/i.exec(label);
  return m ? Number(m[1].replace(/[,.]/g, "")) : null;
}

/** The first image address under `v` (YouTube lists them small to large; the first is enough for a small cover). */
function firstImage(v: unknown): string {
  let url = "";
  walk(v, (key, part) => {
    if (!url && (key === "sources" || key === "thumbnails" || Array.isArray(part.sources) || Array.isArray(part.thumbnails))) {
      const list = (part.sources ?? part.thumbnails) as unknown;
      if (Array.isArray(list)) for (const img of list) if (!url && isObj(img)) url = str(img.url);
    }
  });
  return url.startsWith("//") ? `https:${url}` : url;
}

/** The newer playlist tile ("lockupViewModel" with a playlist content type). */
function myFromLockup(l: Json): MyPlaylist | null {
  const id = str(l.contentId);
  if (!LIST_ID.test(id) || l.contentType !== "LOCKUP_CONTENT_TYPE_PLAYLIST") return null;
  let title = "";
  walk(l.metadata, (key, v) => {
    if (!title && key === "lockupMetadataViewModel") title = text(v.title);
  });
  let count: number | null = null;
  walk(l.contentImage, (key, v) => {
    if (count === null && key === "thumbnailBadgeViewModel") count = videoCount(str(v.text));
  });
  return title ? { listId: id, title, count, thumbnailUrl: firstImage(l.contentImage) } : null;
}

/** The older playlist tile ("gridPlaylistRenderer" / "playlistRenderer"). */
function myFromRenderer(r: Json): MyPlaylist | null {
  const id = str(r.playlistId);
  const title = text(r.title);
  if (!LIST_ID.test(id) || !title) return null;
  const count = videoCount(text(r.videoCountText) || text(r.videoCountShortText) || (str(r.videoCount) ? `${str(r.videoCount)} videos` : ""));
  return { listId: id, title, count, thumbnailUrl: firstImage(r.thumbnail ?? r.thumbnails) };
}

/**
 * The signed-in user's own playlists from youtube.com/feed/playlists, read by the content script (the page is the
 * one the user's own browser gets, signed in or not). Signed out: `signedIn: false` (the page says so in its
 * settings, `"LOGGED_IN":false`). Watch later ("WL") and Liked videos ("LL") come back when YouTube lists them.
 */
export function parseMyPlaylists(html: string): MyPlaylistsPage {
  const loggedIn = /"LOGGED_IN"\s*:\s*(true|false)/.exec(html)?.[1];
  if (loggedIn === "false") return { ok: true, signedIn: false };
  const data = extractJson(html, "ytInitialData", "yt-initial-data");
  if (!isObj(data)) return UNREADABLE;
  const playlists: MyPlaylist[] = [];
  const seen = new Set<string>();
  walk(data.contents ?? {}, (key, v) => {
    const found = key === "lockupViewModel" ? myFromLockup(v) : key === "gridPlaylistRenderer" || key === "playlistRenderer" ? myFromRenderer(v) : null;
    if (found && !seen.has(found.listId)) {
      seen.add(found.listId);
      playlists.push(found);
    }
  });
  // No settings line and nothing listed: we cannot tell, so say unreadable rather than "no playlists".
  if (loggedIn !== "true" && playlists.length === 0) return UNREADABLE;
  return { ok: true, signedIn: true, playlists };
}
