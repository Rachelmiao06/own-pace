// Chapters read from timestamps the creator typed into the video description, used only when
// YouTube itself returned no chapters (neither the creator's nor its own auto chapters).
//
// Idea from yt-dlp (https://github.com/yt-dlp/yt-dlp, Unlicense), `_extract_chapters_from_description`
// in yt_dlp/extractor/common.py: a chapter line starts or ends with a timestamp, and "timestamp
// first" lines are tried before "timestamp last" lines, never mixed. Written fresh here, with
// stricter rules than yt-dlp (YouTube's own rules that the list starts at 0:00, has at least 3 entries,
// each at least 10 s long, strictly increasing, and an empty result instead of a partial list).
import type { Chapter } from "../../shared/types";

/** YouTube shows description chapters only when there are at least this many. */
export const MIN_DESCRIPTION_CHAPTERS = 3;

/** YouTube requires every chapter, the last one included, to be at least this many seconds long. */
export const MIN_CHAPTER_SECONDS = 10;

// m:ss, mm:ss or h:mm:ss (any number of hours).
const TIME = String.raw`(?:\d+:[0-5]\d|\d{1,2}):[0-5]\d`;
// Separators and bullets allowed around a title or before a timestamp. Emoji joiners and
// variation selectors are listed outside the character class so emoji like "➡️" are stripped whole.
const EDGE = String.raw`(?:[\s\-–—|:•·*>~.,;\p{Extended_Pictographic}]|\u{FE0F}|\u{200D}|\u{20E3})`;

// "0:00 Intro", "• 0:00 - Intro", "(0:00) Intro", "🧘 0:00 | Intro".
const TIME_FIRST = new RegExp(String.raw`^${EDGE}*[(\[]?(${TIME})[)\]]?(?=[\s\-–—|:•·]|$)(.*)$`, "u");
// "Intro - 0:00", "Intro (0:00)", "Intro 0:00".
const TIME_LAST = new RegExp(String.raw`^(.*?)(?:^|[\s\-–—|:•·(\[])[(\[]?(${TIME})[)\]]?[\s.]*$`, "u");

const EDGES = new RegExp(String.raw`^${EDGE}+|${EDGE}+$`, "gu");

/** "1:02" -> 62, "1:02:03" -> 3723. */
function toSeconds(time: string): number {
  return time.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** Removes separators, bullets and emoji from both ends and squeezes inner spaces. */
export function cleanChapterTitle(title: string): string {
  return title.replace(EDGES, "").replace(/\s+/g, " ").trim();
}

/** Keeps the list only if it follows every rule; otherwise returns []. */
function validate(chapters: Chapter[], duration: number): Chapter[] {
  if (chapters.length < MIN_DESCRIPTION_CHAPTERS) return [];
  if (chapters[0].start !== 0) return [];
  for (let i = 0; i < chapters.length; i++) {
    if (chapters[i].start >= duration) return [];
    if (i > 0 && chapters[i].start <= chapters[i - 1].start) return [];
    // Like YouTube: one chapter under 10 s and the whole list is refused.
    const end = i + 1 < chapters.length ? chapters[i + 1].start : duration;
    if (end - chapters[i].start < MIN_CHAPTER_SECONDS) return [];
  }
  return chapters;
}

function collect(lines: string[], pattern: RegExp, timeGroup: 1 | 2): Chapter[] {
  const titleGroup = timeGroup === 1 ? 2 : 1;
  const chapters: Chapter[] = [];
  for (const line of lines) {
    const match = pattern.exec(line);
    if (!match) continue;
    const title = cleanChapterTitle(match[titleGroup]);
    if (title === "") continue;
    chapters.push({ title, start: toSeconds(match[timeGroup]) });
  }
  return chapters;
}

/**
 * Chapters from timestamps in a video description. Every line that starts (or, failing that, ends)
 * with a timestamp and has a title on the same line counts. The list must start at 0:00, have at
 * least 3 entries, rise strictly, give every chapter at least 10 s (the last one runs to `duration`)
 * and stay below `duration` (seconds); otherwise the result is [].
 * Timestamps in the middle of a sentence are ignored.
 */
export function parseDescriptionChapters(description: string, duration: number): Chapter[] {
  if (!description || !Number.isFinite(duration) || duration <= 0) return [];
  const lines = description.split(/\r?\n/);
  const first = validate(collect(lines, TIME_FIRST, 1), duration);
  if (first.length > 0) return first;
  return validate(collect(lines, TIME_LAST, 2), duration);
}

/**
 * The description from the player response (/youtubei/v1/player): `videoDetails.shortDescription`,
 * despite the name the full text. "" when missing or when the response is for another video.
 */
export function descriptionFromPlayer(response: unknown, videoId: string): string {
  if (response === null || typeof response !== "object") return "";
  const details = (response as { videoDetails?: unknown }).videoDetails;
  if (details === null || typeof details !== "object") return "";
  const { videoId: id, shortDescription } = details as { videoId?: unknown; shortDescription?: unknown };
  return id === videoId && typeof shortDescription === "string" ? shortDescription : "";
}
