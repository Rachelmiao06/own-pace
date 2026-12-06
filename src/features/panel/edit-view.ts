// Pure decisions for the edit list on the card ("my version"): turns a version and its play order into the rows the
// card draws, with their tags and states. No DOM and no chrome.*, so all of it is unit tested in node.
// The version and play order come from the edit feature (types only here); the card never changes them itself,
// it reports an EditAction and the controller applies it (my-version.ts).
import type { PanelViewV2 } from "../../shared/types";
import type { Move } from "../../shared/types";
import type { Segment, VersionStep, VideoVersion } from "../edit";
import { editContent, tooltipContent } from "./content";
import { formatTime } from "./view";
import type { RowState } from "./view-v2";
import type { CardExtras } from "./wiring-view";

/** What the user did in the edit list. Steps are named by id, so a click on a list that just changed is safe. */
export type EditAction =
  | { type: "move"; id: string; to: number }
  | { type: "speed"; id: string; speed: number }
  | { type: "copy"; id: string }
  /** The row's −: a move from the cut is struck through (Restore brings it back); a copy is taken out. */
  | { type: "skip"; id: string }
  | { type: "remove"; id: string }
  | { type: "restore"; id: string }
  | { type: "deleteCopy"; id: string }
  | { type: "reset" }
  /** Not an edit: start playing at this step. */
  | { type: "play"; id: string };

/** The quiet switches behind the card's "⋯". */
export type CardOption = "waitForMe" | "skipTalk" | "mirror" | "fullTimer" | "cues" | "music";
/** The switches in Playback settings. `music` (calm music instead of the video's sound) is left out while hidden (`featureFlags.music`). */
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
  /** Ready: nothing has started, the video waits paused and the card shows Start (#96). */
  ready?: boolean;
  options?: CardOptions;
  /** The one-time tip line at the top of the move list (hint-view.ts). */
  hint?: boolean;
}

const isTalk = (step: VersionStep): boolean => step.move.kind === "talk";

/** The hint under "Skip intro and talk": when it is on and no row is talk, it says so quietly instead of doing nothing. */
export function skipTalkHint(edit: EditListView | undefined, skipTalk: boolean): string {
  const talkTags = new Set<string>(Object.values(editContent.talkTags));
  const noTalk = edit !== undefined && edit.rows.length > 0 && !edit.rows.some((row) => row.tags.some((tag) => talkTags.has(tag)));
  return skipTalk && noTalk ? editContent.noTalk : editContent.skipTalkHint;
}

/** Which kind of talk a part is: before the first move, between moves, or after the last move. */
export type TalkKind = "intro" | "talk" | "outro";

/**
 * The kind of each talk part, by where it sits in the video (time order, copies left out): talk before the first
 * part that is not talk is "intro", after the last one "outro", anything between "talk". Keyed by the part's start.
 * A video that is all talk counts it as "talk". Pure.
 */
export function talkKinds(moves: Pick<Move, "start" | "kind">[]): Map<number, TalkKind> {
  const inTime = [...moves].sort((a, b) => a.start - b.start);
  const first = inTime.findIndex((m) => m.kind !== "talk");
  const last = inTime.length - 1 - [...inTime].reverse().findIndex((m) => m.kind !== "talk");
  const kinds = new Map<number, TalkKind>();
  inTime.forEach((m, i) => {
    if (m.kind !== "talk") return;
    kinds.set(m.start, first < 0 ? "talk" : i < first ? "intro" : i > last ? "outro" : "talk");
  });
  return kinds;
}

/**
 * Tags for each step: "Intro", "Talk" or "Outro" for talk parts, the speed when it is not 1, and "Copy" on copies.
 */
