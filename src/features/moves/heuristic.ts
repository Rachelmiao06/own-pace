// Strategy 3, "captions-heuristic": no key, so the moves are guessed from the captions alone.
// A new part starts where the teacher names a different pose ("step back to downward dog"), announces what comes
// next ("next up…", "we're going to…", "exercise number three…", "nice job"), or says "other side".
// Each part is named after the first pose named at its start; a part that starts on an announcement with no known
// pose is named in the teacher's own words ("Reach side to side"); only when neither works does it get a plain
// name inferred from its words ("Breathing", "Rest", "Flow"), never a number. The opening chat ends at the first
// line that guides a move, and the goodbye starts at its first line; a short plain "Flow" at 0:00 is the opening
// too (tagged Intro). Nothing is cut by the clock.
// Still a guess: it cannot see the video. When almost no pose is named (a film, a podcast) it returns no list at
// all, so the card can say so plainly instead of showing a list of "Flow".
import type { CaptionLine, Move } from "../../shared/types";
import {
  cuePhrases,
  inferredNames,
  inferredWords,
  instructionBadStarts,
  instructionDangling,
  instructionFiller,
  instructionStops,
  leadInStarts,
  movesSettings,
  languagePacks,
  movesText,
  otherSideCues,
  transitionCues,
} from "./content";
import { foreignParts } from "./foreign";
import { captionLanguage } from "./language";
import { capMoveCount } from "./move-count";
import { cleanCaption, countWords, inferName, isSided, posesIn } from "./poses";
import { greets, guidesMove, saysGoodbye } from "./talk";
import { talkOnly, withEndTimes, type MoveStart } from "./timing";

function escapeForRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Whole words only, so "now" does not match inside "know".
const cuePattern = new RegExp(`(?<![a-z'])(${cuePhrases.map(escapeForRegex).join("|")})(?![a-z'])`);
const sidePattern = new RegExp(`(?<![a-z'])(${otherSideCues.map(escapeForRegex).join("|")})(?![a-z'])`);
const leadInPattern = new RegExp(`^(${leadInStarts.map(escapeForRegex).join("|")})(?![a-z'])`);

/** Finds the first cue phrase in a caption line. Returns the cue and the words after it, or null. Pure. */
export function findCue(text: string): { cue: string; after: string } | null {
  const cleaned = cleanCaption(text);
  const match = cuePattern.exec(cleaned);
  if (!match) return null;
  let cue = match[1];
  let after = cleaned.slice(match.index + cue.length).trim();
  // "let's come into downward dog": cues often come in pairs; the last one sits next to the pose.
  for (let next = cuePattern.exec(after); next && next.index === 0; next = cuePattern.exec(after)) {
    cue = next[1];
    after = after.slice(cue.length).trim();
  }
  return { cue, after };
}

/** An announcement found in one caption line: where it starts in the cleaned text, and what kind it is. */
export interface Transition {
  at: number;
  kind: "announce" | "plain" | "praise" | "rest" | "side";
  /** For "announce": the teacher's own words for what to do ("Reach side to side"), when they make a name. */
  instruction?: string;
}

