// Strategy 2, "chapters": each chapter the creator added is one move.
import type { Chapter, Move } from "../../shared/types";
import { chapterTrust, geminiSettings, genericChapterWords, languagePacks, movesSettings, movesText } from "./content";
import { namesForeignPose } from "./foreign";
import { plainText } from "./language";
import { posesIn } from "./poses";
import { keepAMove, kindFromChapterTitle, namesIntroOutro, namesOpeningMove } from "./talk";
import { inOrder, talkOnly, withEndTimes, type MoveStart } from "./timing";

/** Returns null when there are too few usable chapters, so the caller moves on to the next strategy. Pure. */
export function movesFromChapters(chapters: Chapter[], duration: number): Move[] | null {
  const starts = inOrder(
    chapters.map((chapter) => ({
      name: chapter.title.trim() || movesText.untitledChapter,
      start: chapter.start,
      // "Intro", "Sponsor", "Thanks for watching"... are talk; "Final relaxation" never is.
      ...talkOnly(kindFromChapterTitle(chapter.title)),
    })),
    duration,
  );
  if (starts.length < movesSettings.minChapters) return null;
  // Chapters are the creator's own split, so short ones are kept as they are.
  return withEndTimes(keepAMove(markOpeningChapter(starts)), duration);
}

/**
 * True when a chapter title names a move: a known pose or exercise in any language with a word list, or a word like
 * "Warm-up", "Breathing", "Stretch". "Workout" alone does not count. Pure.
 */
export function titleNamesMove(title: string): boolean {
  return posesIn(title).length > 0 || namesOpeningMove(plainText(title)) || namesForeignPose(title, Object.values(languagePacks));
}

/**
 * The first chapter, at 0:00, is the opening (talk, tagged Intro) when its title names no move and it is short:
 * a channel bumper, the video's title as a title card, "Workout Structure" (eval mode B, 2026-12-03). Under
 * `openingChapterMaxSeconds`, or under `openingTalkMaxSeconds` with a talk word in the title. A real first move
 * ("Child's pose", "Air Squats", "Warm-up") never changes. `starts` sorted. Pure.
 */
export function markOpeningChapter(starts: MoveStart[]): MoveStart[] {
  const [first, second] = starts;
  if (!first || !second || first.start > 0 || first.kind === "talk" || titleNamesMove(first.name)) return starts;
  const seconds = second.start - first.start;
  const max = namesIntroOutro(first.name) ? movesSettings.openingTalkMaxSeconds : movesSettings.openingChapterMaxSeconds;
  if (seconds >= max) return starts;
  return [{ ...first, kind: "talk" }, ...starts.slice(1)];
}

/**
 * Why these chapters are not a list of moves, or null when they look like one (issue 102). Checked before they are
 * used, so a bad list falls back to the caption cut:
 * - two chapters cover most of the video and the longest is long and has a generic title or alone covers
 *   `mostOfVideoShare` ("Warm up / Workout (27 min) / Cool down"); a long chapter that names a pose is a hold;
 * - fewer than `minSpecificChapters` titles name anything specific, and generic ones ("Intro", "Main workout",
 *   "Circuit one", "レッスン") are at least as many. Only for coarse lists: fine chapters (about one per move) are
 *   kept whatever their titles, because "Exercise 1, Exercise 2…" every 50 s are moves.
 * The reason is plain text for the debug trace; it never holds a title. Pure.
 */
export function chapterDoubt(chapters: Chapter[], duration: number): string | null {
  const starts = inOrder(chapters.map((chapter) => ({ name: chapter.title, start: chapter.start })), duration);
  if (starts.length < movesSettings.minChapters || !(duration > 0)) return null;
  const parts = starts
    .map((s, i) => ({ title: s.name, seconds: (i + 1 < starts.length ? starts[i + 1].start : duration) - s.start }))
    .sort((a, b) => b.seconds - a.seconds);
  const [first, second] = parts;
  const share = (first.seconds + (second?.seconds ?? 0)) / duration;
  // A long chapter called "Workout" is several moves; a long one called "Pigeon" is a long hold.
  const vague = genericTitle(first.title) || first.seconds / duration >= chapterTrust.mostOfVideoShare;
  if (first.seconds >= chapterTrust.bigChapterSeconds && share >= chapterTrust.twoChaptersShare && vague) {
    return `two chapters cover ${Math.round(share * 100)}% of the video`;
  }
  const coarse = duration / starts.length > geminiSettings.fineChapterSeconds;
  const generic = starts.filter((s) => genericTitle(s.name)).length;
  const specific = starts.filter((s) => !genericTitle(s.name) && kindFromChapterTitle(s.name) !== "talk").length;
  if (coarse && specific < chapterTrust.minSpecificChapters && generic >= Math.max(1, specific)) {
    return `only ${specific} of ${starts.length} chapter titles name a move`;
  }
  return null;
}

/** True when a chapter title only says where in the class you are ("Intro", "Main workout", "Circuit 2"). Pure. */
export function genericTitle(title: string): boolean {
  let rest = ` ${plainText(title).replace(/\d+/g, " ")} `;
  // Longest words first, so "main workout" goes before "main".
  for (const word of [...genericChapterWords].sort((a, b) => b.length - a.length)) {
    const cjk = !/[a-z]/.test(word);
    rest = cjk ? rest.split(word).join(" ") : rest.split(` ${word} `).join("  ");
  }
  return rest.trim() === "";
}

/**
 * Why a finished chapters list still has a part much longer than the rest (over `outlierSeconds` and
 * `outlierFactor` times the median of the others) whose title is generic or which is most of the video, or null.
 * Checked after the long chapters were cut again with
 * the captions: a chapter the captions could split is fine, one they could not means the list is not moves. Pure.
 */
export function tooLongPart(moves: Move[]): string | null {
  if (moves.length < 2) return null;
  const lengths = moves.map((m) => m.end - m.start);
  const total = lengths.reduce((a, b) => a + b, 0);
  const at = lengths.indexOf(Math.max(...lengths));
  const longest = lengths[at];
  const others = lengths.filter((_, i) => i !== at).sort((a, b) => a - b);
  const median = others[Math.floor(others.length / 2)];
  // "Sleeping swan, 3 minutes each side" is a long hold, not a hidden list, unless it is most of the video.
  const vague = genericTitle(moves[at].name) || longest / total >= chapterTrust.mostOfVideoShare;
  if (vague && longest > chapterTrust.outlierSeconds && longest > chapterTrust.outlierFactor * median) {
    return `one part is ${Math.round(longest / 60)} min, the others about ${Math.round(median)} s`;
  }
  return null;
}
