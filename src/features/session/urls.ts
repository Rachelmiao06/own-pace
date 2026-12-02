// Turning pasted text into YouTube video ids, and building the address that opens a session video.
// Pure: no DOM, no chrome.*.
import { POSITION_PARAM, SESSION_PARAM, sessionText } from "./content";

/** YouTube video ids are 11 characters from this alphabet. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Hosts that serve YouTube videos. m. and music. use the same watch?v= form. */
const WATCH_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const NOCOOKIE_HOSTS = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);
const SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"]);

/** Path forms that carry the id as the next segment: /shorts/ID, /embed/ID, /live/ID, /v/ID. */
const PATH_PREFIXES = ["shorts", "embed", "live", "v"];

export type ParseResult = { ok: true; videoId: string } | { ok: false; error: string };

/**
 * Reads the video id from one pasted line. Accepts watch?v=, youtu.be/, /shorts/, /embed/, /live/,
 * with or without https:// and with extra params such as t= and list=. A bare 11-character id is also
 * accepted, since people sometimes copy just that. Anything else gets a plain message.
 */
export function parseVideoId(input: string, allowBareId = true): ParseResult {
  const text = input.trim();
  if (allowBareId && VIDEO_ID.test(text)) return { ok: true, videoId: text };
  // Without a dot or slash it cannot be a link (and URL() would read "hello" as a host name).
  if (!/[./]/.test(text)) return { ok: false, error: sessionText.notYouTube };

  let url: URL;
  try {
    // People often paste "youtube.com/watch?v=..." without the scheme.
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { ok: false, error: sessionText.notYouTube };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: sessionText.notYouTube };

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let candidate: string | null = null;

  if (SHORT_HOSTS.has(host)) {
    candidate = segments[0] ?? null;
  } else if (WATCH_HOSTS.has(host) || NOCOOKIE_HOSTS.has(host)) {
    if (segments[0] === "watch") candidate = url.searchParams.get("v");
    else if (segments.length >= 2 && PATH_PREFIXES.includes(segments[0])) candidate = segments[1];
    else if (url.searchParams.has("list")) return { ok: false, error: sessionText.playlistOnly };
  } else {
    return { ok: false, error: sessionText.notYouTube };
  }

  if (candidate && VIDEO_ID.test(candidate)) return { ok: true, videoId: candidate };
  if (url.searchParams.has("list")) return { ok: false, error: sessionText.playlistOnly };
  return { ok: false, error: sessionText.noVideoId };
}

export interface LinesResult {
  videoIds: string[];
  /** One entry per line that could not be read, with the line as pasted. */
  errors: { line: string; error: string }[];
}

/**
 * Reads many links at once, one per line. A line may hold words around the link ("Day 1: https://...")
 * or several links separated by spaces; every piece that is a YouTube video is kept. A line with no
 * video at all is reported once, with the message for its first piece.
 */
export function parseLinks(text: string): LinesResult {
  const result: LinesResult = { videoIds: [], errors: [] };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "") continue;
    const pieces = line.split(/[\s,]+/);
    // A bare id counts only when it is the whole line, so an 11-letter word next to a link is not taken.
    const parsed = pieces.map((piece) => parseVideoId(piece, pieces.length === 1));
    const found = parsed.flatMap((p) => (p.ok ? [p.videoId] : []));
    if (found.length > 0) {
      result.videoIds.push(...found);
    } else {
      // A YouTube-specific message (playlist, no id) is more useful than "not YouTube" for a stray word.
      const specific = parsed.find((p) => !p.ok && p.error !== sessionText.notYouTube);
      const first = specific ?? parsed[0];
      result.errors.push({ line, error: first.ok ? sessionText.notYouTube : first.error });
    }
  }
  return result;
}

/** The plain watch address for a video, with the session marker so the video page knows where it is. */
export function sessionWatchUrl(videoId: string, sessionId: string, position: number): string {
  const params = new URLSearchParams({ v: videoId, [SESSION_PARAM]: sessionId, [POSITION_PARAM]: String(position) });
  return `https://www.youtube.com/watch?${params.toString()}`;
}
