// Sharing "my version" by link: the version is packed into a short code in the YouTube link's fragment
// (`https://www.youtube.com/watch?v=<id>#unrush=<code>`). No server and no account: a friend with the extension
// opens the same edit; without it the link is just the video, since YouTube never sees the fragment.
// Pure: no chrome.* and no DOM. Reading never throws; a bad code gives the plain cut and a `problem` note.
//
// The code is "<format>.<step>.<step>...", each step in my play order:
//   a move from the cut: "<start>-<end>" or "<start>-<end>-<flags>"  (times in tenths of a second, base 36)
//   a copy:              "_<n>" or "_<n>-<flags>"  (n = which move from the cut, counting from 0 in code order)
//   flags (base 36) = removed (1 or 0) + 2 × the speed in hundredths (0.85× is 85, so flags 170 = "4q"); left out
//   when it is the default (not removed, normal speed). Never more than two characters for 0.5× to 1.5×.
// Format 1 codes (made before the speed slider) are still read: there the flags held 2 × the speed's place in
// `editSettings.oldShareSpeeds` (0.75, 1, 1.25) instead of its hundredths.
// Move names are not in the code: the friend's own cut gives the names, and moves are matched by their times.

import type { Move } from "../../shared/types";
import { editSettings } from "./content";
import { clampSpeed, createVersion, idMaker, reconcile, roundsOf } from "./engine";
import type { Reconciled, VersionStep, VideoVersion } from "./types";

/** What reading a share code gives back. */
export interface SharedResult extends Reconciled {
  /** True when the code was read. False means `version` is the plain cut of the current moves. */
  fromShared: boolean;
  /** Set when the code could not be read; it was ignored. */
  problem?: string;
}

export type ShareOutcome = { ok: true; text: string } | { ok: false; problem: string };

/** The share code formats this version can read: the current one and format 1 (three speeds). */
type ShareFormat = 1 | 2;

const hundredths = (speed: number): number => Math.round(clampSpeed(speed) * 100);
const defaultFlags = (format: ShareFormat): number =>
  format === 1
    ? 2 * editSettings.oldShareSpeeds.indexOf(editSettings.defaultSpeed)
    : 2 * hundredths(editSettings.defaultSpeed);
const tenths = (seconds: number): string => Math.round(seconds * 10).toString(36);
const flagsPart = (step: VersionStep): string => {
  const flags = (step.removed ? 1 : 0) + 2 * hundredths(step.speed);
  return flags === defaultFlags(2) ? "" : `-${flags.toString(36)}`;
};

const tooLong = (what: string, size: number, most: number): ShareOutcome => ({
  ok: false,
  problem: `${what} too long to share (${size}, most is ${most})`,
});

/** Each step with N rounds as the step plus N - 1 copies of it right after, all at one round. */
function expandRounds(steps: VersionStep[]): VersionStep[] {
  const next = idMaker(steps);
  return steps.flatMap(({ rounds: _rounds, ...step }) => {
    const n = roundsOf({ rounds: _rounds });
    const copies = Array.from({ length: n - 1 }, (): VersionStep => ({ ...step, id: next(), copyOf: step.copyOf ?? step.id }));
    return [step, ...copies];
  });
}

/** My version as a short URL-safe code, or a problem when it is too long to share. */
export function encodeVersion(version: VideoVersion): ShareOutcome {
  // A row with rounds is shared as the move plus copies right after it: it plays the same, and the code keeps its
  // format (a friend's older extension reads it too).
  const steps = expandRounds(version.steps);
  if (steps.length > editSettings.maxShareSteps) {
    return tooLong("version has too many moves, so it is", steps.length, editSettings.maxShareSteps);
  }

  // Moves from the cut are numbered in code order. A copy whose original is not in the list is shared as a move.
  const originalIds = new Set(steps.filter((step) => step.copyOf === null).map((step) => step.id));
  const isCopy = (step: VersionStep): step is VersionStep & { copyOf: string } =>
    step.copyOf !== null && originalIds.has(step.copyOf);
  const place = new Map<string, number>();
  for (const step of steps) if (!isCopy(step)) place.set(step.id, place.size);

  const parts: string[] = [String(editSettings.shareFormat)];
  for (const step of steps) {
    if (isCopy(step)) {
      parts.push(`_${(place.get(step.copyOf) ?? 0).toString(36)}${flagsPart(step)}`);
      continue;
    }
    if (!(step.move.start >= 0 && step.move.end >= 0)) return { ok: false, problem: "a move has a bad time" };
    parts.push(`${tenths(step.move.start)}-${tenths(step.move.end)}${flagsPart(step)}`);
  }
  const text = parts.join(".");
  if (text.length > editSettings.maxShareLength) {
    return tooLong("version is", text.length, editSettings.maxShareLength);
  }
  return { ok: true, text };
}

