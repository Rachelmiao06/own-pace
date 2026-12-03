// Finds pose and exercise names in caption text, and infers a plain name ("Rest", "Breathing", "Flow") for a
// stretch of captions that names none. Pure; the word lists live in content.ts.
import { inferredNames, inferredWords, intoPose, poseWords } from "./content";

const sidedNames = new Set(poseWords.filter((pose) => pose.sided).map((pose) => pose.name));

/** True for a move done once per side (a lunge, a twist), which gets the side in its name. Pure. */
export function isSided(name: string): boolean {
  return sidedNames.has(name);
}

/** Lower case, plain apostrophes, no "[Music]" markers or punctuation. Pure. */
export function cleanCaption(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** One pose named in a caption line. `weight` is 3 when the teacher is going into it, else 1; half for a starting position. */
export interface PoseMention {
  name: string;
  /** Where in the cleaned text the pose starts. */
  at: number;
  weight: number;
}

/**
 * Every pose named in one caption line, in the order they appear. A longer, more specific name wins over a
 * shorter one at the same place ("side plank", not "plank"). Pure.
 */
export function posesIn(text: string): PoseMention[] {
  const cleaned = cleanCaption(text);
  const found: PoseMention[] = [];
  const taken: Array<[number, number]> = [];
  for (const pose of poseWords) {
    const pattern = new RegExp(pose.match.source, "g");
    for (let m = pattern.exec(cleaned); m; m = pattern.exec(cleaned)) {
      const from = m.index;
      const to = from + m[0].length;
      if (m[0].length === 0) {
        pattern.lastIndex += 1;
        continue;
      }
      // Earlier entries are more specific; a match inside one already found is the same words.
      if (taken.some(([a, b]) => from < b && to > a)) continue;
      taken.push([from, to]);
      const weight = intoPose.test(cleaned.slice(Math.max(0, from - 24), from)) ? 3 : 1;
      found.push({ name: pose.name, at: from, weight: pose.base ? weight / 2 : weight });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** The pose a stretch of captions is about: the one with the most weight, the earliest on a tie. null if none. Pure. */
export function mainPose(texts: string[]): string | null {
  return poseScore(texts)?.name ?? null;
}

/** Like `mainPose`, with the pose's total weight. Pure. */
export function poseScore(texts: string[]): { name: string; weight: number } | null {
  const score = new Map<string, { weight: number; first: number }>();
  let order = 0;
  for (const text of texts) {
    for (const mention of posesIn(text)) {
      const entry = score.get(mention.name) ?? { weight: 0, first: order };
      entry.weight += mention.weight;
      score.set(mention.name, entry);
      order += 1;
    }
  }
  let best: string | null = null;
  let bestScore = { weight: 0, first: Infinity };
  for (const [name, entry] of score) {
    if (entry.weight > bestScore.weight || (entry.weight === bestScore.weight && entry.first < bestScore.first)) {
      best = name;
      bestScore = entry;
    }
  }
  return best === null ? null : { name: best, weight: bestScore.weight };
}

/** How many times any of `words` appears in some text, as whole words (a trailing "s" allowed). Pure. */
export function countWords(cleaned: string, words: readonly string[]): number {
  let count = 0;
  for (const word of words) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    count += cleaned.match(new RegExp(`(?<![a-z'])${escaped}s?(?![a-z'])`, "g"))?.length ?? 0;
  }
  return count;
}

/** Where a stretch sits in the video, for names only the first or last part can have. */
export interface Place {
  first: boolean;
  last: boolean;
  /** Seconds from the start of the video to the start of this stretch, and the video's length. */
  start: number;
  duration: number;
}

/**
 * A plain name for a stretch of captions that names no pose: "Welcome" or "Closing" at the ends, else "Rest",
 * "Breathing", "Warm-up", "Stretch" or "Flow" from its words. Never a number. Pure.
 */
export function inferName(texts: string[], place: Place, greets: boolean, saysGoodbye: boolean): string {
  const cleaned = cleanCaption(texts.join(" "));
  // countWords expects cleaned text.
  const movement = countWords(cleaned, inferredWords.movement);
  if (place.first && greets && movement <= 2) return inferredNames.welcome;
  if (place.last && (saysGoodbye || (countWords(cleaned, inferredWords.closing) > 0 && movement <= 4))) {
    return inferredNames.closing;
  }
  const rest = countWords(cleaned, inferredWords.rest);
  const breathing = countWords(cleaned, inferredWords.breathing);
  // A stretch full of body and movement words is a flow, however often it says "breathe".
  if (movement < 4 || movement < (rest + breathing) / 2) {
    if (rest >= 2 && rest >= breathing / 2) return inferredNames.rest;
    if (breathing >= 2) return inferredNames.breathing;
  }
  if (place.start < place.duration / 4 && countWords(cleaned, inferredWords.warmUp) > 0) return inferredNames.warmUp;
  if (countWords(cleaned, inferredWords.stretch) >= 2) return inferredNames.stretch;
  return inferredNames.flow;
}
