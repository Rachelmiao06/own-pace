// Strategy 2, "chapters": each chapter the creator added is one move.
import type { Chapter, Move } from "../../shared/types";
import { movesSettings, movesText } from "./content";
import { inOrder, withEndTimes } from "./timing";

/** Returns null when there are too few usable chapters, so the caller moves on to the next strategy. Pure. */
export function movesFromChapters(chapters: Chapter[], duration: number): Move[] | null {
  const starts = inOrder(
    chapters.map((chapter, i) => ({
      name: chapter.title.trim() || movesText.part(i + 1),
      start: chapter.start,
    })),
    duration,
  );
  if (starts.length < movesSettings.minChapters) return null;
  // Chapters are the creator's own split, so short ones are kept as they are.
  return withEndTimes(starts, duration);
}
