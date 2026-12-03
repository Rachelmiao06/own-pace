// Pure functions that turn YouTube's JSON (and page text) into our shared types.
// No DOM and no network here, so all of it is unit tested with real captured samples.
import type { CaptionLine, Chapter } from "../../shared/types";

type Json = Record<string, unknown>;

/** Safe property walk: YouTube's JSON is deep and changes shape without notice. */
function dig(value: unknown, ...path: (string | number)[]): unknown {
  let current: unknown = value;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Json)[key as string];
  }
  return current;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The video id from a watch URL, or null on any other page. */
export function videoIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.pathname !== "/watch") return null;
    const id = parsed.searchParams.get("v");
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * The `params` value the transcript panel request needs. It is a tiny protobuf message that
 * only wraps the video id, so we build it ourselves instead of reading it from page data,
 * which goes stale when the user moves to another video without a page reload.
 * Checked against the value YouTube itself sent for vNyJuQuuMC8: "qgkPCgt2TnlKdVF1dU1DOBgB".
 */
export function buildTranscriptParams(videoId: string, track?: string): string {
  const bytes = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));
  const idBytes = bytes(videoId);
  // inner message: field 1 = video id (string), field 3 = 1, and field 6 = the caption track ("a.ja", ".fr") when
  // one is asked for (seen in the panel's own continuation token, 2026-12-03). Without it YouTube picks its default
  // track, which is English whenever the creator uploaded English captions.
  const trackBytes = track ? bytes(track) : [];
  const inner = [0x0a, idBytes.length, ...idBytes, 0x18, 0x01, ...(track ? [0x32, trackBytes.length, ...trackBytes] : [])];
  // outer message: field 149 wraps the inner message
  const outer = [0xaa, 0x09, inner.length, ...inner];
  return btoa(String.fromCharCode(...outer));
}

/** "1:02" -> 62, "1:02:03" -> 3723. null when the text is not a timestamp. */
export function parseTimestamp(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(:\d{1,2}){1,2}$/.test(trimmed)) return null;
  return trimmed.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** One raw line before sorting and numbering. */
export interface RawLine {
  start: number | null;
  text: string;
}

/** Drops unusable lines, sorts by time and numbers the rest. */
export function toCaptionLines(raw: RawLine[]): CaptionLine[] {
  return raw
    .map((line) => ({ start: line.start, text: cleanText(line.text) }))
    .filter((line): line is { start: number; text: string } => line.start !== null && line.text !== "")
    .sort((a, b) => a.start - b.start)
    .map((line, index) => ({ index, start: line.start, text: line.text }));
}

/**
 * Caption lines from the transcript panel response (/youtubei/v1/get_panel).
 * The panel is a list of sections, each a list of lines. Start times are whole seconds.
 * Section headers are ignored: YouTube invents sections even for videos without chapters.
 */
export function parseTranscriptPanel(response: unknown): CaptionLine[] {
  const sections = asArray(
    dig(response, "content", "engagementPanelSectionListRenderer", "content", "sectionListRenderer", "contents"),
  );
  const raw: RawLine[] = [];
  for (const section of sections) {
    for (const entry of asArray(dig(section, "itemSectionRenderer", "contents"))) {
      const item = dig(entry, "macroMarkersPanelItemViewModel");
      const line = dig(item, "item", "timelineItemViewModel");
      if (!line) continue;
      const text = asArray(dig(line, "contentItems"))
        .map((part) => dig(part, "transcriptSegmentViewModel", "simpleText"))
        .filter((part): part is string => typeof part === "string")
        .join(" ");
      // The jump target is a number; the label ("1:02") is the backup.
      const seconds = dig(item, "onTap", "innertubeCommand", "watchEndpoint", "startTimeSeconds");
      const label = dig(line, "timestamp");
      const start =
        typeof seconds === "number" ? seconds : typeof label === "string" ? parseTimestamp(label) : null;
      raw.push({ start, text });
    }
  }
  return toCaptionLines(raw);
}

/**
 * Chapters from the watch page data (/youtubei/v1/next). YouTube keeps several marker lists:
 * the creator's own chapters and, on most videos, chapters it generated itself.
 */
export function parseChapters(
  response: unknown,
  options: { creatorKey: string; autoKey: string; useAuto: boolean },
): Chapter[] {
  const markersMap = asArray(
    dig(
      response,
      "playerOverlays",
      "playerOverlayRenderer",
      "decoratedPlayerBarRenderer",
      "decoratedPlayerBarRenderer",
      "playerBar",
      "multiMarkersPlayerBarRenderer",
      "markersMap",
    ),
  );
  const read = (key: string): Chapter[] => {
    const entry = markersMap.find((marker) => dig(marker, "key") === key);
    const chapters: Chapter[] = [];
    for (const chapter of asArray(dig(entry, "value", "chapters"))) {
      const title = dig(chapter, "chapterRenderer", "title", "simpleText");
      const millis = Number(dig(chapter, "chapterRenderer", "timeRangeStartMillis"));
      if (typeof title !== "string" || !Number.isFinite(millis)) continue;
      chapters.push({ title: cleanText(title), start: millis / 1000 });
    }
    return chapters.sort((a, b) => a.start - b.start);
  };
  const creator = read(options.creatorKey);
  if (creator.length > 0 || !options.useAuto) return creator;
  return read(options.autoKey);
}

/**
 * Title, length and creator name from the player response (/youtubei/v1/player). null when it is for
 * another video. The creator name is optional: a missing or empty one leaves `author` out.
 */
export function parseVideoDetails(
  response: unknown,
  videoId: string,
): { title: string; duration: number; author?: string } | null {
  const details = dig(response, "videoDetails");
  if (dig(details, "videoId") !== videoId) return null;
  const title = dig(details, "title");
  const duration = Number(dig(details, "lengthSeconds"));
  if (typeof title !== "string" || !Number.isFinite(duration)) return null;
  const author = dig(details, "author");
  const cleanAuthor = typeof author === "string" ? cleanText(author) : "";
  return cleanAuthor ? { title, duration, author: cleanAuthor } : { title, duration };
}

/** The YouTube web client version, found in the text of the page's inline scripts. */
export function findClientVersion(scriptText: string): string | null {
  return /"INNERTUBE_CLIENT_VERSION":"([\w.]+)"/.exec(scriptText)?.[1] ?? null;
}

/** "Some video - YouTube" or "(3) Some video - YouTube" -> "Some video". */
export function titleFromTabTitle(tabTitle: string, suffix: string): string {
  const withoutCount = tabTitle.replace(/^\(\d+\)\s*/, "");
  return withoutCount.endsWith(suffix) ? withoutCount.slice(0, -suffix.length) : withoutCount;
}