export function stepTags(steps: VersionStep[]): string[][] {
  const kinds = talkKinds(steps.filter((step) => step.copyOf === null).map((step) => step.move));
  return steps.map((step) => {
    const tags: string[] = [];
    if (isTalk(step)) tags.push(editContent.talkTags[kinds.get(step.move.start) ?? "talk"]);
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
 * True when the version is not what a fresh one looks like: a copy, a speed other than 1, a part skipped (with
 * `skipTalk`, a part skipped that is not talk, or talk put back), or the moves out of time order.
 */
export function isChanged(version: VideoVersion, skipTalk = false): boolean {
  const { steps } = version;
  if (steps.some((step) => step.copyOf !== null || step.speed !== 1 || step.removed !== (skipTalk && isTalk(step)))) return true;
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
  skipTalk = false,
): EditListView {
  const playIndex = new Map<string, number>();
  segments.forEach((segment, i) => {
    if (!playIndex.has(segment.stepId)) playIndex.set(segment.stepId, i);
  });
  const currentStep = segments[currentIndex]?.stepId;
  const tags = stepTags(version.steps);
  const rows = version.steps.map((step, index): EditRowView => {
    const at = playIndex.get(step.id) ?? -1;
    let state: EditRowView["state"] = "todo";
    if (step.removed || at < 0) state = "removed";
    else if (!finished && step.id === currentStep) state = "current";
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
  return { rows, changed: isChanged(version, skipTalk), note };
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
  return rows.map((r) => [r.id, r.name, r.time, r.removed, r.speed, r.isCopy, r.tags.join(","), r.playIndex >= 0].join("|")).join("\n");
}

/**
 * The row's + and −. + puts a copy right below (its own row). − skips a move from the cut (struck through, Restore
 * brings it back) or takes a copy out; a skipped row shows only Restore. Pure.
 */
export function rowButtons(row: Pick<EditRowView, "removed" | "isCopy" | "name">): {
  copy: { label: string; tip: string } | null;
  minus: { kind: "skip" | "restore"; text: string; label: string; tip: string };
} {
  if (row.removed) return { copy: null, minus: { kind: "restore", text: editContent.restore, label: editContent.restoreLabel(row.name), tip: tooltipContent.restore } };
  return {
    copy: { label: editContent.copyLabel(row.name), tip: tooltipContent.plus },
    minus: row.isCopy
      ? { kind: "skip", text: editContent.minus, label: editContent.removeCopyLabel(row.name), tip: tooltipContent.removeCopy }
      : { kind: "skip", text: editContent.minus, label: editContent.skipLabel(row.name), tip: tooltipContent.skip },
  };
}

/** What the list just did on a row, so it can show it: a new copy, a skip, a drop. */
export type RowFeedbackKind = "added" | "skipped" | "settled";
/** Set by the list when the user acts, and read at the next redraw. */
export type PendingFeedback = { kind: "copy" | "skip" | "move"; id: string };

/**
 * Which row to show feedback on after the list is redrawn, or null. A copy: the row that was not there before
 * (right below the original when there is one); a skip: that row, once it is struck; a drop: the moved row.
 * `beforeIds` are the row ids before the edit. Pure.
 */
export function rowFeedback(
  pending: PendingFeedback | null,
  beforeIds: readonly string[],
  after: readonly Pick<EditRowView, "id" | "removed">[],
): { id: string; kind: RowFeedbackKind } | null {
  if (!pending) return null;
  if (pending.kind === "copy") {
    const known = new Set(beforeIds);
    const fresh = after.filter((row) => !known.has(row.id));
    if (fresh.length === 0) return null;
    const at = after.findIndex((row) => row.id === pending.id);
    const below = at >= 0 ? after[at + 1] : undefined;
    const row = below && !known.has(below.id) ? below : fresh[0];
    return { id: row.id, kind: "added" };
  }
  const row = after.find((r) => r.id === pending.id);
  if (!row) return null;
  if (pending.kind === "skip") return row.removed ? { id: row.id, kind: "skipped" } : null;
  return { id: row.id, kind: "settled" };
}

/**
 * A press on a row becomes a drag once the pointer has moved more than `thresholdPx` from where it went down
 * (either direction); until then it is still a click. Pure.
 */
export function isDrag(dx: number, dy: number, thresholdPx: number): boolean {
  return Math.hypot(dx, dy) > thresholdPx;
}

/** What a finished press on a row did: a click plays the move, a drag moves it, a cancelled press does nothing. */
export type PressOutcome = { kind: "play" } | { kind: "move"; to: number } | { kind: "none" };

/**
 * The end of a press on a row at place `from`. `dragged` is whether it crossed the threshold; `to` is where the drop
 * line was; `cancelled` is true when the browser took the pointer away (pointercancel). A removed row is not played.
 */
export function pressOutcome(p: { dragged: boolean; cancelled: boolean; from: number; to: number; removed: boolean }): PressOutcome {
  if (p.cancelled) return { kind: "none" };
  if (!p.dragged) return p.removed ? { kind: "none" } : { kind: "play" };
  return p.to === p.from ? { kind: "none" } : { kind: "move", to: p.to };
}

/**
 * Alt+↑ / Alt+↓ on a focused row: its new place, or null when the key is not one of those or it cannot move.
 * Other modifiers (Shift, Ctrl, Cmd) are left alone. Pure.
 */
export function altArrowMove(key: { key: string; altKey: boolean; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }, index: number, total: number): number | null {
  if (!key.altKey || key.shiftKey || key.ctrlKey || key.metaKey) return null;
  const delta = key.key === "ArrowUp" ? -1 : key.key === "ArrowDown" ? 1 : 0;
  return delta === 0 ? null : keyboardMove(index, delta, total);
}

/**
 * Where every row sits while row `from` is dragged to place `to` (places as `moveStep` counts them, the dragged row
 * taken out). `tops` and `heights` are the rows' resting positions in the list's content (px), measured once when
 * the drag starts. Returns each row's vertical offset from its rest: the rows the dragged one passed slide by its
 * height plus the gap between rows; the entry for `from` is where the dragged row settles when dropped. Pure.
 */
export function slotOffsets(tops: number[], heights: number[], from: number, to: number): number[] {
  const n = tops.length;
  const gap = n > 1 ? tops[1] - (tops[0] + heights[0]) : 0;
  const room = heights[from] + gap;
  const out = tops.map((_, i) => {
    if (i === from) return 0;
    if (to > from && i > from && i <= to) return -room;
    if (to < from && i >= to && i < from) return room;
    return 0;
  });
  if (to > from) out[from] = tops[to] + heights[to] - (tops[from] + heights[from]);
  else if (to < from) out[from] = tops[to] - tops[from];
  return out;
}

/**
 * The dragged row's offset from its rest for a pointer that moved `delta` px (scroll included), kept inside the
 * list: its top no higher than the first row's top, its bottom no lower than the last row's bottom. Pure.
 */
export function clampShift(delta: number, top: number, height: number, firstTop: number, lastBottom: number): number {
  return Math.min(lastBottom - height - top, Math.max(firstTop - top, delta));
}

/**
 * Where a lifted row would land: by its leading edge. Going up, it passes a row above once its top is over that row's
 * middle; going down, it passes a row below once its bottom is past that row's middle. (Its own middle was used
 * before: a row 1 px taller than the first one, which every row after the first is on the card because of the line
 * on top, could never get its middle past the first row's middle at the clamp and landed 2nd.) Pure.
 */
export function liftedIndex(tops: number[], heights: number[], from: number, shift: number): number {
  const top = tops[from] + shift;
  const bottom = top + heights[from];
  let index = 0;
  tops.forEach((t, i) => {
    if (i === from) return;
    const middle = t + heights[i] / 2;
    if (i < from ? middle < top : middle < bottom) index++;
  });
  return index;
}

/**
 * How far the list scrolls this frame while a row is dragged with the pointer at `y`: gently, more the deeper the
 * pointer is into the band of `edgePx` at the list's top or bottom (or past it), at most `maxStepPx`. Pure.
 */
export function autoScrollStep(y: number, top: number, bottom: number, edgePx: number, maxStepPx: number): number {
  const depth = y < top + edgePx ? -(top + edgePx - y) : y > bottom - edgePx ? y - (bottom - edgePx) : 0;
  if (depth === 0) return 0;
  const share = Math.min(1, Math.abs(depth) / edgePx);
  return Math.sign(depth) * Math.max(1, Math.round(share * maxStepPx));
}

/**
 * How deep the auto-scroll band at each end of the list is (px): `edgePx`, but at most `share` of the list's height, so
 * a list only a row or two tall (150% zoom) keeps a middle where the dragged row can rest (eval F5). Pure.
 */
export function scrollEdgeBand(listHeight: number, edgePx: number, share: number): number {
  return Math.max(0, Math.min(edgePx, listHeight * share));
}

/** The speed chip's words: "1×", "0.85×". Pure. */
export function speedChip(speed: number): string {
  return editContent.speed(Math.round(speed * 100) / 100);
}

/** A row's tags without the one that only repeats its name (a move called "Intro" is not also tagged "Intro"). */
export function shownTags(name: string, tags: readonly string[]): string[] {
  const same = name.trim().toLowerCase();
  return tags.filter((tag) => tag.trim().toLowerCase() !== same);
}

/** The settings `liftPose` reads (content.ts `editMotion`). */
export interface LiftFeel {
  liftScale: number;
  tiltPerSpeed: number;
  maxTiltDeg: number;
  stretchPerSpeed: number;
  maxStretch: number;
  minLever: number;
}

/**
 * Where the press is across the row, from -1 (its left end) to 1 (its right end), never nearer the middle than
 * `minLever`: the row hangs from that point, so it always tilts a little. Pure.
 */
export function grabLever(x: number, left: number, width: number, minLever: number): number {
  if (width <= 0) return minLever;
  const lever = Math.max(-1, Math.min(1, ((x - left) / width) * 2 - 1));
  if (Math.abs(lever) >= minLever) return lever;
  return lever < 0 ? -minLever : minLever;
}

/**
 * How the lifted row leans for a drag at `speed` px/ms (down is positive), held at `lever` (grabLever): it tilts as if
 * hanging from the pointer (the far end trails), and stretches a little along the drag the faster it goes, keeping
 * its area. Degrees and scales. Pure.
 */
export function liftPose(speed: number, lever: number, feel: LiftFeel): { tilt: number; scaleX: number; scaleY: number } {
  const tilt = Math.max(-feel.maxTiltDeg, Math.min(feel.maxTiltDeg, speed * feel.tiltPerSpeed * lever));
  const stretch = Math.min(feel.maxStretch, Math.abs(speed) * feel.stretchPerSpeed);
  return { tilt: tilt === 0 ? 0 : tilt, scaleX: feel.liftScale * (1 - stretch / 2), scaleY: feel.liftScale * (1 + stretch) };
}
