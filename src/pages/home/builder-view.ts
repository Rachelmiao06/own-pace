// Pure decisions for the class builder on the home page (issue #31): how wide each video's block is, how the
// scrubber maps a point to a video and time (or a rest), what a dropped or pasted link is, and the class length.
// No DOM and no chrome.*, so all of it is unit tested.

import { classLength, formatClock, parseVideoInput, type ClassLength, type ParsedVideo, type WorkoutClass } from "../../features/classes";
import type { Segment, VideoVersion } from "../../features/edit";
import { builderSettings, builderText, homeSettings, libraryText } from "./content";

// --- Widths -----------------------------------------------------------------------------------

/**
 * Flex weights for the strip: each block as wide as its video plays, in seconds. A length not known yet (0) is drawn
 * as `unknownBlockSeconds`, and a short video at least `minBlockSeconds`, so every block can show its cover.
 */
export function blockWeights(seconds: number[]): number[] {
  return seconds.map((s) => Math.max(s > 0 ? s : builderSettings.unknownBlockSeconds, builderSettings.minBlockSeconds));
}

// --- Timeline and scrubber ----------------------------------------------------------------------

export type Span =
  | { kind: "video"; index: number; start: number; end: number }
  | { kind: "rest"; before: number; start: number; end: number };

export interface Timeline {
  spans: Span[];
  /** Seconds of the whole class, rests included. */
  total: number;
}

/**
 * The class laid out in time: each video for as long as it plays, a rest between two videos (not after the last).
 * A video of unknown length takes `unknownBlockSeconds`, as on the strip, so it can still be scrubbed to.
 */
export function buildTimeline(seconds: number[], restSeconds: number): Timeline {
  const spans: Span[] = [];
  let at = 0;
  seconds.forEach((s, index) => {
    if (index > 0 && restSeconds > 0) {
      spans.push({ kind: "rest", before: index, start: at, end: at + restSeconds });
      at += restSeconds;
    }
    const length = s > 0 ? s : builderSettings.unknownBlockSeconds;
    spans.push({ kind: "video", index, start: at, end: at + length });
    at += length;
  });
  return { spans, total: at };
}

export type ScrubPoint =
  | { kind: "video"; index: number; /** Seconds into this video's version. */ offset: number; at: number }
  | { kind: "rest"; before: number; /** Seconds of rest still to go. */ left: number; at: number };

/** What is playing at `fraction` (0 = start of the class, 1 = end). Null for an empty class. */
export function pointAt(timeline: Timeline, fraction: number): ScrubPoint | null {
  if (timeline.spans.length === 0 || timeline.total <= 0) return null;
  const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  const at = f * timeline.total;
  const span = timeline.spans.find((s) => at < s.end) ?? timeline.spans[timeline.spans.length - 1];
  if (span.kind === "rest") return { kind: "rest", before: span.before, left: span.end - at, at };
  return { kind: "video", index: span.index, offset: Math.min(at, span.end) - span.start, at };
}

/** Where a video starts on the scrubber, 0..1 (to put the thumb on the selected video). */
export function startFraction(timeline: Timeline, index: number): number {
  const span = timeline.spans.find((s) => s.kind === "video" && s.index === index);
  return span && timeline.total > 0 ? span.start / timeline.total : 0;
}

/** The scrubber's line: "2 · Hip opener · 4:05", or "Rest · 0:20". */
export function scrubLabel(point: ScrubPoint | null, titles: string[]): string {
  if (!point) return "";
  if (point.kind === "rest") return builderText.scrubRest(formatClock(point.left));
  return builderText.scrubVideo(point.index + 1, titles[point.index] ?? "", formatClock(point.offset));
}

/** The place in the play order that is playing `offset` seconds into a version (each part at its speed), or -1. */
export function segmentAt(segments: Segment[], offset: number): number {
  let at = 0;
  for (let i = 0; i < segments.length; i++) {
    const { start, end, speed } = segments[i];
    at += Math.max(0, end - start) / (speed || 1);
    if (offset < at) return i;
  }
  return segments.length > 0 ? segments.length - 1 : -1;
}

