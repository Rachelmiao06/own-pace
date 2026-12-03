// Strategy 3, "captions-heuristic": no key and no usable chapters, so the moves are guessed from the captions.
// A new move starts where the teacher names a different pose ("step back to downward dog") or says "other side".
// Each move is then named after the pose its captions talk about most, in plain words ("Downward dog",
// "Low lunge, right side"). A stretch that names no pose gets a name inferred from its words ("Welcome",
// "Breathing", "Rest", "Flow"), never a number. Still a guess: it cannot see the video, and a pose the word
// lists in content.ts do not know is not found.
import type { CaptionLine, Move } from "../../shared/types";
import { cuePhrases, inferredWords, movesSettings, movesText, otherSideCues } from "./content";
import { capMoveCount, targetMoveRange } from "./move-count";
import { cleanCaption, countWords, inferName, isSided, mainPose, poseScore, posesIn } from "./poses";
import { greets, markOpeningAndClosingTalk, saysGoodbye } from "./talk";
import { withEndTimes, type MoveStart } from "./timing";

function escapeForRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Whole words only, so "now" does not match inside "know".
const cuePattern = new RegExp(`(?<![a-z'])(${cuePhrases.map(escapeForRegex).join("|")})(?![a-z'])`);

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

/** A boundary between two moves: the caption line it starts at, and whether it is the same move's other side. */
interface Boundary {
  line: number;
  sideSwitch: boolean;
}

const isSideSwitch = (text: string): boolean => {
  const cue = findCue(text);
  return cue !== null && otherSideCues.includes(cue.cue);
};

/**
 * Where moves start, as caption line numbers (positions in `lines`): where the teacher goes into a pose that is
 * not the current one, or says "other side". With no pose named anywhere, any cue phrase ("next", "let's",
 * "come into") is used instead. Pure.
 */
export function boundaries(lines: CaptionLine[]): Boundary[] {
  const found: Boundary[] = [{ line: 0, sideSwitch: false }];
  const anyPose = lines.some((line) => posesIn(line.text).length > 0);
  let current = mainPose(lines.slice(0, 1).map((line) => line.text));
  lines.forEach((line, i) => {
    if (i === 0) return;
    if (isSideSwitch(line.text)) {
      found.push({ line: i, sideSwitch: true });
      return;
    }
    if (!anyPose) {
      if (findCue(line.text)) found.push({ line: i, sideSwitch: false });
      return;
    }
    const mentions = posesIn(line.text);
    if (mentions.length === 0) return;
    // The strongest mention in the line; on a tie the last, since a line often ends with where we go next.
    const strongest = mentions.reduce((best, m) => (m.weight >= best.weight ? m : best));
    if (strongest.name !== current) {
      found.push({ line: i, sideSwitch: false });
      current = strongest.name;
    }
  });
  return found;
}

/** A move while it is being built: its first caption line, its start time, and how it began. */
interface Piece {
  line: number;
  start: number;
  sideSwitch: boolean;
  /** The goodbye at the end; like the welcome, it only needs `openingMinSeconds`. */
  closing?: boolean;
}

/**
 * Folds pieces shorter than `heuristicMinMoveSeconds` into the piece before. The opening piece (often the
 * welcome) only needs `openingMinSeconds`; a shorter one becomes part of the next piece. Pure.
 */
function foldShort(pieces: Piece[], duration: number): Piece[] {
  const out: Piece[] = [];
  const shortest = (piece: Piece): number =>
    piece.closing ? movesSettings.openingMinSeconds : movesSettings.heuristicMinMoveSeconds;
  pieces.forEach((piece, i) => {
    const end = i + 1 < pieces.length ? pieces[i + 1].start : duration;
    if (out.length > 0 && end - piece.start < shortest(piece)) return;
    out.push(piece);
  });
  // A kept piece may itself be short once the ones after it were folded in; it then joins the one before.
  for (let i = out.length - 1; i > 0; i -= 1) {
    const end = i + 1 < out.length ? out[i + 1].start : duration;
    if (end - out[i].start < shortest(out[i])) out.splice(i, 1);
  }
  if (out.length > 1 && out[1].start < movesSettings.openingMinSeconds) out.splice(1, 1);
  else if (out.length > 1 && out[1].start - out[0].start < movesSettings.openingMinSeconds) out.splice(0, 1);
  if (out.length > 0) out[0] = { ...out[0], start: 0 };
  return out;
}

/**
 * The caption line where the goodbye starts ("thank you so much", "namaste"), when it comes in the last part of
 * the video and no pose is named after it. null otherwise. Pure.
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

/** Breaks a piece longer than `maxSeconds` into even pieces of about `targetSeconds`, at caption lines. Pure. */
function splitLong(pieces: Piece[], lines: CaptionLine[], duration: number): Piece[] {
  const out: Piece[] = [];
  pieces.forEach((piece, i) => {
    out.push(piece);
    const end = i + 1 < pieces.length ? pieces[i + 1].start : duration;
    const length = end - piece.start;
    if (length <= movesSettings.maxGuessedMoveSeconds) return;
    const count = Math.round(length / movesSettings.splitMoveSeconds);
    for (let k = 1; k < count; k += 1) {
      const target = piece.start + (length * k) / count;
      // The caption line nearest to the even split point, inside this piece.
      let best = -1;
      lines.forEach((line, n) => {
        if (line.start <= out[out.length - 1].start + movesSettings.minMoveSeconds) return;
        if (line.start >= end - movesSettings.minMoveSeconds) return;
        if (best < 0 || Math.abs(line.start - target) < Math.abs(lines[best].start - target)) best = n;
      });
      if (best >= 0) out.push({ line: best, start: lines[best].start, sideSwitch: false });
    }
  });
  return out;
}

