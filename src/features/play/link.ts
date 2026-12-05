// The phone play link: one video's saved version, self-contained, in a URL fragment
// (`https://<host>/play/#p=1&v=<id>&t=<title>&s=<segments>`). The fragment never reaches a server, and the phone
// has no cut, so the link carries everything: the video id, its title, and the segments in play order with their
// start, end, speed and a short move name. Pure: no DOM. Reading never throws; a bad link gives a `problem`.
//
// Fields, joined by "&" (order does not matter; unknown fields are ignored):
//   p=1          link format (`playSettings.linkFormat`)
//   v=<id>       the YouTube video id (11 characters)
//   t=<title>    the video title, encoded (see `encodeText`)
//   e=1          present when this is "my version", that is, it plays differently from the original cut
//   s=<seg>,<seg>,...  segments in play order:
//     a part:    "<start>-<end>:<name>" or "<start>-<end>-<speed>:<name>"
//     a repeat:  "_<k>" or "_<k>-<speed>": the same part as segment k (counting from 0), its own speed
//   times are tenths of a second in base 36; speed is hundredths in base 36 (0.85× is 85 = "2d"), left out at 1×.
//   x=<name>,<name>,...  optional: the moves of the cut that never play (skipped), in cut order, so the page can
//                say "Intro: Skipped". Added 2026-12-05 without a format bump: an older page ignores it, and a link
//                without it reads as "nothing skipped". Left out when it would push the link past `linkBudget`.
// Text is encodeURIComponent with spaces as "+", so ",", ":", "&" and "+" in a name or title can never be read as
// separators.

import { playOrder, clampSpeed } from "../edit";
import type { VideoVersion } from "../edit";
import type { Move } from "../../shared/types";
import { playSettings } from "./content";

/** One stretch of video to play. */
export interface PlaySegment {
  /** Seconds from the start of the video. */
  start: number;
  end: number;
  speed: number;
  name: string;
}

/** Everything the play page needs for one video. */
export interface PlayPlan {
  videoId: string;
  title: string;
  /** True when this plays differently from the original cut ("My version"). */
  edited: boolean;
  segments: PlaySegment[];
  /** Names of the cut's moves that never play, in cut order. Empty or missing when none (or the link did not say). */
  skipped?: string[];
}

export type PlayRead = { ok: true; plan: PlayPlan } | { ok: false; problem: string };
export type PlayMade = { ok: true; text: string } | { ok: false; problem: string };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const BASE36 = /^[0-9a-z]{1,8}$/;

/** Cut to `most` characters (whole characters, so an emoji or a Chinese character is never split), ending in "…". */
export function shorten(text: string, most: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const chars = [...clean];
  return chars.length <= most ? clean : `${chars.slice(0, most - 1).join("").trimEnd()}…`;
}

const encodeText = (text: string): string => encodeURIComponent(text).replace(/%20/g, "+");
const decodeText = (text: string): string | null => {
  try {
    return decodeURIComponent(text.replace(/\+/g, "%20"));
  } catch {
    return null;
  }
};

const tenths = (seconds: number): string => Math.round(seconds * 10).toString(36);
const speedPart = (speed: number): string => {
  const hundredths = Math.round(clampSpeed(speed) * 100);
  return hundredths === 100 ? "" : `-${hundredths.toString(36)}`;
};
const readNumber = (text: string | undefined): number | null =>
  text !== undefined && BASE36.test(text) ? parseInt(text, 36) : null;

/**
 * One video's fields (`v`, `t`, `e`, `s` and, when asked, `x`), each name followed by `suffix` ("" in a one-video
 * link, "0", "1"… in a workout link), or a problem when the plan cannot be written.
 */
