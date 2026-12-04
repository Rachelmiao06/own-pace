// Marks parts that are not exercise as "talk" (opening chat, sponsor reads, the outro), so "my version"
// can leave them out by default. Nothing is removed here. When unsure a part stays a move.
import type { Move } from "../../shared/types";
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
const hasIntroOutroWord = anyOf(talkWords.introOutro);
const hasRealRest = anyOf(talkWords.realRest);

/** Whole words for Latin script (accents already removed by the caller), anywhere for Chinese, Japanese, Korean. */
function anyOfPlain(words: readonly string[]): (plain: string) => boolean {
  const latin = words.filter((word) => /[a-z]/.test(word));
  const other = words.filter((word) => !/[a-z]/.test(word));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${latin.map(escapeForRegex).join("|")})s?(?![\\p{L}\\p{N}])`, "u");
  return (plain) => pattern.test(plain) || other.some((word) => plain.includes(word));
}
const hasOpeningMoveWord = anyOfPlain(talkWords.openingMove);

/**
 * The AI route: the run of parts at the very start and the run at the very end whose names are talk words
 * ("Intro and warmup talk", "Explain circuits and workout", "Wrap up") are marked talk, even when they also name a
 * warm-up or workout. A real rest or relaxation stays a move. The first part that is not talk ends each run. Pure.
 */
export function markIntroOutro<T extends { name: string; kind?: MoveKind }>(parts: T[]): T[] {
  const talky = (part: T): boolean => part.kind === "talk" || (hasIntroOutroWord(part.name) && !hasRealRest(part.name));
  const out = parts.map((part) => ({ ...part }));
  for (let i = 0; i < out.length && talky(out[i]); i++) out[i].kind = "talk";
  for (let i = out.length - 1; i >= 0 && talky(out[i]); i--) out[i].kind = "talk";
  return out;
}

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

/**
 * True when a title or name, already plain (lower case, accents removed, see `plainText`), has a word that makes a
 * first part a move however short it is ("Warm-up", "Breathing", "热身"). Pure.
 */
export function namesOpeningMove(plain: string): boolean {
  return hasOpeningMoveWord(plain);
}

/** True when a name says it is talk at the start or end of a class ("Overview", "Workout Structure"). Pure. */
export function namesIntroOutro(name: string): boolean {
  return hasIntroOutroWord(name) && !hasRealRest(name);
}

/** True when any part of a cut is talk, so "Skip intro and talk" has something to skip. Pure. */
export function hasTalk(moves: ReadonlyArray<{ kind?: MoveKind }>): boolean {
  return moves.some((move) => move.kind === "talk");
}

/** AI route: trusts the model's "talk" unless the name it gave clearly names exercise. Pure. */
export function kindFromAi(kind: unknown, name: string): MoveKind {
  return kind === "talk" && !namesExercise(name) ? "talk" : "move";
}

const hasCaptionMoveWord = anyOf(talkWords.captionMove);

/**
 * True when a caption line guides exercise: it names a body part or a movement, or tells the breath what to do.
 * "Today's workout" and "a quick stretch routine" do not count: that is how teachers chat about the class. Pure.
 */
export function guidesMove(text: string): boolean {
  return hasInstruction(text) || hasCaptionMoveWord(text);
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
