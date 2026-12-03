// Strategy 3, "captions-heuristic": no key and no chapters, so guess from phrases teachers
// say when they change move ("next", "come into", "other side"...). This is ROUGH: it cannot
// tell "now breathe" from "now step forward", and names are just the words after the phrase.
import type { CaptionLine, Move } from "../../shared/types";
import { cuePhrases, fillerWords, movesSettings, movesText, otherSideCues } from "./content";
import { markOpeningAndClosingTalk } from "./talk";
import { inOrder, mergeShortMoves, withEndTimes, type MoveStart } from "./timing";

function escapeForRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Whole words only, so "now" does not match inside "know".
const cuePattern = new RegExp(`(?<![a-z'])(${cuePhrases.map(escapeForRegex).join("|")})(?![a-z'])`);

/** Lower case, plain apostrophes, no "[Music]" markers or punctuation. */
function clean(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Finds the first cue phrase in a caption line. Returns the cue and the words after it, or null. Pure. */
export function findCue(text: string): { cue: string; after: string } | null {
  const cleaned = clean(text);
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

/** Makes a short name from the words after a cue: drops filler at the front, keeps a few words. Pure. */
export function nameFromWords(text: string): string {
  const words = clean(text).split(" ").filter(Boolean);
  while (words.length > 0 && fillerWords.includes(words[0])) words.shift();
  const name = words.slice(0, movesSettings.nameWords).join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Evenly sized pieces of about `chunkSeconds`, named "Part 1", "Part 2"... Pure. */
export function evenChunks(duration: number): MoveStart[] {
  const count = Math.max(1, Math.round(duration / movesSettings.chunkSeconds));
  const size = duration / count;
  return Array.from({ length: count }, (_, i) => ({ name: movesText.part(i + 1), start: i * size }));
}

/** Splits on cue phrases, at most one move per `heuristicMinMoveSeconds`. Pure. */
export function cueStarts(captions: CaptionLine[]): MoveStart[] {
  const starts: MoveStart[] = [{ name: movesText.firstMove, start: 0 }];
  captions.forEach((line, i) => {
    const found = findCue(line.text);
    if (!found) return;
    const last = starts[starts.length - 1];
    if (line.start - last.start < movesSettings.heuristicMinMoveSeconds) return;

    let name: string;
    if (otherSideCues.includes(found.cue)) {
      name = movesText.otherSide;
    } else {
      name = nameFromWords(found.after);
      // Captions break mid-sentence, so the useful words are often on the next line.
      if (name.split(" ").filter(Boolean).length < 2 && captions[i + 1]) {
        name = nameFromWords(`${found.after} ${captions[i + 1].text}`);
      }
    }
    starts.push({ name: name || movesText.part(starts.length + 1), start: line.start });
  });
  return starts;
}

/** The rough guess. Always returns a list (empty only when the video length is unknown). Pure. */
export function movesFromCaptions(captions: CaptionLine[], duration: number): Move[] {
  if (!(duration > 0)) return [];
  let starts = inOrder(cueStarts(captions), duration);
  // Too few cues means long stretches with no pause at all; even chunks are more useful than that.
  if (duration / starts.length > movesSettings.heuristicMaxAverageSeconds) {
    starts = evenChunks(duration);
  }
  const moves = withEndTimes(mergeShortMoves(starts, duration, movesSettings.minMoveSeconds), duration);
  // Only the obvious opening chat and closing goodbye are marked as talk; nothing in between.
  return markOpeningAndClosingTalk(moves, captions);
}