export function planFields(plan: PlayPlan, suffix = "", withSkipped = true): { ok: true; fields: string[] } | { ok: false; problem: string } {
  if (!VIDEO_ID.test(plan.videoId)) return { ok: false, problem: "the video id is not a YouTube id" };
  if (plan.segments.length === 0) return { ok: false, problem: "nothing to play: every move is removed" };
  if (plan.segments.length > playSettings.maxSegments) {
    return { ok: false, problem: `too many parts (${plan.segments.length}, most is ${playSettings.maxSegments})` };
  }

  const parts: string[] = [];
  const firstOf = new Map<string, number>();
  for (const [i, seg] of plan.segments.entries()) {
    if (!(seg.start >= 0 && seg.end > seg.start)) return { ok: false, problem: `part ${i + 1} has bad times` };
    const times = `${tenths(seg.start)}-${tenths(seg.end)}`;
    const earlier = firstOf.get(times);
    if (earlier !== undefined) {
      parts.push(`_${earlier.toString(36)}${speedPart(seg.speed)}`);
      continue;
    }
    firstOf.set(times, i);
    parts.push(`${times}${speedPart(seg.speed)}:${encodeText(shorten(seg.name, playSettings.maxName))}`);
  }

  const fields = [`v${suffix}=${plan.videoId}`, `t${suffix}=${encodeText(shorten(plan.title, playSettings.maxTitle))}`];
  if (plan.edited) fields.push(`e${suffix}=1`);
  fields.push(`s${suffix}=${parts.join(",")}`);
  const skipped = (plan.skipped ?? []).slice(0, playSettings.maxSkipped);
  if (withSkipped && skipped.length > 0) {
    fields.push(`x${suffix}=${skipped.map((name) => encodeText(shorten(name, playSettings.maxName))).join(",")}`);
  }
  return { ok: true, fields };
}

/** The plan as a URL fragment (no "#"), or a problem when it cannot be made. */
export function encodePlay(plan: PlayPlan): PlayMade {
  const full = planFields(plan);
  if (!full.ok) return full;
  const head = `p=${playSettings.linkFormat}`;
  let text = [head, ...full.fields].join("&");
  if (text.length > playSettings.linkBudget && (plan.skipped ?? []).length > 0) {
    const bare = planFields(plan, "", false);
    if (bare.ok) text = [head, ...bare.fields].join("&");
  }
  if (text.length > playSettings.maxLength) {
    return { ok: false, problem: `the link is too long (${text.length}, most is ${playSettings.maxLength})` };
  }
  return { ok: true, text };
}

function readSegments(text: string): PlaySegment[] | string {
  const parts = text.split(",");
  if (parts.length > playSettings.maxSegments) return "the link has too many parts";
  const segments: PlaySegment[] = [];
  for (const [i, part] of parts.entries()) {
    const bad = `part ${i + 1} of the link cannot be read`;
    if (part.startsWith("_")) {
      const [placeText, speedText, ...rest] = part.slice(1).split("-");
      const place = readNumber(placeText);
      const speed = speedText === undefined ? 100 : readNumber(speedText);
      if (rest.length > 0 || place === null || speed === null || place >= segments.length) return bad;
      segments.push({ ...segments[place], speed: clampSpeed(speed / 100) });
      continue;
    }
    const colon = part.indexOf(":");
    if (colon === -1) return bad;
    const [startText, endText, speedText, ...rest] = part.slice(0, colon).split("-");
    const start = readNumber(startText);
    const end = readNumber(endText);
    const speed = speedText === undefined ? 100 : readNumber(speedText);
    const name = decodeText(part.slice(colon + 1));
    if (rest.length > 0 || start === null || end === null || speed === null || name === null || end <= start) return bad;
    segments.push({
      start: start / 10,
      end: end / 10,
      speed: clampSpeed(speed / 100),
      name: shorten(name, playSettings.maxName),
    });
  }
  return segments;
}

