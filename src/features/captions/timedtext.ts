// Second caption route: the caption track file ("timedtext"), found through an ANDROID player request.
//
// How: POST same-origin /youtubei/v1/player with an ANDROID client context, read the caption track
// list, pick the video's own language (manual over auto-generated; English when unknown), GET the track's baseUrl and parse the XML.
// Technique from youtube-transcript-api (https://github.com/jdepoix/youtube-transcript-api, MIT) and
// youtube-transcript-plus (https://github.com/ericmmartin/youtube-transcript-plus, MIT): both post
// {context: {client: {clientName: "ANDROID", clientVersion: "20.10.38"}}, videoId}. Ideas only, no code copied.
// The "exp=xpe/xpv" guard is an idea from yt-dlp (https://github.com/yt-dlp/yt-dlp, Unlicense): such
// URLs need a proof-of-origin token and return an empty 200 without one.
//
// The parsing functions are pure (no network, no DOM unless a DOMParser is handed in), so they are
// unit tested in node. The fetch function at the bottom is the only part that talks to YouTube.
import type { CaptionLine } from "../../shared/types";
import { toCaptionLines, type RawLine } from "./parse";

type Json = Record<string, unknown>;

/** One entry of captions.playerCaptionsTracklistRenderer.captionTracks, reduced to what we use. */
export interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  /** "asr" for auto-generated tracks, undefined for tracks a person wrote. */
  kind?: string;
  /** YouTube's id for the track: ".en" (written), "a.ja" (auto-generated). The transcript panel takes it. */
  vssId?: string;
}

/** The caption tracks listed in a player response. Tracks without a usable baseUrl are left out. */
export function captionTracks(playerResponse: unknown): CaptionTrack[] {
  const renderer = (playerResponse as Json | null)?.captions as Json | undefined;
  const list = (renderer?.playerCaptionsTracklistRenderer as Json | undefined)?.captionTracks;
  if (!Array.isArray(list)) return [];
  const tracks: CaptionTrack[] = [];
  for (const item of list as Json[]) {
    if (!item || typeof item.baseUrl !== "string" || typeof item.languageCode !== "string") continue;
    tracks.push({
      baseUrl: item.baseUrl,
      languageCode: item.languageCode,
      kind: typeof item.kind === "string" ? item.kind : undefined,
      ...(typeof item.vssId === "string" ? { vssId: item.vssId } : {}),
    });
  }
  return tracks;
}

/**
 * True when the URL needs a proof-of-origin token: its "exp" parameter contains "xpe" or "xpv".
 * Such a URL answers 200 with an empty body, so it is skipped (idea from yt-dlp, Unlicense).
 */
export function needsPoToken(baseUrl: string): boolean {
  let exp: string | null;
  try {
    exp = new URL(baseUrl, "https://www.youtube.com").searchParams.get("exp");
  } catch {
    return true;
  }
  return exp !== null && /xp[ev]/.test(exp);
}

/**
 * The track to read: the given language ("en" also matches "en-GB"), a person-written track over an
 * auto-generated one. null when there is no usable track in that language.
 */
export function pickCaptionTrack(tracks: CaptionTrack[], language: string): CaptionTrack | null {
  const usable = tracks.filter(
    (track) =>
      (track.languageCode === language || track.languageCode.startsWith(`${language}-`)) &&
      !needsPoToken(track.baseUrl),
  );
  return usable.find((track) => track.kind !== "asr") ?? usable[0] ?? null;
}

/** "fr-FR" -> "fr", "zh-Hans" -> "zh". */
const baseLanguage = (code: string): string => code.split("-")[0].toLowerCase();

/** The languages a title's script allows: kana means Japanese, hangul Korean, Chinese characters Chinese or Japanese.
 * null when the title has none of these scripts (it says nothing then). */
