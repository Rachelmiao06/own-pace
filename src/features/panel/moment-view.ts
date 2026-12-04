// Pure decisions for the card's calm moments while my version plays (issue #30): the "Next" moment while the video
// jumps to the next move, and the quiet "Skipping…" line while a short removed stretch plays fast and muted. Also the
// Undo notice after a remove or a reset. No DOM and no chrome.*, so all of it is unit tested in node.
import { clampSpeed, type VersionStep, type VideoVersion } from "../edit";
import { editContent, momentContent, undoContent, undoSettings } from "./content";
import type { EditAction } from "./edit-view";
import type { CardMode } from "./view-v2";

/** What the card shows over the playing screen for a moment, if anything. */
export type CardMoment =
  /** The video is jumping: the next move's name, softly faded in and out. */
  | { kind: "next"; name: string }
  /** A short removed stretch is passing fast and quiet: one muted line instead of the progress line. */
  | { kind: "skipping"; text: string };

/** The parts of the segment player's state a moment depends on. */
export interface MomentState {
  index: number;
  phase: string;
  finished: boolean;
  skipping: boolean;
  transition: { next: string; until: number } | null;
}

/** A segment of the play order, as far as the moment needs it. */
export interface MomentSegment {
  start: number;
  end: number;
}

/**
 * The words for a short removed stretch passing between the part before `index` and the part at `index`: the
 * removed move's name, "the talk" when it was talk, or "a short pause" when no removed move lies there.
 */
export function skippingText(steps: VersionStep[], segments: MomentSegment[], index: number): string {
  const before = segments[index - 1];
  const after = segments[index];
  if (!before || !after || after.start <= before.end) return momentContent.skippingPause;
  const gap = steps.filter((step) => step.removed && step.move.start < after.start && step.move.end > before.end);
  if (gap.length === 0) return momentContent.skippingPause;
  const move = gap.find((step) => step.move.kind !== "talk");
  return move ? momentContent.skippingMove(move.move.name) : momentContent.skippingTalk;
}

/**
 * The moment to show now, or undefined. A jump ("Next") wins over a fast skip; neither shows during a hold or once
 * the version has finished, and a transition whose time has run out is ignored even if no change has cleared it yet.
 */
export function describeMoment(
  state: MomentState,
  steps: VersionStep[],
  segments: MomentSegment[],
  now: number,
): CardMoment | undefined {
  if (state.finished || state.phase !== "playing") return undefined;
  const t = state.transition;
  if (t && t.next.trim() !== "" && now < t.until) return { kind: "next", name: t.next };
  if (state.skipping) return { kind: "skipping", text: skippingText(steps, segments, state.index) };
  return undefined;
}

/** The moment the card really draws: only on the playing screen, never over a hold, the rest or "Class done". */
export function visibleMoment(mode: CardMode, moment: CardMoment | undefined): CardMoment | undefined {
  return mode === "playing" ? moment : undefined;
}

/** A short fingerprint of a moment, so the card only rewrites it when it changes. */
export function momentSignature(moment: CardMoment | undefined): string {
  if (!moment) return "";
  return moment.kind === "next" ? `next|${moment.name}` : `skip|${moment.text}`;
}

/**
 * The words of the Undo notice after an edit (+, −, Restore, a reorder, a committed speed change, Remove, Delete copy,
 * Reset), or null for one that needs none. `before` is the version before the edit.
 */
export function undoText(action: EditAction, before: VideoVersion): string | null {
  if (action.type === "reset") return undoContent.reset;
  if (action.type === "deleteCopy") return undoContent.copyDeleted;
  if (action.type === "move") return undoContent.reordered;
  const step = before.steps.find((s) => s.id === action.id);
  if (!step) return null;
  if (action.type === "remove") return undoContent.removed(step.move.name);
  if (action.type === "skip") return step.copyOf !== null ? undoContent.copyRemoved : undoContent.skipped(step.move.name);
  if (action.type === "restore") return undoContent.restored(step.move.name);
  if (action.type === "copy") return undoContent.copied;
  if (action.type === "speed") return undoContent.speedChanged(step.move.name, editContent.speed(clampSpeed(action.speed)));
  return null;
}

/** How long the Undo notice after an edit stays (ms): "Copy added · Undo" 4 s, with Restart from first move 8 s, else 5 s. */
export function undoMs(action: EditAction, restart: boolean): number {
  if (restart) return undoSettings.restartMs;
  return action.type === "copy" ? undoSettings.copyMs : undoSettings.undoMs;
}
