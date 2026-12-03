// Reading a video or playlist for the My Week panel. Runs in the content script on a YouTube tab: its requests go
// to youtube.com from youtube.com, so no new permission and no API key are needed, and a signed-in user's own
// private playlists read too. The panel asks with a message (weekMessages.read); this answers with `ReadAnswer`.

import { weekMessages, weekSettings, weekText } from "./content";
import { isUnreadableList, playlistPageUrl, watchUrl } from "./links";
import type { VideoFacts } from "./types";
import { continuationBody, parseContinuation, parsePlaylistPage, parseWatchPage, readPageClient } from "./youtube-page";

export type ReadRequest =
  | { type: typeof weekMessages.read; kind: "video"; videoId: string }
  | { type: typeof weekMessages.read; kind: "playlist"; listId: string };

export type ReadAnswer =
  | { ok: true; kind: "video"; video: VideoFacts }
  | { ok: true; kind: "playlist"; title: string; videos: VideoFacts[]; truncated: boolean }
  | { ok: false; problem: string; fallback?: boolean };

/** The network, passed in so tests can give saved pages. */
export type Fetcher = (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => Promise<string>;

/** A same-site fetch with a time limit. Throws on a network error or a status other than 2xx. */
export const pageFetcher: Fetcher = async (url, init = {}) => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), weekSettings.fetchTimeoutMs);
  try {
    const res = await fetch(url, { ...init, credentials: "include", signal: abort.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
};

const playlistFallback: ReadAnswer = { ok: false, problem: weekText.playlistUnreadable, fallback: true };

export async function readVideo(videoId: string, get: Fetcher = pageFetcher): Promise<ReadAnswer> {
  let html: string;
  try {
    html = await get(watchUrl(videoId));
  } catch {
    return { ok: false, problem: weekText.videoUnreadable };
  }
  const page = parseWatchPage(html, videoId);
  if (page.ok) return { ok: true, kind: "video", video: page.video };
  return { ok: false, problem: page.reason === "live" ? weekText.isLive : page.reason === "short" ? weekText.isShort : weekText.videoUnreadable };
}

/**
 * Every video of a playlist: its page, then YouTube's next pages as its own page asks for them, up to
 * `maxPlaylistVideos`. A next page that fails keeps what was read (and says `truncated`).
 */
export async function readPlaylist(listId: string, get: Fetcher = pageFetcher): Promise<ReadAnswer> {
  if (isUnreadableList(listId)) return playlistFallback;
  let html: string;
  try {
    html = await get(playlistPageUrl(listId));
  } catch {
    return playlistFallback;
  }
  const page = parsePlaylistPage(html);
  if (!page.ok) return playlistFallback;
  const videos = [...page.videos];
  const seen = new Set(videos.map((v) => v.videoId));
  const client = readPageClient(html);
  let token = page.continuation;
  let truncated = false;
  while (token && client) {
    if (videos.length >= weekSettings.maxPlaylistVideos) {
      truncated = true;
      break;
    }
    let next: ReturnType<typeof parseContinuation>;
    try {
      const body = await get(weekSettings.browseUrl, {
        method: "POST",
        body: continuationBody(client, token),
        headers: { "Content-Type": "application/json" },
      });
      next = parseContinuation(JSON.parse(body));
    } catch {
      truncated = true;
      break;
    }
    const fresh = next.videos.filter((v) => !seen.has(v.videoId));
    if (fresh.length === 0) break;
    for (const v of fresh) seen.add(v.videoId);
    videos.push(...fresh);
    token = next.continuation;
  }
  return { ok: true, kind: "playlist", title: page.title, videos: videos.slice(0, weekSettings.maxPlaylistVideos), truncated };
}

/** The chrome.* call used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
export interface ListenChrome {
  runtime: {
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, reply: (answer: unknown) => void) => boolean | void): void;
    };
  };
}

/** Is this message a read request from the panel? */
export function readRequest(message: unknown): ReadRequest | null {
  const m = message as Partial<ReadRequest> | null;
  if (!m || m.type !== weekMessages.read) return null;
  if (m.kind === "video" && typeof m.videoId === "string") return m as ReadRequest;
  if (m.kind === "playlist" && typeof m.listId === "string") return m as ReadRequest;
  return null;
}

/** Answers the panel's read requests on this YouTube tab. */
export function listenForWeekReads(api: ListenChrome, get: Fetcher = pageFetcher): void {
  api.runtime.onMessage.addListener((message, _sender, reply) => {
    const request = readRequest(message);
    if (!request) return;
    const work = request.kind === "video" ? readVideo(request.videoId, get) : readPlaylist(request.listId, get);
    void work.then(reply, () => reply({ ok: false, problem: weekText.videoUnreadable }));
    // Keeps the reply open while the page is read.
    return true;
  });
}
