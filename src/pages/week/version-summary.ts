// What a video's "My version" changes, as My Week's details show it (2026-12-06): short parts ("Intro skipped",
// "1 move repeated", "1 move slowed down") that a one-video details joins into one line under its "My version ›" pill
// and a routine's video card lists under "Saved edits"; and the one-video list, one plain line per change.
// Pure: the changes come from `changesOf` (src/features/play), the words from my-week-content.ts.
import type { Change } from "../../features/play";
import { weekPageText as t } from "./my-week-content";

const isSlow = (speed: number): boolean => speed < 1;

/** The parts that apply, in a fixed order: skipped, repeated, slowed down, sped up, order changed. */
export function versionParts(changes: readonly Change[]): string[] {
  const skipped = changes.filter((c): c is Extract<Change, { kind: "skipped" }> => c.kind === "skipped");
  const repeated = changes.filter((c) => c.kind === "repeat").length;
  const speeds = changes.filter((c): c is Extract<Change, { kind: "speed" }> => c.kind === "speed");
  const slowed = speeds.filter((c) => isSlow(c.speed)).length;
  const spedUp = speeds.length - slowed;
  return [
    skipped.length === 1 ? t.summarySkippedOne(skipped[0].name) : skipped.length > 1 ? t.summarySkipped(skipped.length) : "",
    repeated > 0 ? t.summaryRepeated(repeated) : "",
    slowed > 0 ? t.summarySlowed(slowed) : "",
    spedUp > 0 ? t.summarySpedUp(spedUp) : "",
    changes.some((c) => c.kind === "order") ? t.summaryReordered : "",
  ].filter(Boolean);
}

/** The one-line summary: "Intro skipped · 1 move repeated · 1 move slowed down" ("" with no changes). */
export const versionSummary = (changes: readonly Change[]): string => versionParts(changes).join(" · ");

/** One line per change, in `changesOf`'s reading order; a version with none it can name says so. */
export function versionLines(changes: readonly Change[]): string[] {
  if (changes.length === 0) return [t.changeNone];
  return changes.map((c) => {
    if (c.kind === "skipped") return t.changeSkipped(c.name);
    if (c.kind === "repeat") return t.changeRepeat(c.name, c.times);
    if (c.kind === "speed") return t.changeSpeed(c.name, c.speed);
    return t.changeOrder;
  });
}