/** A fragment's fields by name (with or without "#"), or a problem when it is not a string or too long. */
export function readFields(hash: unknown): Map<string, string> | string {
  if (typeof hash !== "string") return "the link has no video in it";
  const text = hash.replace(/^#/, "");
  if (text.length > playSettings.maxLength) return "the link is too long";
  const fields = new Map<string, string>();
  for (const field of text.split("&")) {
    const eq = field.indexOf("=");
    if (eq > 0) fields.set(field.slice(0, eq), field.slice(eq + 1));
  }
  return fields;
}

/** One video's plan read from fields named with `suffix` (see `planFields`), or why it cannot be read. */
export function readPlan(fields: Map<string, string>, suffix = ""): PlayRead {
  const videoId = fields.get(`v${suffix}`) ?? "";
  if (!VIDEO_ID.test(videoId)) return { ok: false, problem: "the link's video id cannot be read" };
  const title = decodeText(fields.get(`t${suffix}`) ?? "");
  const segments = readSegments(fields.get(`s${suffix}`) ?? "");
  if (typeof segments === "string") return { ok: false, problem: segments };
  // Skipped names are only shown, never played: one that cannot be read is left out rather than failing the link.
  const skipped = readNames(fields.get(`x${suffix}`), playSettings.maxSkipped);
  return {
    ok: true,
    plan: {
      videoId,
      title: shorten(title || "Your workout", playSettings.maxTitle),
      edited: fields.get(`e${suffix}`) === "1",
      segments,
      skipped,
    },
  };
}

/** A comma list of encoded names, each shortened; one that cannot be read is left out. */
export function readNames(text: string | undefined, most: number, longest = playSettings.maxName): string[] {
  return (text ?? "")
    .split(",")
    .slice(0, most)
    .map((name) => decodeText(name))
    .filter((name): name is string => !!name && name.trim() !== "")
    .map((name) => shorten(name, longest));
}

/** Names written as a comma list for a link field. */
export const writeNames = (names: string[], longest = playSettings.maxName): string =>
  names.map((name) => encodeText(shorten(name, longest))).join(",");

/** Text written for a link field (spaces as "+"). */
export const writeText = (value: string, longest: number): string => encodeText(shorten(value, longest));
/** Text read from a link field, or null when it cannot be read. */
export const readText = (value: string | undefined): string | null => decodeText(value ?? "");

/** A fragment (with or without "#", e.g. `location.hash`) read back into a plan, or why it cannot be read. */
export function decodePlay(hash: unknown): PlayRead {
  const fields = readFields(hash);
  if (typeof fields === "string") return { ok: false, problem: fields };
  const format = fields.get("p");
  if (format === undefined) return { ok: false, problem: "the link has no video in it" };
  if (format !== String(playSettings.linkFormat)) {
    return { ok: false, problem: `the link was made by another version of Unrush (format ${format.slice(0, 8)})` };
  }
  return readPlan(fields);
}

const sameSegments = (a: PlaySegment[], b: PlaySegment[]): boolean =>
  a.length === b.length &&
  a.every((seg, i) => seg.start === b[i].start && seg.end === b[i].end && seg.speed === b[i].speed);

/**
 * The plan for one video from the extension's own data: its cut (`moves`) and saved version (or null for the plain
 * cut). Segments come from `playOrder`, so removed moves are left out, copies play again and each has its speed.
 * `edited` is true when that differs from the plain cut; `skipped` names the moves that never play.
 */
export function planFrom(videoId: string, title: string, moves: Move[], version: VideoVersion | null): PlayPlan {
  const pick = ({ start, end, speed, name }: PlaySegment): PlaySegment => ({ start, end, speed, name });
  const order = playOrder(moves, version).segments;
  const segments = order.map(pick);
  const original = playOrder(moves, null).segments.map(pick);
  const playing = new Set(order.map((seg) => seg.moveIndex));
  const skipped = moves.filter((_, i) => !playing.has(i)).map((move) => move.name);
  return { videoId, title, edited: !sameSegments(segments, original), segments, skipped };
}

/** The play page's address with the plan in its fragment, e.g. `playUrl("https://example.com/play/", plan)`. */
export function playUrl(pageUrl: string, plan: PlayPlan): PlayMade {
  const made = encodePlay(plan);
  if (!made.ok) return made;
  return { ok: true, text: `${pageUrl.replace(/#.*$/, "")}#${made.text}` };
}

/** Seconds the plan takes to play, each part at its own speed. */
export const planSeconds = (plan: PlayPlan): number =>
  plan.segments.reduce((sum, seg) => sum + (seg.end - seg.start) / seg.speed, 0);