// --- Links --------------------------------------------------------------------------------------

/**
 * The video in a drop or a paste. `uriList` is the `text/uri-list` data (comment lines start with "#"), `plain`
 * the `text/plain` data; the first link wins. Read with the classes feature's `parseVideoInput`, so a drop, a paste
 * and the card all accept the same links. Nothing usable gives a kind reason.
 */
export function readDroppedLink(uriList: string, plain: string): ParsedVideo {
  const fromList = uriList
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line !== "" && !line.startsWith("#"));
  const text = (fromList ?? plain.trim().split(/\s+/)[0] ?? "").trim();
  if (text === "") return { ok: false, problem: builderText.noLink };
  return parseVideoInput(text);
}

/** The new place for a video moved one step left (-1) or right (+1) by keyboard, or null at either end. */
export function stripKeyMove(key: string, index: number, total: number): number | null {
  const delta = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
  const to = index + delta;
  return delta !== 0 && to >= 0 && to < total ? to : null;
}

// --- Blocks and length --------------------------------------------------------------------------

/** Facts about a video known from elsewhere on this computer (the card's "My versions" list). */
export interface KnownVideo {
  title: string;
  author: string;
  durationSeconds: number;
}

export interface BlockView {
  videoId: string;
  title: string;
  creator: string;
  /** "12:30", or a dash when not known yet. */
  length: string;
  lengthKnown: boolean;
  cover: string;
  weight: number;
}

/** The blocks of the strip, in class order. `lengths` from `classLength(...).items`. */
export function blockViews(cls: WorkoutClass, length: ClassLength, known: Record<string, KnownVideo>): BlockView[] {
  const weights = blockWeights(length.items.map((item) => item.seconds));
  return cls.items.map((item, i) => {
    const info = known[item.videoId];
    const seconds = length.items[i]?.seconds ?? 0;
    return {
      videoId: item.videoId,
      title: item.title.trim() || info?.title.trim() || builderText.untitled,
      creator: item.creator || info?.author || "",
      length: seconds > 0 ? formatClock(seconds) : builderText.unknownLength,
      lengthKnown: seconds > 0,
      cover: homeSettings.coverUrl(item.videoId),
      weight: weights[i],
    };
  });
}

/**
 * The class length on the builder: each video as my version when one is saved (removed parts out, copies in,
 * speed applied), else the whole video, plus the rests between videos. Uses the classes feature's `classLength`.
 * A video known only from the card's list (no length on the class item) borrows that length.
 */
export function builderLength(
  cls: WorkoutClass,
  versions: Record<string, VideoVersion | null | undefined>,
  known: Record<string, KnownVideo>,
): ClassLength {
  const filled: WorkoutClass = {
    ...cls,
    items: cls.items.map((item) =>
      item.durationSeconds > 0 ? item : { ...item, durationSeconds: known[item.videoId]?.durationSeconds ?? 0 },
    ),
  };
  return classLength(filled, versions);
}

/** "3 videos · 42 min with rests"; "at least" while a length is not known. */
export function builderMeta(cls: WorkoutClass, length: ClassLength): string {
  const videos = libraryText.videos(cls.items.length);
  if (cls.items.length === 0) return videos;
  const text = libraryText.length(Math.round(length.totalSeconds / 60), length.incomplete);
  return builderText.meta(videos, text, length.restSeconds > 0);
}

/**
 * The "changed moves" count to save for the card's "My versions" list after an edit here. A version read on this
 * page has lost which parts are talk, so a fresh count would call every removed talk part a change. Moving the old
 * count by the difference keeps the card's number right (the talk parts count the same before and after).
 */
export function adjustedChanged(oldChanged: number | undefined, before: number, after: number): number {
  if (oldChanged === undefined) return after;
  return Math.max(0, oldChanged + after - before);
}
