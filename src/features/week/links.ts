// What the user pasted into Import from YouTube: one video, a playlist, or a plain reason why not. Pure.
// Video ids are read by the classes feature's `parseVideoInput` (one parser for the whole extension); this adds
// playlists and refuses Shorts.

import { parseVideoInput } from "../classes";
import { weekSettings, weekText } from "./content";

export type ImportTarget =
  | { kind: "video"; videoId: string; fromMix?: boolean }
  /** Several video links pasted at once (one per line, or separated by spaces or commas). */
  | { kind: "videos"; videoIds: string[]; skipped: number }
  | { kind: "playlist"; listId: string; videoId?: string }
  | { kind: "refused"; problem: string };

const LIST_ID = /^[A-Za-z0-9_-]{2,64}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"]);

function toUrl(text: string): URL | null {
  if (!/[./]/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * Reads what was pasted: several video links (one per line or separated by spaces), or one link. A link with
 * `list=` is a playlist (also `watch?v=…&list=…`: the user copied it from inside
 * the playlist). `/shorts/` is refused politely. Anything else goes to the shared video parser.
 */
export function parseImportInput(input: string): ImportTarget {
  const lines = input.split(/[\n,]+/).map((l) => l.trim()).filter(Boolean);
  const links = lines.flatMap((l) => l.split(/\s+/)).filter((w) => /[./]/.test(w));
  if (lines.length > 1 || links.length > 1) return parseSeveral(lines);
  return parseOne(input);
}

/**
 * Several links, one per line (or several on a line): every video once, in the order pasted. A line with no video
 * in it (a playlist, a Short, words) counts as one skipped line.
 */
function parseSeveral(lines: string[]): ImportTarget {
  const ids: string[] = [];
  let skipped = 0;
  for (const line of lines) {
    let found = false;
    for (const word of line.split(/\s+/)) {
      const one = parseOne(word);
      const id = one.kind === "video" ? one.videoId : one.kind === "playlist" ? one.videoId : undefined;
      if (!id) continue;
      found = true;
      if (!ids.includes(id) && ids.length < weekSettings.maxLinksPerPaste) ids.push(id);
    }
    if (!found) skipped += 1;
  }
  if (ids.length === 0) return parseOne(lines[0]);
  if (ids.length === 1 && skipped === 0) return { kind: "video", videoId: ids[0] };
  return { kind: "videos", videoIds: ids, skipped };
}

function parseOne(input: string): ImportTarget {
  const text = input.trim();
  if (text === "") return { kind: "refused", problem: weekText.empty };
  const url = toUrl(text);
  if (url && YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "shorts") return { kind: "refused", problem: weekText.shorts };
    const list = url.searchParams.get("list");
    const inList = parseVideoInput(text);
    if (list !== null && LIST_ID.test(list)) {
      // A video inside a mix: the mix can never be read, the video can.
      if (isUnreadableList(list) && inList.ok) return { kind: "video", videoId: inList.videoId, fromMix: true };
      return inList.ok ? { kind: "playlist", listId: list, videoId: inList.videoId } : { kind: "playlist", listId: list };
    }
  }
  const video = parseVideoInput(text);
  if (video.ok) return { kind: "video", videoId: video.videoId };
  if (url && YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return { kind: "refused", problem: weekText.noVideo };
  return { kind: "refused", problem: weekText.notYouTube };
}

/**
 * Lists YouTube can never show as a page: mixes ("RD…", made per viewer), Watch later ("WL") and Liked ("LL").
 * Reading one is not tried; the panel shows the fallback straight away.
 */
export function isUnreadableList(listId: string): boolean {
  return /^RD/.test(listId) || listId === "WL" || listId === "LL";
}

/** The watch page of a video. */
export const watchUrl = (videoId: string): string => `${weekSettings.watchUrl}?v=${encodeURIComponent(videoId)}`;
/** The playlist page, in English so durations and alerts read the same for everyone. */
export const playlistPageUrl = (listId: string): string =>
  `${weekSettings.playlistUrl}?list=${encodeURIComponent(listId)}&hl=en`;

/** The address My Week's "Set up" opens: the video, marked so FlowQ switches on with the move list open. */
export const setupUrl = (videoId: string): string => `${watchUrl(videoId)}#${weekSettings.setupKey}`;

/** True when the address was opened by "Set up" (its fragment carries `setupKey`). */
export function isSetupUrl(href: string): boolean {
  try {
    return new URLSearchParams(new URL(href).hash.slice(1)).has(weekSettings.setupKey);
  } catch {
    return false;
  }
}

/** My Week's address fragment: `#my-week`, or `#my-week&date=2026-12-05&entry=o1` to open on a day at an entry. */
export function weekPageHash(at: { date?: string; entry?: string; video?: string } = {}): string {
  const parts = ["my-week"];
  if (at.date && /^\d{4}-\d{2}-\d{2}$/.test(at.date)) parts.push(`date=${at.date}`);
  if (at.entry && /^[\w-]{1,40}$/.test(at.entry)) parts.push(`entry=${at.entry}`);
  // A video saved to the Library (2026-12-06): My Week opens the Library with it lit.
  if (at.video && /^[\w-]{11}$/.test(at.video)) parts.push(`video=${at.video}`);
  return `#${parts.join("&")}`;
}

/** The day and entry in My Week's address fragment, when there are any. */
export function readWeekPageHash(hash: string): { date?: string; entry?: string; video?: string } {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const date = params.get("date") ?? undefined;
  const entry = params.get("entry") ?? undefined;
  const video = params.get("video") ?? undefined;
  return {
    ...(date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { date } : {}),
    ...(entry && /^[\w-]{1,40}$/.test(entry) ? { entry } : {}),
    ...(video && /^[\w-]{11}$/.test(video) ? { video } : {}),
  };
}