const BASE36 = /^[0-9a-z]{1,8}$/;
const readNumber = (text: string | undefined): number | null =>
  text !== undefined && BASE36.test(text) ? parseInt(text, 36) : null;

/**
 * One flags part: [removed, speed], or null if it is not a real value. Missing means the default. In format 2 a
 * speed out of range is clamped (see clampSpeed); in format 1 only the three old places exist.
 */
function readFlags(text: string | undefined, format: ShareFormat): [boolean, number] | null {
  const flags = text === undefined ? defaultFlags(format) : readNumber(text);
  if (flags === null) return null;
  const removed = flags % 2 === 1;
  const value = Math.floor(flags / 2);
  if (format === 2) return [removed, clampSpeed(value / 100)];
  const speed = editSettings.oldShareSpeeds[value];
  return speed === undefined ? null : [removed, speed];
}

/** The steps in a code, or why it cannot be read. */
function readSteps(text: string): VersionStep[] | string {
  if (text.length > editSettings.maxShareLength) return "share code is too long";
  const [formatText, ...parts] = text.split(".");
  const format: ShareFormat | null =
    formatText === String(editSettings.shareFormat) ? 2 : formatText === "1" ? 1 : null;
  if (format === null) return `share code has format ${JSON.stringify(formatText.slice(0, 8))}`;
  if (parts.length === 1 && parts[0] === "") return [];
  if (parts.length > editSettings.maxShareSteps) return "share code has too many moves";

  const steps: VersionStep[] = [];
  const originals: VersionStep[] = [];
  for (const [i, part] of parts.entries()) {
    const bad = `share code step ${i + 1} cannot be read`;
    const pieces = part.split("-");
    if (part.startsWith("_")) {
      if (pieces.length > 2) return bad;
      const place = readNumber(pieces[0].slice(1));
      const flags = readFlags(pieces[1], format);
      if (place === null || flags === null) return bad;
      // A copy may come before its move in my order, so it is linked once every step is read.
      const [removed, speed] = flags;
      steps.push({ id: `s${i}`, move: { name: "", start: 0, end: 0 }, removed, speed, copyOf: `#${place}` });
    } else {
      if (pieces.length < 2 || pieces.length > 3) return bad;
      const start = readNumber(pieces[0]);
      const end = readNumber(pieces[1]);
      const flags = readFlags(pieces[2], format);
      if (start === null || end === null || flags === null) return bad;
      const step: VersionStep = {
        id: `s${i}`,
        move: { name: "", start: start / 10, end: end / 10 },
        removed: flags[0],
        speed: flags[1],
        copyOf: null,
      };
      originals.push(step);
      steps.push(step);
    }
  }
  for (const [i, step] of steps.entries()) {
    if (step.copyOf === null) continue;
    const original = originals[Number(step.copyOf.slice(1))];
    if (original === undefined) return `share code step ${i + 1} is a copy of a move that is not there`;
    steps[i] = { ...step, move: { ...original.move }, copyOf: original.id };
  }
  return steps;
}

/**
 * A share code turned back into a version and checked against the cutter's current `moves` with `reconcile`
 * (moves matched by start and end; dropped and added reported). A bad, old or tampered code never throws: it gives
 * the plain cut, `fromShared: false` and a `problem` note. Dropped steps have an empty name, since the code has none.
 */
export function decodeVersion(text: unknown, moves: Move[], videoId = ""): SharedResult {
  const steps = typeof text === "string" ? readSteps(text) : "share code is not text";
  if (typeof steps === "string") {
    return { version: createVersion(videoId, moves), dropped: [], added: [], fromShared: false, problem: steps };
  }
  return { ...reconcile({ format: editSettings.formatVersion, videoId, steps }, moves), fromShared: true };
}

/** A normal YouTube watch link that carries my version in its fragment, or a problem when it is too long. */
export function shareUrl(videoId: string, version: VideoVersion): ShareOutcome {
  const code = encodeVersion(version);
  if (!code.ok) return code;
  const url = new URL(editSettings.shareWatchUrl);
  url.searchParams.set("v", videoId);
  url.hash = `${editSettings.shareKey}=${code.text}`;
  return { ok: true, text: url.toString() };
}

/**
 * The video id and share code in a link or `window.location`, or null when it carries no shared version.
 * The code still has to go through `decodeVersion` with that video's moves.
 */
export function readSharedVersion(location: { href: string } | string): { videoId: string; code: string } | null {
  let url: URL;
  try {
    url = new URL(typeof location === "string" ? location : location.href);
  } catch {
    return null;
  }
  const code = new URLSearchParams(url.hash.slice(1)).get(editSettings.shareKey);
  const videoId = url.searchParams.get("v");
  if (!code || !videoId) return null;
  return { videoId, code };
}
