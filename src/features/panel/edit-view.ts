// Pure decisions for the edit list on the card ("my version"): turns a version and its play order into the rows the
// card draws, with their tags and states. No DOM and no chrome.*, so all of it is unit tested in node.
// The version and play order come from the edit feature (types only here); the card never changes them itself,
// it reports an EditAction and the controller applies it (my-version.ts).
import type { PanelViewV2 } from "../../shared/types";
import type { Segment, VersionStep, VideoVersion } from "../edit";
import { editContent } from "./content";
import { matchPose, type PoseId } from "./figures";
import { formatTime } from "./view";
import type { RowState } from "./view-v2";
import type { CardExtras } from "./wiring-view";

/** What the user did in the edit list. Steps are named by id, so a click on a list that just changed is safe. */
export type EditAction =
  | { type: "move"; id: string; to: number }
  | { type: "speed"; id: string; speed: number }
  | { type: "copy"; id: string }
  | { type: "remove"; id: string }
  | { type: "restore"; id: string }
  | { type: "deleteCopy"; id: string }
  | { type: "reset" }
  /** Not an edit: start playing at this step. */
  | { type: "play"; id: string };

/** The quiet switches behind the card's "⋯". */
export type CardOption = "waitForMe" | "mirror" | "cues" | "music";
export type CardOptions = Record<CardOption, boolean>;

/** One row of the edit list. */
export interface EditRowView {
  id: string;
  /** Place in my order, 0-based. */
  index: number;
  name: string;
  /** The move's start in the video, "4:05". */
  time: string;
  pose: PoseId;
  removed: boolean;
  /** A copy made with "+": its remove action deletes it instead. */
  isCopy: boolean;
  speed: number;
  /** Small tags on a changed row, in this order: "talk", "0.75×", "copy 2". */
  tags: string[];
  /** Done, current or to come in the play order; "removed" for a removed row (never played). */
  state: RowState | "removed";
  /** Index of this row's part in the play order, -1 when removed. */
  playIndex: number;
}

export interface EditListView {
  rows: EditRowView[];
  /** True when the version differs from a fresh one, so "Reset to original" has something to do. */
  changed: boolean;
  /** A short quiet note after loading (saved moves dropped, or unreadable); "" for none. */
  note: string;
}

/** What the card is given when it is editing: the v2 view plus the edit list, the switches and the extras. */
export interface CardViewV2 extends PanelViewV2, CardExtras {
  edit?: EditListView;
  options?: CardOptions;
}

const isTalk = (step: VersionStep): boolean => step.move.kind === "talk";

/** Tags for each step: "talk" for talk parts, the speed when it is not 1, and "copy N" on copies. */
export function stepTags(steps: VersionStep[]): string[][] {
  // A copy's number counts the original as 1 and the copies 2, 3, ... in list order.
  const copiesSeen = new Map<string, number>();
  return steps.map((step) => {
    const tags: string[] = [];
    if (isTalk(step)) tags.push(editContent.talkTag);
    if (step.speed !== 1) tags.push(editContent.speed(step.speed));
    if (step.copyOf !== null) {
      const n = (copiesSeen.get(step.copyOf) ?? 1) + 1;
      copiesSeen.set(step.copyOf, n);
      tags.push(editContent.copyTag(n));
    }
    return tags;
  });
}

/**
 * True when the version is not what a fresh one looks like: a copy, a speed other than 1, a move removed that is
 * not talk (or talk put back), or the moves out of time order.
 */
export function isChanged(version: VideoVersion): boolean {
  const { steps } = version;
  if (steps.some((step) => step.copyOf !== null || step.speed !== 1 || step.removed !== isTalk(step))) return true;
  return steps.some((step, i) => i > 0 && step.move.start < steps[i - 1].move.start);
}

/** The quiet note after loading, or "". */
export function loadNote(dropped: number, problem: string | undefined): string {
  if (dropped > 0) return editContent.droppedNote(dropped);
  return problem ? editContent.unreadableNote : "";
}

/**
 * The rows of the edit list. `currentIndex` is the player's place in the play order (`segments`); rows of parts
 * already played are "done", the playing one "current". After the last part, every kept row is done.
 */
export function describeEditList(
  version: VideoVersion,
  segments: Segment[],
  currentIndex: number,
  finished: boolean,
  note = "",
): EditListView {
  const playIndex = new Map(segments.map((segment, i) => [segment.stepId, i]));
  const tags = stepTags(version.steps);
  const rows = version.steps.map((step, index): EditRowView => {
    const at = playIndex.get(step.id) ?? -1;
    let state: EditRowView["state"] = "todo";
    if (step.removed || at < 0) state = "removed";
    else if (finished) state = "done";
    else if (at === currentIndex) state = "current";
    else if (at < currentIndex) state = "done";
    return {
      id: step.id,
      index,
      name: step.move.name,
      time: formatTime(step.move.start),
      pose: matchPose(step.move.name),
      removed: step.removed,
      isCopy: step.copyOf !== null,
      speed: step.speed,
      tags: tags[index],
      state,
      playIndex: at,
    };
  });
  return { rows, changed: isChanged(version), note };
}

/**
 * Where a dragged row lands: the place in the list (as `moveStep` counts it, with the row already taken out) for a
 * pointer at `y`, given the vertical middle of every row now. Pure.
 */
export function dropIndex(middles: number[], y: number, from: number): number {
  return middles.filter((middle, i) => i !== from && middle < y).length;
}

/** The new place for a row moved one step up (-1) or down (+1) by keyboard, or null when it cannot move. */
export function keyboardMove(index: number, delta: -1 | 1, total: number): number | null {
  const to = index + delta;
  return to >= 0 && to < total ? to : null;
}

/** A short fingerprint of what the edit rows show (not their done/current state), to know when to rebuild them. */
export function editSignature(rows: EditRowView[]): string {
  return rows.map((r) => [r.id, r.name, r.time, r.removed, r.speed, r.tags.join(","), r.playIndex >= 0].join("|")).join("\n");
}