function titleLanguages(title: string): string[] | null {
  if (/[\u3040-\u30ff]/.test(title)) return ["ja"];
  if (/[\uac00-\ud7af]/.test(title)) return ["ko"];
  if (/[\u4e00-\u9fff]/.test(title)) return ["zh", "ja"];
  return null;
}

/**
 * The language the video is spoken in, from the player response (issue 111, docs/experiments/caption-language.md):
 * 1. its original audio track: the id ending in ".4" ("ja.4"; YouTube names that format "Japanese original", while
 *    an auto-dub is "en-US.10"), else the default audio track;
 * 2. else the language of its one auto-generated caption track (YouTube makes it from the audio), unless the title's
 *    script rules it out: YouTube labels some Cantonese videos' auto-captions Vietnamese or Thai (Master Leung).
 * null when nothing says.
 */
export function spokenLanguage(playerResponse: unknown): string | null {
  const renderer = ((playerResponse as Json | null)?.captions as Json | undefined)?.playerCaptionsTracklistRenderer as Json | undefined;
  const audio = Array.isArray(renderer?.audioTracks) ? (renderer.audioTracks as Json[]) : [];
  const ids = audio.map((a) => a?.audioTrackId).filter((id): id is string => typeof id === "string" && /^[a-z]{2,3}(-[\w]+)?\./i.test(id));
  const index = typeof renderer?.defaultAudioTrackIndex === "number" ? renderer.defaultAudioTrackIndex : 0;
  const fallbackId = audio[index]?.audioTrackId;
  const id = ids.find((one) => one.endsWith(".4")) ?? (typeof fallbackId === "string" && ids.includes(fallbackId) ? fallbackId : undefined);
  // "ja.4", "fr-FR.4": the language is before the dot.
  if (id) return baseLanguage(id.split(".")[0]);
  const asr = captionTracks(playerResponse).filter((track) => track.kind === "asr");
  if (asr.length !== 1) return null;
  const language = baseLanguage(asr[0].languageCode);
  const title = (playerResponse as { videoDetails?: { title?: unknown } } | null)?.videoDetails?.title;
  const allowed = typeof title === "string" ? titleLanguages(title) : null;
  return allowed && !allowed.includes(language) ? null : language;
}

/** A track a person wrote in `language` ("en" also matches "en-GB"). */
const writtenIn = (tracks: CaptionTrack[], language: string): CaptionTrack | undefined =>
  tracks.find((track) => track.kind !== "asr" && baseLanguage(track.languageCode) === baseLanguage(language));

/**
 * The caption track to read (issues 102 and 111, docs/experiments/caption-language.md):
 * 1. with `preferWritten`, a track a person wrote in `fallback` (English): on 5 Japanese and Korean classes the
 *    English cut of the creator's English captions found about twice as many moves as the cut of their own language;
 * 2. else the video's own language (`spoken`), a person-written track over an auto-generated one;
 * 3. else `fallback`, written first. null when nothing is usable (tracks that need a token never are).
 */
export function pickOwnTrack(tracks: CaptionTrack[], spoken: string | null, fallback: string, preferWritten = false): CaptionTrack | null {
  const usable = tracks.filter((track) => !needsPoToken(track.baseUrl));
  const english = preferWritten ? writtenIn(usable, fallback) : undefined;
  if (english) return english;
  if (spoken) {
    const own = usable.filter((track) => baseLanguage(track.languageCode) === spoken);
    const pick = own.find((track) => track.kind !== "asr") ?? own[0];
    if (pick) return pick;
  }
  return pickCaptionTrack(tracks, fallback);
}

/**
 * The track the transcript panel should answer with, as YouTube's id (".en", "a.ja"), by the same order as
 * `pickOwnTrack`. undefined when the video is spoken in `fallback` and has no written track in it, when the spoken
 * language is unknown, or when it has no track in it: the panel then answers with its default, as before.
 * Unlike the track file, the panel needs no token, so no track is ruled out for one.
 */
