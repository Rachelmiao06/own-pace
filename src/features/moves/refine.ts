// Chapters and captions together: a chapter is the big name, the captions find the moves inside it.
// YouTube's automatic chapters are often 2 to 4 minutes long ("Circuit one repeat", "Lower body workout"), which is
// several moves. A chapter longer than `splitChapterSeconds` is cut again where the caption cut starts a part
// inside it. A part the captions could name keeps that name; one they could not keeps the chapter's title, and
// neighbours with the same name are one part, so nothing nameless is added. Pure.
import type { Move } from "../../shared/types";
import { movesSettings } from "./content";
import { goodEnough, type CaptionPart } from "./heuristic";
import { talkOnly, withEndTimes, type MoveStart } from "./timing";

/** True when the captions gave this part a name of its own (a pose, the teacher's words, a rest, or talk). */
const hasOwnName = (part: CaptionPart): boolean => part.source !== "guess";

/**
 * `chapters` (finished moves from the chapters route) cut again inside the long ones with `parts` (the caption
 * cut). Returned unchanged when the caption cut is empty or not good enough to trust.
 */
export function refineChapters(chapters: Move[], parts: CaptionPart[], duration: number): Move[] {
  if (parts.length === 0 || !goodEnough(parts, duration)) return chapters;
  const near = movesSettings.heuristicMinMoveSeconds;
  const out: MoveStart[] = [];
  const push = (start: MoveStart): void => {
    const before = out[out.length - 1];
    // Same name twice in a row is one part (the chapter's title on both sides of nothing).
    if (before && before.name === start.name && before.kind === start.kind) return;
    out.push(start);
  };
  for (const chapter of chapters) {
    const whole: MoveStart = { name: chapter.name, start: chapter.start, ...talkOnly(chapter.kind) };
    // A talk chapter ("Intro", "Sponsor") and a short chapter stay as the creator or YouTube cut them.
    if (chapter.kind === "talk" || chapter.end - chapter.start <= movesSettings.splitChapterSeconds) {
      out.push(whole);
      continue;
    }
    // Not right at the chapter's edges: a caption cut that close is the chapter's own boundary, heard a little off.
    const inside = parts.filter((p) => hasOwnName(p) && p.start > chapter.start + near / 2 && p.start < chapter.end - near);
    if (inside.length === 0) {
      out.push(whole);
      continue;
    }
    // What the captions say starts at the chapter's own start, if anything does.
    const atStart = parts.find((p) => hasOwnName(p) && Math.abs(p.start - chapter.start) <= near / 2);
    out.push(atStart ? { name: atStart.name, start: chapter.start, ...talkOnly(atStart.kind) } : whole);
    for (const part of inside) push({ name: part.name, start: part.start, ...talkOnly(part.kind) });
  }
  return withEndTimes(out, duration);
}