/** "right" or "left": the first side the opening lines of a move mention, if any. */
function sideOf(texts: string[]): "right" | "left" | null {
  const match = /\b(right|left)\b/.exec(cleanCaption(texts.slice(0, 3).join(" ")));
  return match ? (match[1] as "right" | "left") : null;
}

/** The rough guess. Empty when the video length is unknown or there are no captions. Pure. */
export function movesFromCaptions(captions: CaptionLine[], duration: number): Move[] {
  if (!(duration > 0) || captions.length === 0) return [];
  const lines = [...captions].sort((a, b) => a.start - b.start).filter((line) => line.start < duration);
  if (lines.length === 0) return [];

  // 1. Where moves start, then too-short pieces folded into the one before.
  const raw = boundaries(lines).map(
    (b): Piece => ({ line: b.line, start: b.line === 0 ? 0 : lines[b.line].start, sideSwitch: b.sideSwitch }),
  );
  const closing = closingLine(lines, duration);
  if (closing !== null) {
    while (raw.length > 1 && raw[raw.length - 1].line >= closing) raw.pop();
    raw.push({ line: closing, start: lines[closing].start, sideSwitch: false, closing: true });
  }
  const kept = foldShort(raw, duration);

  // 2. Long stretches with no new pose are split, so no move runs for many minutes.
  const pieces = splitLong(kept, lines, duration);

  // 3. Names: the main pose of each piece's captions, else a name inferred from its words.
  const textsOf = (i: number): string[] => {
    const end = i + 1 < pieces.length ? pieces[i + 1].start : duration;
    return lines.filter((line) => line.start >= pieces[i].start && line.start < end).map((line) => line.text);
  };
  type Named = Piece & { name: string; pose: boolean; side: "right" | "left" | null };
  let named: Named[] = [];
  pieces.forEach((piece, i) => {
    const texts = textsOf(i);
    const greeting = texts.some((t) => greets(t));
    const score = poseScore(texts);
    const before = named[named.length - 1];
    // "Other side" with no pose named: the move before, on its other side.
    if (piece.sideSwitch && !score && before?.pose) {
      const side = sideOf(texts) ?? (before.side === "right" ? "left" : before.side === "left" ? "right" : null);
      named.push({ ...piece, name: before.name, pose: true, side });
      return;
    }
    // A greeting part that only mentions a pose in passing ("sit in a comfy cross-legged seat") is the welcome.
    const pose = i === 0 && greeting && (score?.weight ?? 0) < movesSettings.welcomeUnlessPoseWeight ? null : score?.name ?? null;
    const place = { first: i === 0, last: i === pieces.length - 1, start: piece.start, duration };
    const name = pose ?? inferName(texts, place, greeting, texts.some((t) => saysGoodbye(t)));
    named.push({ ...piece, name, pose: pose !== null, side: sideOf(texts) });
  });

  // 4. Neighbours with the same name are one move, unless the second is the other side. A name inferred from
  // words ("Flow") is joined only while the result stays a sensible length.
  const joined: Named[] = [];
  named.forEach((piece, i) => {
    const before = joined[joined.length - 1];
    const end = i + 1 < named.length ? named[i + 1].start : duration;
    const sameMove = before && before.name === piece.name && !piece.sideSwitch;
    if (sameMove && (piece.pose || end - before.start <= movesSettings.maxGuessedMoveSeconds)) return;
    joined.push(piece);
  });
  named = joined;

  // 5. The same pose done on each side gets the side in its name: "Low lunge, right side".
  const starts: MoveStart[] = named.map((piece, i) => {
    const repeats = named.filter((other) => other.name === piece.name);
    const sides = new Set(repeats.map((other) => other.side).filter(Boolean));
    if (piece.pose && isSided(piece.name) && repeats.length > 1 && sides.size > 1 && piece.side) {
      return { name: movesText.side(piece.name, piece.side), start: piece.start };
    }
    const previous = named[i - 1];
    if (piece.sideSwitch && previous && previous.name === piece.name) {
      return { name: `${piece.name}, ${movesText.otherSide.toLowerCase()}`, start: piece.start };
    }
    return { name: piece.name, start: piece.start };
  });

  // 6. Never far more moves than a video this long should have (the same target the AI gets).
  const capped = capMoveCount(starts, duration, targetMoveRange(duration).max);
  const moves = withEndTimes(capped, duration);
  // Only the obvious opening chat and closing goodbye are marked as talk; nothing in between.
  return markOpeningAndClosingTalk(moves, captions);
}
