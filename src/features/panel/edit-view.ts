// Pure decisions for the edit list on the card ("my version"): turns a version and its play order into the rows the
// card draws, with their tags and states. No DOM and no chrome.*, so all of it is unit tested in node.
// The version and play order come from the edit feature (types only here); the card never changes them itself,
// it reports an EditAction and the controller applies it (my-version.ts).
import type { PanelViewV2 } from "../../shared/types";
import type { Segment, VersionStep, VideoVersion } from "../edit";
import { editContent } from "./content";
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
/** The switches under "⋯". `music` is left out while the music is hidden (`featureFlags.music`): no switch is drawn. */
export type CardOptions = Record<Exclude<CardOption, "music">, boolean> & { music?: boolean };

/** One row of the edit list. */
export interface EditRowView {
  id: string;
  /** Place in my order, 0-based. */
  index: number;
  name: string;
  /** The move's start in the video, "4:05". */
  time: string;
  removed: boolean;
  /** A copy made with "+": its remove action deletes it instead. */
  isCopy: boolean;
  speed: number;
  /** Small tags on a changed row, in this order: "talk", "0.75×", "copy". */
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

/** Tags for each step: "talk" for talk parts, the speed when it is not 1, and "copy" on copies. */
export function stepTags(steps: VersionStep[]): string[][] {
  return steps.map((step) => {
    const tags: string[] = [];
    if (isTalk(step)) tags.push(editContent.talkTag);
    if (step.speed !== 1) tags.push(editContent.speed(step.speed));
    if (step.copyOf !== null) tags.push(editContent.copyTag);
    return tags;
  });
}

/** How long a step plays in my version: its stretch of video at its own speed, in seconds. */
export function stepSeconds(step: VersionStep): number {
  const speed = step.speed > 0 ? step.speed : 1;
  return Math.max(0, step.move.end - step.move.start) / speed;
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
 * The rows of the edit list. `currentIndex` is the player's place in the play order (`segments`): that row is
 * "current". No row is marked done: after a reorder or a scrub, "everything above is done" was not true, and the
 * progress line already says how far along the practice is. Each row shows how long it plays in my version, not
 * where it sits in the original video (those times ran out of order as soon as a row was moved).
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
    else if (!finished && at === currentIndex) state = "current";
    return {
      id: step.id,
      index,
      name: step.move.name,
      time: formatTime(stepSeconds(step)),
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

/** One item of a row's ⋯ menu. `disabled` items are drawn greyed (Move up on the first row). */
export interface RowMenuItem {
  kind: "speed" | "duplicate" | "remove" | "restore" | "deleteCopy" | "up" | "down";
  label: string;
  disabled: boolean;
}

/**
 * The ⋯ menu of a row: Playback speed, Duplicate move, Remove move (Put back on a removed row, Delete copy on a copy),
 * Move up, Move down. Pure.
 */
export function rowMenu(row: Pick<EditRowView, "index" | "removed" | "isCopy">, total: number): RowMenuItem[] {
  const take: RowMenuItem = row.removed
    ? { kind: "restore", label: editContent.menuPutBack, disabled: false }
    : row.isCopy
      ? { kind: "deleteCopy", label: editContent.menuDeleteCopy, disabled: false }
      : { kind: "remove", label: editContent.menuRemove, disabled: false };
  return [
    { kind: "speed", label: editContent.menuSpeed, disabled: row.removed },
    { kind: "duplicate", label: editContent.menuDuplicate, disabled: false },
    take,
    { kind: "up", label: editContent.menuUp, disabled: row.index <= 0 },
    { kind: "down", label: editContent.menuDown, disabled: row.index >= total - 1 },
  ];
}

/** The edit a menu item makes for row `id` at place `index`, or null for "speed" (it opens the speed choice). Pure. */
export function menuAction(kind: RowMenuItem["kind"], id: string, index: number, total: number): EditAction | null {
  switch (kind) {
    case "speed":
      return null;
    case "duplicate":
      return { type: "copy", id };
    case "remove":
    case "restore":
    case "deleteCopy":
      return { type: kind, id };
    case "up":
    case "down": {
      const to = keyboardMove(index, kind === "up" ? -1 : 1, total);
      return to === null ? null : { type: "move", id, to };
    }
  }
}

/** The speed chip's words: "1×", "0.85×". Pure. */
export function speedChip(speed: number): string {
  return editContent.speed(Math.round(speed * 100) / 100);
}
