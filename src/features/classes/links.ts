// Turning what the user pastes into a YouTube video id, and the watch address that keeps the class with it.
// Pure: no DOM, no chrome.*.

import { classSettings, classText } from "./content";
import type { ClassRun } from "./types";

/** YouTube video ids are 11 characters from this alphabet. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"]);
/** Path forms that carry the id as the next part: /shorts/ID, /embed/ID, /live/ID. */
const PATH_FORMS = ["shorts", "embed", "live"];

export type ParsedVideo = { ok: true; videoId: string } | { ok: false; problem: string };

/**
 * The video id in a bare id or a pasted YouTube link: `watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`, `/live/`,
 * with or without `https://` and with extra parts such as `&t=` or `&list=`. Anything else gets a plain reason.
 */
export function parseVideoInput(input: string): ParsedVideo {
  const text = input.trim();
  if (text === "") return { ok: false, problem: classText.empty };
  if (VIDEO_ID.test(text)) return { ok: true, videoId: text };
  // Without a dot or slash it cannot be a link (and URL() would read a single word as a host name).
  if (!/[./]/.test(text)) return { ok: false, problem: classText.notYouTube };

  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { ok: false, problem: classText.notYouTube };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, problem: classText.notYouTube };

  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  let candidate: string | null = null;
  if (SHORT_HOSTS.has(host)) candidate = parts[0] ?? null;
  else if (WATCH_HOSTS.has(host)) {
    if (parts[0] === "watch") candidate = url.searchParams.get("v");
    else if (parts.length >= 2 && PATH_FORMS.includes(parts[0])) candidate = parts[1];
  } else return { ok: false, problem: classText.notYouTube };

  if (candidate !== null && VIDEO_ID.test(candidate)) return { ok: true, videoId: candidate };
  if (url.searchParams.has("list")) return { ok: false, problem: classText.playlistOnly };
  return { ok: false, problem: classText.noVideoId };
}

/** The watch address for a class video: `https://www.youtube.com/watch?v=<id>#unrush-class=<class>&i=<n>`. */
export function classWatchUrl(videoId: string, run: ClassRun): string {
  const query = new URLSearchParams({ v: videoId });
  const fragment = new URLSearchParams({ [classSettings.classKey]: run.classId, [classSettings.indexKey]: String(run.index) });
  return `${classSettings.watchUrl}?${query.toString()}#${fragment.toString()}`;
}

/** A full address, or something with `href` like `window.location`. */
type Where = string | { href: string };

function toUrl(where: Where): URL | null {
  try {
    return new URL(typeof where === "string" ? where : where.href);
  } catch {
    return null;
  }
}

/** The class and place kept in the address fragment, or null when the address has none (or a broken one). */
export function readClassFragment(where: Where): ClassRun | null {
  const url = toUrl(where);
  if (!url || url.hash.length < 2) return null;
  const fragment = new URLSearchParams(url.hash.slice(1));
  const classId = fragment.get(classSettings.classKey);
  const index = fragment.get(classSettings.indexKey);
  if (!classId || index === null || !/^\d{1,4}$/.test(index)) return null;
  return { classId, index: Number(index) };
}

/** The `v=` video id of a watch address, or null. */
export function watchVideoId(where: Where): string | null {
  const id = toUrl(where)?.searchParams.get("v") ?? null;
  return id !== null && VIDEO_ID.test(id) ? id : null;
}