/** Like `cleanCaption`, but the end of a sentence or clause stays as a lone "|", so a name can stop there. */
function cleanWithStops(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[.,;:!?]+/g, " | ")
    .replace(/[^a-z0-9' |-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Words between an announcement and the move's name: "next up IS OUR side shuffle", "next move COMING UP…". */
const afterPlainCue = [
  "is", "are", "our", "your", "the", "coming", "up", "we're", "we", "have", "got", "simply", "going", "to", "it's",
  "this", "one", "will", "gonna", "you're", "here", "now", "today", "then", "so", "|",
];

/** "roll our head in one direction big big circle" → "Roll your head in one direction". "" when nothing usable. */
function instructionName(after: string, plain = false): string {
  const words = after.split(" ").filter(Boolean);
  if (plain) while (words.length > 0 && afterPlainCue.includes(words[0])) words.shift();
  while (words.length > 0 && instructionFiller.includes(words[0])) words.shift();
  const kept: string[] = [];
  for (const word of words) {
    if (kept.length >= movesSettings.instructionNameWords || word === "|" || instructionStops.includes(word)) break;
    kept.push(word === "our" || word === "my" ? "your" : word);
  }
  while (kept.length > 0 && instructionDangling.includes(kept[kept.length - 1])) kept.pop();
  // Two words at least, and no numbers ("20 seconds down" is a countdown, not a move).
  if (kept.length < 2 || kept.some((word) => /\d/.test(word)) || instructionBadStarts.includes(kept[0])) return "";
  const name = kept.join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * The first announcement of a new move in one caption line ("next up…", "we're going to step…", "nice job",
 * "other side"), or null. "We're going to feel this…" and the like are not announcements. Pure.
 */
export function findTransition(text: string): Transition | null {
  const cleaned = cleanCaption(text);
  const found: Transition[] = [];
  const side = sidePattern.exec(cleaned);
  if (side) found.push({ at: side.index, kind: "side" });
  for (const kind of ["plain", "praise", "rest"] as const) {
    const pattern = new RegExp(transitionCues[kind].source, "g");
    const m = pattern.exec(cleaned);
    if (m) found.push({ at: m.index, kind });
  }
  // Names come from the text with its sentence ends kept; places (`at`) from the plain cleaned text.
  const stops = cleanWithStops(text);
  const announce = new RegExp(transitionCues.announce.source, "g");
  for (let m = announce.exec(stops); m; m = announce.exec(stops)) {
    const after = stops.slice(m.index + m[0].length).trim();
    const verb = after.split(" ")[0] ?? "";
    if (verb === "" || verb === "|" || transitionCues.notAMove.includes(verb)) continue;
    const instruction = instructionName(after);
    const at = cleaned.indexOf(m[0]);
    found.push({ at: at < 0 ? 0 : at, kind: "announce", ...(instruction ? { instruction } : {}) });
    break;
  }
  // "next up is our side shuffle", "exercise two elbow to knee": the words after a plain announcement.
  if (!found.some((t) => t.instruction)) {
    const named = new RegExp(transitionCues.named.source, "g").exec(stops);
    const instruction = named ? instructionName(stops.slice(named.index + named[0].length).trim(), true) : "";
    const plain = found.find((t) => t.kind === "plain");
    if (instruction && plain) plain.instruction = instruction;
  }
  if (found.length === 0) return null;
  // A rest or an other-side cue says what the part is, wherever it sits in the line; otherwise the first one.
  const first = found.reduce((a, b) => (b.at < a.at ? b : a));
  const special = found.find((t) => t.kind === "rest") ?? found.find((t) => t.kind === "side");
  const instruction = found.find((t) => t.instruction)?.instruction;
  return { at: first.at, kind: special?.kind ?? first.kind, ...(instruction ? { instruction } : {}) };
}

/** How a part got its name: a known pose, the teacher's own words, a rest, or a plain guess from its words. */
type NameSource = "pose" | "words" | "rest" | "talk" | "guess";

/** One part of the caption cut, before end times. `named` is false for a plain guess like "Flow". */
export interface CaptionPart extends MoveStart {
  source: NameSource;
  /** True when the part is the same move as the one before, on the other side. */
  sideSwitch: boolean;
}

/** A place where a part starts. */
interface Mark {
  line: number;
  time: number;
  pose?: string;
  /** How firmly the pose was named (see `PoseMention.weight`): "into a low lunge" beats a passing "plank". */
  weight?: number;
  transition?: Transition;
  opening?: boolean;
  closing?: boolean;
}

/** The time of a place inside a caption line, taking the line to be spoken evenly until the next one starts. */
function timeInLine(lines: CaptionLine[], i: number, at: number, duration: number): number {
  const length = cleanCaption(lines[i].text).length;
  if (at <= 0 || length === 0) return lines[i].start;
  const next = i + 1 < lines.length ? lines[i + 1].start : duration;
  const span = Math.max(0, Math.min(next - lines[i].start, movesSettings.maxLineSeconds));
  return lines[i].start + span * Math.min(1, at / length);
}

/** Pose mentions of one line, also catching a name broken over the line end ("…jumping" / "jacks out and in"). */
function posesAt(lines: CaptionLine[], i: number): ReturnType<typeof posesIn> {
  const own = cleanCaption(lines[i].text);
  const nextWords = i + 1 < lines.length ? cleanCaption(lines[i + 1].text).split(" ").slice(0, 3).join(" ") : "";
  return posesIn(`${lines[i].text} ${nextWords}`).filter((m) => m.at < own.length);
}

/**
 * The caption line where the goodbye starts ("that's it", "thank you so much", "namaste"), when it comes in the
 * last part of the video and no pose is named after it. null otherwise. Pure.
 */
function closingLine(lines: CaptionLine[], duration: number): number | null {
  const from = duration * (1 - movesSettings.closingShare);
  let found: number | null = null;
  for (let i = lines.length - 1; i > 0 && lines[i].start >= from; i -= 1) {
    if (posesIn(lines[i].text).length > 0) break;
    const cleaned = cleanCaption(lines[i].text);
    if (saysGoodbye(lines[i].text) || countWords(cleaned, inferredWords.closing) > 0) found = i;
  }
  return found;
}

/**
 * Where the opening chat ends: the first line that guides a move, names a pose or announces one. 0 when the video
 * starts with a move, or when nobody greets. Pure.
 */
function openingEnd(lines: CaptionLine[]): number {
  let greeted = false;
  for (let i = 0; i < lines.length; i += 1) {
    const text = lines[i].text;
    if (guidesMove(text) || posesAt(lines, i).length > 0 || findTransition(text)?.kind === "announce") return greeted ? i : 0;
    if (greets(text)) greeted = true;
  }
  return 0;
}

/** Every place a part could start, in time order. Pure. */
function findMarks(lines: CaptionLine[], duration: number): Mark[] {
  const marks: Mark[] = [];
  const open = openingEnd(lines);
  const closing = closingLine(lines, duration);
  const last = closing ?? lines.length;
  let current: string | null = null;
  for (let i = open; i < last; i += 1) {
    const mentions = posesAt(lines, i);
    const transition = findTransition(lines[i].text) ?? undefined;
    // The strongest mention in the line; on a tie the last, since a line often ends with where we go next.
    const strongest = mentions.length > 0 ? mentions.reduce((best, m) => (m.weight >= best.weight ? m : best)) : null;
    const newPose = strongest !== null && strongest.name !== current;
    if (strongest) current = strongest.name;
    if (i === open) {
      marks.push({ line: i, time: i === 0 ? 0 : lines[i].start, opening: open > 0, ...(strongest ? { pose: strongest.name, weight: strongest.weight } : {}), transition });
      continue;
    }
    if (!newPose && !transition) continue;
    let time = transition ? timeInLine(lines, i, transition.at, duration) : lines[i].start;
    // No announcement in this line: the sentence before often leads into it ("Then step the right foot back.").
    if (!transition && i - 1 > open) {
      const before = lines[i - 1];
      const leads = leadInPattern.test(cleanCaption(before.text)) || findTransition(before.text) !== null;
      const usedAlready = marks[marks.length - 1]?.line === i - 1;
      const otherPose = posesAt(lines, i - 1).some((m) => m.name !== strongest?.name && m.weight >= 1);
      if (leads && !usedAlready && !otherPose && lines[i].start - before.start <= movesSettings.leadInMaxSeconds) time = before.start;
    }
    marks.push({ line: i, time, ...(newPose && strongest ? { pose: strongest.name, weight: strongest.weight } : {}), transition });
  }
  if (closing !== null) marks.push({ line: closing, time: lines[closing].start, closing: true });
  if (open > 0) marks.unshift({ line: 0, time: 0 });
  return marks;
}

/**
 * Marks closer together than `heuristicMinMoveSeconds` are one part: it starts at the first and takes what the
 * later ones know (the pose named a moment after "next up…"). The welcome and the goodbye only need
 * `openingMinSeconds`. Pure.
 */
function foldMarks(marks: Mark[], duration: number): Mark[] {
  const out: Mark[] = [];
  for (const mark of marks) {
    const before = out[out.length - 1];
    const talkEdge = before !== undefined && out.length === 1 && mark.opening;
    const min = talkEdge || mark.closing ? movesSettings.openingMinSeconds : movesSettings.heuristicMinMoveSeconds;
    if (!before || mark.time - before.time >= min) {
      out.push({ ...mark });
      continue;
    }
    // Too close to the part before. The start of the real moves replaces a too-short welcome; a goodbye that
    // comes right after a cut takes it over; anything else joins the part before and adds what it knows.
    if (talkEdge) out[0] = { ...mark, time: 0, opening: false };
    else if (mark.closing) out[out.length - 1] = { ...mark, time: before.time };
    else {
      // The pose the teacher goes into wins over one only mentioned in passing a moment earlier.
      if (mark.pose && (before.pose === undefined || (mark.weight ?? 0) > (before.weight ?? 0))) {
        before.pose = mark.pose;
        before.weight = mark.weight;
      }
      if (mark.transition && (!before.transition || (!before.transition.instruction && mark.transition.instruction))) {
        before.transition = { ...mark.transition, kind: before.transition?.kind === "side" ? "side" : mark.transition.kind };
      }
    }
  }
  // A closing shorter than its minimum joins the part before.
  const end = out[out.length - 1];
  if (end?.closing && duration - end.time < movesSettings.openingMinSeconds && out.length > 1) out.pop();
  return out;
}

/** "right" or "left": the first side the opening lines of a part mention, if any. */
function sideOf(texts: string[]): "right" | "left" | null {
  const match = /\b(right|left)\b/.exec(cleanCaption(texts.slice(0, 3).join(" ")));
  return match ? (match[1] as "right" | "left") : null;
}

/**
 * The caption cut as parts with how each got its name. Empty when the video length is unknown, there are no
 * captions, or the video is too long to be a class. Pure. `movesFromCaptions` is the finished list.
 */
export function captionParts(captions: CaptionLine[], duration: number): CaptionPart[] {
  if (!(duration > 0) || duration > movesSettings.maxVideoSeconds || captions.length === 0) return [];
  const lines = [...captions].sort((a, b) => a.start - b.start).filter((line) => line.start < duration);
  if (lines.length === 0) return [];
  // Captions in another language with a word list are cut with that language's words (foreign.ts).
  const language = captionLanguage(lines);
  if (language !== "en") return foreignParts(lines, duration, languagePacks[language]);
  const marks = foldMarks(findMarks(lines, duration), duration);

  // 1. A name for every part.
  type Named = CaptionPart & { pose: boolean; side: "right" | "left" | null };
  let named: Named[] = [];
  marks.forEach((mark, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].time : duration;
    const inPart = lines.filter((line, n) => n >= mark.line && line.start < end);
    const texts = inPart.map((line) => line.text);
    const before = named[named.length - 1];
    const base = { start: mark.time, sideSwitch: mark.transition?.kind === "side", side: sideOf(texts) };
    if (i === 0 && marks[1]?.opening) {
      named.push({ ...base, name: inferredNames.welcome, source: "talk", kind: "talk", pose: false, sideSwitch: false });
      return;
    }
    if (mark.closing) {
      // The goodbye is talk unless it still guides something ("one last deep breath in…"). One stray body word
      // in a long goodbye ("…if you don't have time to sit down and stretch…") does not make it a move.
      const guiding = texts.filter((t) => guidesMove(t)).length;
      const goodbyes = texts.filter((t) => saysGoodbye(t) || countWords(cleanCaption(t), inferredWords.closing) > 0).length;
      const talk = guiding === 0 || (guiding === 1 && goodbyes >= 3);
      named.push({ ...base, name: inferredNames.closing, source: "talk", ...talkOnly(talk ? "talk" : undefined), pose: false, sideSwitch: false });
      return;
    }
    // The first pose named at the cut, or within a few seconds of an announcement.
    const soon = lines.filter((line, n) => n >= mark.line && line.start < mark.time + movesSettings.nameWindowSeconds && line.start < end);
    const firstPose =
      mark.pose ??
      soon
        .flatMap((line) => posesIn(line.text))
        .find((m) => m.weight >= 1)?.name;
    if (base.sideSwitch && before?.pose && (!firstPose || firstPose === before.name)) {
      const side = base.side ?? (before.side === "right" ? "left" : before.side === "left" ? "right" : null);
      named.push({ ...base, name: before.name, source: "pose", pose: true, side });
      return;
    }
    if (firstPose) named.push({ ...base, name: firstPose, source: "pose", pose: true });
    else if (mark.transition?.kind === "rest") named.push({ ...base, name: inferredNames.rest, source: "rest", pose: false });
    else if (mark.transition?.instruction) named.push({ ...base, name: mark.transition.instruction, source: "words", pose: false });
    else {
      const place = { first: i === 0, last: i === marks.length - 1, start: mark.time, duration };
      const name = inferName(texts, place, texts.some((t) => greets(t)), texts.some((t) => saysGoodbye(t)));
      // A plain "Flow" at 0:00, before any named move and short, is the opening (eval mode B): tagged Intro, so
      // "Skip intro and talk" catches it. A long one may be real exercise and stays a move. A welcome too short to
      // be its own part was folded into it, so its lines from 0:00 count for the name.
      const opening = i === 0 && marks.length > 1 && name === inferredNames.flow && end <= movesSettings.openingTalkMaxSeconds;
      const greeted = opening && lines.some((line) => line.start < end && greets(line.text));
      if (opening) named.push({ ...base, name: greeted ? inferredNames.welcome : name, source: "talk", kind: "talk", pose: false, sideSwitch: false });
      else named.push({ ...base, name, source: "guess", pose: false });
    }
  });

  // 2. Neighbours with the same name are one part, unless the second is the other side. A guessed part with no
  // name of its own ("Flow") joins the part before it: a cut nobody can name is not worth a row.
  const joined: Named[] = [];
  for (const part of named) {
    const before = joined[joined.length - 1];
    const sameMove = before && before.name === part.name && !part.sideSwitch && before.kind === part.kind;
    const nameless = before && part.source === "guess" && before.source !== "talk";
    if (sameMove || nameless) continue;
    joined.push(part);
  }
  named = joined;

  // 3. The same pose done on each side gets the side in its name: "Low lunge, right side".
  return named.map((part, i) => {
    const repeats = named.filter((other) => other.name === part.name);
    const sides = new Set(repeats.map((other) => other.side).filter(Boolean));
    let name = part.name;
    const previous = named[i - 1];
    if (part.pose && isSided(part.name) && repeats.length > 1 && sides.size > 1 && part.side) name = movesText.side(part.name, part.side);
    else if (part.sideSwitch && previous && previous.name === part.name) name = `${part.name}, ${movesText.otherSide.toLowerCase()}`;
    return { name, start: part.start, source: part.source, sideSwitch: part.sideSwitch, ...talkOnly(part.kind) };
  });
}

/**
 * True when a caption cut is worth showing: enough of its parts are named after a real pose or exercise for the
 * video's length. A film or a podcast names almost none. Pure.
 */
export function goodEnough(parts: CaptionPart[], duration: number): boolean {
  const poses = parts.filter((part) => part.source === "pose").length;
  return poses >= movesSettings.minPoseParts && poses >= duration / 60 / movesSettings.minutesPerPosePart;
}

/**
 * The rough guess. Empty when the video length is unknown, there are no captions, or the result is not good
 * enough to show (see `goodEnough`): the caller then says plainly that the video could not be cut. Pure.
 */
export function movesFromCaptions(captions: CaptionLine[], duration: number): Move[] {
  const parts = captionParts(captions, duration);
  if (!goodEnough(parts, duration)) return [];
  // Never far more parts than a video this long can have (a guard, not a target).
  const starts: MoveStart[] = parts.map((part) => ({ name: part.name, start: part.start, ...talkOnly(part.kind) }));
  const capped = capMoveCount(starts, duration, Math.ceil(duration / movesSettings.heuristicShortestAverageSeconds));
  return withEndTimes(capped, duration);
}
