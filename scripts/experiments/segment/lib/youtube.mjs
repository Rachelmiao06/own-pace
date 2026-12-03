// Reads public YouTube data without a key: details, description chapters, captions, storyboard frames.
// Same technique the extension already uses (ANDROID player request, see src/features/captions/timedtext.ts).
// Everything is cached under .cache/ (git-ignored: transcripts are the creators' text and are not committed).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const CACHE = join(ROOT, ".cache");

async function cached(name, make, { binary = false } = {}) {
  const file = join(CACHE, name);
  try {
    const data = await readFile(file);
    return binary ? data : JSON.parse(data.toString());
  } catch {
    const value = await make();
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, binary ? value : JSON.stringify(value));
    return value;
  }
}

const ANDROID = { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, hl: "en" };
const WEB = { clientName: "WEB", clientVersion: "2.20251201.00.00", hl: "en" };

async function innertube(endpoint, client, body) {
  const response = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(client === ANDROID ? { "user-agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 14)" } : {}),
    },
    body: JSON.stringify({ context: { client }, ...body }),
  });
  if (!response.ok) throw new Error(`${endpoint} answered ${response.status}`);
  return response.json();
}

/** Title, author, length (s), description, caption track list. */
export async function videoInfo(id) {
  return cached(`${id}/info.json`, async () => {
    const player = await innertube("player", ANDROID, { videoId: id });
    const details = player.videoDetails ?? {};
    if (!details.videoId) throw new Error(`${id}: ${player.playabilityStatus?.reason ?? "no details"}`);
    return {
      id,
      title: details.title,
      author: details.author,
      duration: Number(details.lengthSeconds),
      description: details.shortDescription ?? "",
      tracks: (player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []).map((t) => ({
        lang: t.languageCode,
        auto: t.kind === "asr",
        url: t.baseUrl,
      })),
      storyboardSpec: player.storyboards?.playerStoryboardSpecRenderer?.spec ?? null,
    };
  });
}

const decode = (text) =>
  text
    .replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** English captions as [{start, text}] (seconds). Prefers a person-written track. [] when there are none. */
export async function transcript(id) {
  return cached(`${id}/captions.json`, async () => {
    const info = await videoInfo(id);
    const english = info.tracks.filter((t) => t.lang.startsWith("en") && !/exp=xp[ev]/.test(t.url));
    const track = english.find((t) => !t.auto) ?? english[0];
    if (!track) return { auto: null, lines: [] };
    const xml = await (await fetch(track.url)).text();
    const lines = [];
    for (const m of xml.matchAll(/<p t="(\d+)"(?: d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g)) {
      const text = decode(m[3]);
      if (text) lines.push({ start: Number(m[1]) / 1000, text });
    }
    if (lines.length === 0) {
      for (const m of xml.matchAll(/<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g)) {
        const text = decode(decode(m[2]));
        if (text) lines.push({ start: Number(m[1]), text });
      }
    }
    return { auto: track.auto, lines };
  });
}

/** Search results [{id, title, author, seconds}] for finding test videos. Not cached. */
export async function search(query) {
  const data = await innertube("search", WEB, { query });
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.videoRenderer?.videoId) {
      const v = node.videoRenderer;
      const len = v.lengthText?.simpleText ?? "";
      out.push({
        id: v.videoId,
        title: v.title?.runs?.map((r) => r.text).join("") ?? "",
        author: v.ownerText?.runs?.[0]?.text ?? "",
        seconds: len.split(":").reduce((t, p) => t * 60 + Number(p), 0),
      });
      return;
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(data);
  return out;
}

/**
 * Storyboard sheets: the hover-preview thumbnails YouTube makes for every video. Returns the finest level as
 * { width, height, cols, rows, count, intervalMs, urls[] } or null. Format of the spec string (documented by
 * yt-dlp, Unlicense): "baseUrl|level0|level1|..." with each level "w#h#count#cols#rows#intervalMs#name#sigh".
 */
export function storyboard(info) {
  if (!info.storyboardSpec) return null;
  const [base, ...levels] = info.storyboardSpec.split("|");
  const index = levels.length - 1;
  const [width, height, count, cols, rows, intervalMs, name, sigh] = levels[index].split("#");
  const perSheet = Number(cols) * Number(rows);
  const sheets = Math.ceil(Number(count) / perSheet);
  const urls = [];
  for (let i = 0; i < sheets; i += 1) {
    urls.push(base.replace("$L", String(index)).replace("$N", name.replace("$M", String(i))) + `&sigh=${sigh}`);
  }
  let interval = Number(intervalMs);
  return { width: +width, height: +height, cols: +cols, rows: +rows, count: +count, intervalMs: interval, urls };
}

export async function storyboardSheet(id, url, n) {
  return cached(`${id}/sheet-${n}.jpg`, async () => Buffer.from(await (await fetch(url)).arrayBuffer()), { binary: true });
}

export const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(s % 60).padStart(2, "0")}`;
};
