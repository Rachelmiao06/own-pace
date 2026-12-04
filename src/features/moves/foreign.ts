// The caption cut for captions in Spanish, German, French, Korean, Japanese or Chinese (issue 102).
// The same idea as the English cut in heuristic.ts, with fewer rules: a part starts where the teacher names a
// different pose, announces the next move, calls a rest or says "other side". Starts closer together than
// `heuristicMinMoveSeconds` are one part. A part is named after the first pose named at its start (in the video's
// own language); a rest is the language's word for rest; the other side keeps the pose's name with the side added.
// A part nobody can name joins the part before it. Nothing is cut by the clock. Pure; the word lists are in
// content.ts (`languagePacks`).
import type { CaptionLine } from "../../shared/types";
import { movesSettings, type LanguagePack } from "./content";
import type { CaptionPart } from "./heuristic";
import { plainText } from "./language";
import { talkOnly } from "./timing";

/** One language pack with its patterns built once. */
interface Compiled {
  pack: LanguagePack;
  poses: Array<{ name: string; match: RegExp; sided: boolean; base: boolean }>;
  next: RegExp;
  rest: RegExp;
  side: RegExp;
  greet: RegExp;
  goodbye: RegExp;
}

const compiled = new Map<LanguagePack, Compiled>();

function compile(pack: LanguagePack): Compiled {
  const known = compiled.get(pack);
  if (known) return known;
  // Latin script: whole words only, so "pont" does not match inside "pontage". CJK: anywhere.
  const build = (source: string): RegExp =>
    pack.script === "latin" ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}])`, "gu") : new RegExp(`(?:${source})`, "gu");
  const made: Compiled = {
    pack,
    poses: pack.poses.map((pose) => ({ name: pose.name, match: build(pose.match), sided: pose.sided === true, base: pose.base === true })),
    next: build(pack.next),
    rest: build(pack.rest),
    side: build(pack.side),
    greet: build(pack.greet),
    goodbye: build(pack.goodbye),
  };
  compiled.set(pack, made);
  return made;
}

/** First match of a pattern in some text, or null. */
function find(pattern: RegExp, text: string): number | null {
  pattern.lastIndex = 0;
  const m = pattern.exec(text);
  return m ? m.index : null;
}

interface Mention {
  name: string;
  at: number;
  base: boolean;
}

/** Every pose named in one line, in order; a longer, earlier entry wins at the same place. */
function posesIn(c: Compiled, text: string): Mention[] {
  const found: Mention[] = [];
  const taken: Array<[number, number]> = [];
  for (const pose of c.poses) {
    pose.match.lastIndex = 0;
    for (let m = pose.match.exec(text); m; m = pose.match.exec(text)) {
      if (m[0].length === 0) {
        pose.match.lastIndex += 1;
        continue;
      }
      const from = m.index;
      const to = from + m[0].length;
      if (taken.some(([a, b]) => from < b && to > a)) continue;
      taken.push([from, to]);
      found.push({ name: pose.name, at: from, base: pose.base });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** True when a short text (a chapter title) names a pose or a rest in any language with a word list. Pure. */
export function namesForeignPose(text: string, packs: readonly LanguagePack[]): boolean {
  const plain = plainText(text);
  return packs.some((pack) => {
    const c = compile(pack);
    return posesIn(c, plain).some((m) => !m.base) || find(c.rest, plain) !== null;
  });
}

type CueKind = "next" | "rest" | "side";

interface Mark {
  line: number;
  time: number;
  pose?: string;
  cue?: CueKind;
}

/** The time of a place inside a caption line, taking the line to be spoken evenly until the next one starts. */
function timeInLine(lines: CaptionLine[], texts: string[], i: number, at: number, duration: number): number {
  const length = texts[i].length;
  if (at <= 0 || length === 0) return lines[i].start;
  const next = i + 1 < lines.length ? lines[i + 1].start : duration;
  const span = Math.max(0, Math.min(next - lines[i].start, movesSettings.maxLineSeconds));
  return lines[i].start + span * Math.min(1, at / length);
}

/**
 * The caption cut as parts, for captions in the pack's language. `lines` must be sorted and inside the video.
 * Same output as `captionParts` in heuristic.ts, so `goodEnough`, `refineChapters` and the rest work unchanged. Pure.
 */
export function foreignParts(lines: CaptionLine[], duration: number, pack: LanguagePack): CaptionPart[] {
  const c = compile(pack);
  const texts = lines.map((line) => plainText(line.text));
  const sided = new Set(c.poses.filter((pose) => pose.sided).map((pose) => pose.name));

  // The goodbye: its first line in the last part of the video, with no pose named from there on.
  let closing: number | null = null;
  for (let i = lines.length - 1; i > 0 && lines[i].start >= duration * (1 - movesSettings.closingShare); i -= 1) {
    if (posesIn(c, texts[i]).some((m) => !m.base)) break;
    if (find(c.goodbye, texts[i]) !== null) closing = i;
  }
  const last = closing ?? lines.length;

  // 1. Every place a part could start.
  const marks: Mark[] = [];
  let current: string | null = null;
  for (let i = 0; i < last; i += 1) {
    const mentions = posesIn(c, texts[i]).filter((m) => !m.base);
    // A line often ends with where the teacher goes next.
    const pose = mentions[mentions.length - 1];
    const cues = (["rest", "side", "next"] as const)
      .map((kind) => ({ kind, at: find(c[kind], texts[i]) }))
      .filter((cue): cue is { kind: CueKind; at: number } => cue.at !== null);
    // A rest or an other-side cue says what the part is, wherever it sits; otherwise "next".
    const cue = cues[0];
    const newPose = pose !== undefined && pose.name !== current;
    if (pose) current = pose.name;
    if (!newPose && !cue) continue;
    const at = cue ? Math.min(...cues.map((one) => one.at)) : pose.at;
    marks.push({
      line: i,
      time: timeInLine(lines, texts, i, at, duration),
      ...(newPose ? { pose: pose.name } : {}),
      ...(cue ? { cue: cue.kind } : {}),
    });
  }

  // 2. Marks too close together are one part; it starts at the first and keeps what the later ones know.
  const folded: Mark[] = [];
  for (const mark of marks) {
    const before = folded[folded.length - 1];
    if (!before || mark.time - before.time >= movesSettings.heuristicMinMoveSeconds) {
      folded.push({ ...mark });
      continue;
    }
    if (!before.pose && mark.pose) before.pose = mark.pose;
    if (mark.cue === "side" || (!before.cue && mark.cue)) before.cue = mark.cue;
  }

  // 3. A name for every part.
  type Named = CaptionPart & { pose: boolean };
  const named: Named[] = [];
  const firstStart = folded[0]?.time ?? duration;
  if (firstStart >= movesSettings.openingMinSeconds) {
    const opening = texts.filter((_, n) => lines[n].start < firstStart);
    const greeted = opening.some((text) => find(c.greet, text) !== null);
    // Before the first named move and short: the opening, tagged Intro, greeting or not (eval mode B, "开始").
    const talk = greeted || (folded.length > 0 && firstStart <= movesSettings.openingTalkMaxSeconds);
    named.push({
      name: greeted ? pack.names.welcome : pack.names.start,
      start: 0,
      source: talk ? "talk" : "guess",
      sideSwitch: false,
      pose: false,
      ...talkOnly(talk ? "talk" : undefined),
    });
  }
  folded.forEach((mark, i) => {
    const end = i + 1 < folded.length ? folded[i + 1].time : closing !== null ? lines[closing].start : duration;
    const before = named[named.length - 1];
    const sideSwitch = mark.cue === "side";
    // The first pose named at the cut, or within a few seconds of it.
    let pose = mark.pose;
    for (let n = mark.line; !pose && n < last && lines[n].start < Math.min(end, mark.time + movesSettings.nameWindowSeconds); n += 1) {
      pose = posesIn(c, texts[n]).find((m) => !m.base)?.name;
    }
    const base = { start: i === 0 && named.length === 0 ? 0 : mark.time, sideSwitch };
    if (sideSwitch && before?.pose && (!pose || pose === before.name)) {
      named.push({ ...base, name: before.name, source: "pose", pose: true });
    } else if (pose && mark.cue !== "rest") {
      named.push({ ...base, name: pose, source: "pose", pose: true });
    } else if (mark.cue === "rest") {
      named.push({ ...base, name: pack.names.rest, source: "rest", pose: false });
    } else {
      named.push({ ...base, name: pack.names.start, source: "guess", pose: false });
    }
  });
  if (closing !== null) {
    named.push({ name: pack.names.closing, start: lines[closing].start, source: "talk", kind: "talk", sideSwitch: false, pose: false });
  }

  // 4. The same name twice in a row is one part, unless the second is the other side. A part nobody could name
  // joins the part before it.
  const joined: Named[] = [];
  for (const part of named) {
    const before = joined[joined.length - 1];
    const otherSide = part.sideSwitch && sided.has(part.name);
    if (before && before.name === part.name && !otherSide && before.kind === part.kind) continue;
    // "Other side" twice in a row for the same pose is one side, said twice.
    if (before && otherSide && before.sideSwitch && before.name === part.name) continue;
    if (before && part.source === "guess" && before.source !== "talk") continue;
    joined.push(part);
  }

  // 5. The other side of a sided pose says so in its name.
  return joined.map((part, i) => {
    const previous = joined[i - 1];
    const otherSide = part.sideSwitch && previous !== undefined && previous.name === part.name && sided.has(part.name);
    return {
      name: otherSide ? pack.names.side(part.name) : part.name,
      start: part.start,
      source: part.source,
      sideSwitch: part.sideSwitch,
      ...talkOnly(part.kind),
    };
  });
}
