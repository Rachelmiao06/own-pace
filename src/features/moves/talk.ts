// Marks parts that are not exercise as "talk" (opening chat, sponsor reads, the outro), so "my version"
// can leave them out by default. Nothing is removed here. When unsure a part stays a move.
import type { CaptionLine, Move } from "../../shared/types";
import { talkWords } from "./content";

export type MoveKind = NonNullable<Move["kind"]>;

/** Lower case, plain apostrophes, hyphens kept, other punctuation turned into spaces. */
function clean(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9'-]+/g, " ")
    .trim();
}

function escapeForRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A test for "any of these words or phrases, whole, with an optional plural s". */
function anyOf(words: string[]): (text: string) => boolean {
  const pattern = new RegExp(`(?<![a-z0-9'-])(${words.map(escapeForRegex).join("|")})s?(?![a-z0-9'-])`);
  return (text) => pattern.test(clean(text));
}

const hasAlwaysMoveWord = anyOf(talkWords.alwaysMove);
const hasChapterTalkWord = anyOf(talkWords.chapterTalk);
const hasOpeningTalk = anyOf(talkWords.openingTalk);
const hasClosingTalk = anyOf(talkWords.closingTalk);
const hasInstruction = anyOf(talkWords.instruction);

/** True when a caption line greets ("welcome", "hi everyone"). Pure. */
export const greets = hasOpeningTalk;
/** True when a caption line says goodbye ("thanks for watching", "subscribe"). Pure. */
export const saysGoodbye = hasClosingTalk;

/** True when a name or title clearly names exercise ("Final relaxation", "Breathing"). Pure. */
export function namesExercise(name: string): boolean {
  return hasAlwaysMoveWord(name);
}

/** Chapters route: "talk" for titles like "Intro", "Sponsor", "Thanks for watching". Pure. */
export function kindFromChapterTitle(title: string): MoveKind {
  return hasChapterTalkWord(title) && !namesExercise(title) ? "talk" : "move";
}

/** AI route: trusts the model's "talk" unless the name it gave clearly names exercise. Pure. */
export function kindFromAi(kind: unknown, name: string): MoveKind {
  return kind === "talk" && !namesExercise(name) ? "talk" : "move";
}

/** True when the captions are only chat: no instruction word anywhere. */
function onlyChat(lines: CaptionLine[]): boolean {
  return lines.length > 0 && lines.every((line) => !hasInstruction(line.text) && !hasAlwaysMoveWord(line.text));
}

/**
 * Rough-guess route: marks only the first part as talk when its captions greet ("welcome", "hi everyone")
 * and never guide a move, and the last part when its captions say goodbye ("thanks for watching",
 * "subscribe") and never guide a move. Needs at least three parts, so a move is always left. Pure.
 */
export function markOpeningAndClosingTalk(moves: Move[], captions: CaptionLine[]): Move[] {
  if (moves.length < 3) return moves;
  const linesIn = (move: Move): CaptionLine[] =>
    captions.filter((line) => line.start >= move.start && line.start < move.end);
  const first = moves[0];
  const last = moves[moves.length - 1];
  const openingIsTalk = onlyChat(linesIn(first)) && linesIn(first).some((line) => hasOpeningTalk(line.text));
  const closingIsTalk = onlyChat(linesIn(last)) && linesIn(last).some((line) => hasClosingTalk(line.text));
  return moves.map((move, i) =>
    (i === 0 && openingIsTalk) || (i === moves.length - 1 && closingIsTalk) ? { ...move, kind: "talk" } : move,
  );
}

/** A part made by joining two parts is talk only if both were talk. Pure. */
export function joinedKind(a: MoveKind | undefined, b: MoveKind | undefined): MoveKind | undefined {
  return a === "talk" && b === "talk" ? "talk" : undefined;
}

/** If every part ended up talk, something is off: keep them all as moves instead. Pure. */
export function keepAMove<T extends { kind?: MoveKind }>(parts: T[]): T[] {
  if (parts.length === 0 || parts.some((part) => part.kind !== "talk")) return parts;
  return parts.map((part) => {
    const copy = { ...part };
    delete copy.kind;
    return copy;
  });
}