export function panelTrack(playerResponse: unknown, fallback: string, preferWritten = false): string | undefined {
  const tracks = captionTracks(playerResponse).filter((track) => track.vssId);
  const english = preferWritten ? writtenIn(tracks, fallback) : undefined;
  if (english) return english.vssId;
  const spoken = spokenLanguage(playerResponse);
  if (!spoken || spoken === baseLanguage(fallback)) return undefined;
  const own = tracks.filter((track) => baseLanguage(track.languageCode) === spoken);
  return (own.find((track) => track.kind !== "asr") ?? own[0])?.vssId;
}

/**
 * Same-origin path and query of a baseUrl, so the request goes to the page's own host
 * (www.youtube.com or m.youtube.com) and needs no host permission. The "fmt" parameter is kept:
 * YouTube answers with XML either way (fmt=json3 was ignored in a check on 2026-12-02).
 */
export function sameOriginPath(baseUrl: string): string | null {
  try {
    const url = new URL(baseUrl, "https://www.youtube.com");
    if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
    return url.pathname + url.search;
  } catch {
    return null;
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
const ENTITY = /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi;

function decodeOnce(text: string): string {
  return text.replace(ENTITY, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/**
 * Decodes XML/HTML entities. A second pass runs when entities are still left, because some caption
 * files escape text twice ("&amp;#39;"); youtube-transcript-api also unescapes after XML parsing.
 */
export function decodeEntities(text: string): string {
  const once = decodeOnce(text);
  return /&(#x[0-9a-f]+|#\d+|[a-z]+);/i.test(once) ? decodeOnce(once) : once;
}

/** Reads a numeric attribute out of an opening tag's attribute text. */
function attribute(attributes: string, name: string): number | null {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`).exec(attributes);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Caption lines from a timedtext XML body, with a small regex parser (works in node and under
 * YouTube's Trusted Types rules, where DOMParser throws in the page's own world).
 * Format 3: <p t="ms" d="ms">text</p>; auto-generated tracks wrap each word in <s>, whose texts are
 * joined. The older format, <text start="s" dur="s">, is read too. Start times are seconds and may
 * have fractions.
 */
export function parseTimedTextXml(input: string): CaptionLine[] {
  // Empty self-closing elements (<p t="1"/>) would otherwise swallow the next element.
  const xml = input.replace(/<(p|text)\b[^>]*\/>/g, "");
  const raw: RawLine[] = [];
  const format3 = /<p\b([^>]*)>([\s\S]*?)<\/p>/g;
  for (const match of xml.matchAll(format3)) {
    const ms = attribute(match[1], "t");
    raw.push({ start: ms === null ? null : ms / 1000, text: innerText(match[2]) });
  }
  if (raw.length === 0) {
    const legacy = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
    for (const match of xml.matchAll(legacy)) {
      raw.push({ start: attribute(match[1], "start"), text: innerText(match[2]) });
    }
  }
  return toCaptionLines(raw);
}

/** Text of an element's inner XML: <br> becomes a space, other tags (like <s>) are dropped, entities decoded. */
function innerText(innerXml: string): string {
  return decodeEntities(innerXml.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, ""));
}

/** The DOMParser constructor shape we need, so a test or the browser can hand one in. */
export type DomParserLike = new () => { parseFromString(text: string, type: "text/xml"): Document };

/**
 * Same result as parseTimedTextXml, using a real XML parser when one is given and allowed.
 * Falls back to the regex parser when there is none, when it throws (Trusted Types on YouTube
 * blocks DOMParser in the page's own world) or when the XML does not parse.
 */
export function parseTimedText(xml: string, Parser?: DomParserLike): CaptionLine[] {
  if (!Parser) return parseTimedTextXml(xml);
  let doc: Document;
  try {
    doc = new Parser().parseFromString(xml, "text/xml");
  } catch {
    return parseTimedTextXml(xml);
  }
  if (doc.getElementsByTagName("parsererror").length > 0) return parseTimedTextXml(xml);

  const raw: RawLine[] = [];
  for (const p of Array.from(doc.getElementsByTagName("p"))) {
    const ms = Number(p.getAttribute("t"));
    raw.push({ start: p.hasAttribute("t") && Number.isFinite(ms) ? ms / 1000 : null, text: domText(p) });
  }
  if (raw.length === 0) {
    for (const text of Array.from(doc.getElementsByTagName("text"))) {
      const seconds = Number(text.getAttribute("start"));
      raw.push({ start: text.hasAttribute("start") && Number.isFinite(seconds) ? seconds : null, text: domText(text) });
    }
  }
  return toCaptionLines(raw);
}

/** Element text with <br> as a space. The XML parser already decoded one level of entities. */
function domText(element: Element): string {
  let text = "";
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === 1 && (node as Element).tagName.toLowerCase() === "br") text += " ";
    else text += node.textContent ?? "";
  }
  return decodeEntities(text);
}

/** Settings the fetch needs, passed in so this file holds no settings of its own. */
export interface TimedTextOptions {
  playerUrl: string;
  clientName: string;
  clientVersion: string;
  language: string;
  /** A track a person wrote in `language` comes before the video's own language (`captionsContent.preferWrittenEnglish`). */
  preferWritten?: boolean;
  /** Each of the two requests gives up after this long (milliseconds). Missing: no limit. */
  timeoutMs?: number;
  /** Stops both requests early, for example when the other caption route already answered. */
  signal?: AbortSignal;
}

/** The options' abort signal joined with their time limit, fresh for each request. */
function requestSignal(options: TimedTextOptions): AbortSignal | undefined {
  const signals = [options.signal, options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined].filter(
    (one): one is AbortSignal => one !== undefined,
  );
  return signals.length > 1 ? AbortSignal.any(signals) : signals[0];
}

/**
 * The player response that lists the video's caption tracks and its spoken language (the Android client: the web
 * client's answer to a request from the content script is "unplayable", with no tracks, as seen on 2026-12-03).
 * null when YouTube refuses or answers for another video. Never throws.
 */
export async function fetchTrackList(videoId: string, options: TimedTextOptions): Promise<unknown> {
  try {
    const response = await fetch(options.playerUrl, {
      method: "POST",
      signal: requestSignal(options),
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        context: {
          client: { clientName: options.clientName, clientVersion: options.clientVersion, hl: options.language },
        },
        videoId,
      }),
    });
    if (!response.ok) return null;
    const player: unknown = await response.json();
    // The answer must be for the video asked about; a stale or redirected answer is worse than none.
    return (player as { videoDetails?: { videoId?: unknown } } | null)?.videoDetails?.videoId === videoId ? player : null;
  } catch {
    return null;
  }
}

/**
 * Caption lines through the caption track file, in the video's own language (`pickOwnTrack`), else English.
 * Empty when the video has no usable track
 * or YouTube refuses. Never throws. Uses only fetch, so it works from the content script's isolated world.
 * `trackList`: a `fetchTrackList` answer already on its way (the transcript panel uses the same one).
 */
export async function fetchTimedTextCaptions(videoId: string, options: TimedTextOptions, trackList?: Promise<unknown>): Promise<CaptionLine[]> {
  try {
    const player = await (trackList ?? fetchTrackList(videoId, options));
    if (!player || options.signal?.aborted) return [];
    const track = pickOwnTrack(captionTracks(player), spokenLanguage(player), options.language, options.preferWritten);
    const path = track && sameOriginPath(track.baseUrl);
    if (!path) return [];
    const file = await fetch(path, { credentials: "omit", signal: requestSignal(options) });
    if (!file.ok) return [];
    const xml = await file.text();
    return parseTimedText(xml, typeof DOMParser === "function" ? DOMParser : undefined);
  } catch {
    return [];
  }
}
