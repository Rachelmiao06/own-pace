// "My version" of a video: pure functions, no chrome.* and no DOM.
// Every change returns a new version; the one passed in is never modified. A bad index or a value that is not
// one of the allowed options returns the version unchanged instead of throwing.

import type { Move } from "../../shared/types";
import { editSettings } from "./content";
import type { Reconciled, Segment, VersionStep, VideoVersion } from "./types";

const idNumber = (id: string): number => {
  const found = /^s(\d+)$/.exec(id);
  return found ? Number(found[1]) : -1;
};

/** Gives out "s<n>" ids above every id already in `steps`, so a new id never repeats one in the list. */
export function idMaker(steps: readonly { id: string }[]): () => string {
  let next = steps.reduce((max, step) => Math.max(max, idNumber(step.id)), -1) + 1;
  return () => `s${next++}`;
}

const freshStep = (move: Move, id: string): VersionStep => ({
  id,
  move: { ...move },
  removed: false,
  speed: editSettings.defaultSpeed,
  copyOf: null,
});

/** The plain cut: every move, in the cutter's order, played once at normal speed, with ids s0, s1, ... */
export function createVersion(videoId: string, moves: Move[]): VideoVersion {
  return { format: editSettings.formatVersion, videoId, steps: moves.map((move, i) => freshStep(move, `s${i}`)) };
}

const inRange = (version: VideoVersion, index: number): boolean =>
  Number.isInteger(index) && index >= 0 && index < version.steps.length;

/** The place in my order of the step with this id, or -1. */
export const stepIndex = (version: VideoVersion, id: string): number =>
  version.steps.findIndex((step) => step.id === id);

function changeStep(version: VideoVersion, index: number, change: Partial<VersionStep>): VideoVersion {
  if (!inRange(version, index)) return version;
  const steps = version.steps.map((step, i) => (i === index ? { ...step, ...change } : step));
  return { ...version, steps };
}

/** Takes the step at this place in my order out of the play order. It stays listed so it can come back. */
export const removeMove = (version: VideoVersion, index: number): VideoVersion =>
  changeStep(version, index, { removed: true });

/** Brings a removed step back. */
export const restoreMove = (version: VideoVersion, index: number): VideoVersion =>
  changeStep(version, index, { removed: false });

/**
 * A speed as a move may have it: clamped to `minSpeed`..`maxSpeed` and rounded to `speedStep` (0.83 gives 0.85,
 * 3 gives 1.5). Not a number gives `defaultSpeed`. The result has no float noise (0.85, never 0.8500000001).
 */
export function clampSpeed(speed: unknown): number {
  const { minSpeed, maxSpeed, speedStep, defaultSpeed } = editSettings;
  if (typeof speed !== "number" || !Number.isFinite(speed)) return defaultSpeed;
  const within = Math.min(maxSpeed, Math.max(minSpeed, speed));
  const stepped = minSpeed + Math.round((within - minSpeed) / speedStep) * speedStep;
  return Number(Math.min(maxSpeed, stepped).toFixed(4));
}

/** Sets the step's playback speed, clamped to the allowed range and step (see `clampSpeed`). */
export function setSpeed(version: VideoVersion, index: number, speed: number): VideoVersion {
  return changeStep(version, index, { speed: clampSpeed(speed) });
}

/** How many rounds a step plays: its `rounds`, or 1 when missing or not a whole number from 1 to `maxRounds`. */
export function roundsOf(step: Pick<VersionStep, "rounds">): number {
  const { rounds } = step;
  if (typeof rounds !== "number" || !Number.isInteger(rounds) || rounds < 1) return 1;
  return Math.min(rounds, editSettings.maxRounds);
}

/**
 * Sets how many rounds the step plays back to back (the card's − / +), from 1 to `maxRounds`. One row stays one row:
 * no copy is made. 1 round is stored as no `rounds` at all, so a version with every row at 1 round is the same
 * as one saved before rounds existed. Out of range, or not a whole number: unchanged.
 */
export function setRounds(version: VideoVersion, index: number, rounds: number): VideoVersion {
  if (!inRange(version, index) || !Number.isInteger(rounds) || rounds < 1 || rounds > editSettings.maxRounds) return version;
  if (roundsOf(version.steps[index]) === rounds) return version;
  const steps = version.steps.map((step, i) => {
    if (i !== index) return step;
    const next: VersionStep = { ...step, rounds };
    if (rounds === 1) delete next.rounds;
    return next;
  });
  return { ...version, steps };
}

/**
 * The "+" on a move: puts an exact copy of the step (same move, same speed, not removed) right after it, with a new
 * id. From then on the copy is a step of its own: it can be moved, removed or given another speed.
 */
export function duplicateStep(version: VideoVersion, index: number): VideoVersion {
  if (!inRange(version, index)) return version;
  const step = version.steps[index];
  const copy: VersionStep = {
    ...step,
    id: idMaker(version.steps)(),
    move: { ...step.move },
    removed: false,
    copyOf: step.copyOf ?? step.id,
  };
  delete copy.rounds;
  const steps = [...version.steps];
  steps.splice(index + 1, 0, copy);
  return { ...version, steps };
}

/** Takes a copy out of the list for good (undoing the "+"). Moves from the cut cannot be deleted, only removed. */
export function deleteCopy(version: VideoVersion, index: number): VideoVersion {
  if (!inRange(version, index) || version.steps[index].copyOf === null) return version;
  return { ...version, steps: version.steps.filter((_, i) => i !== index) };
}

/** Moves the step at `from` so that it ends up at `to`; the others shift to make room. */
export function moveStep(version: VideoVersion, from: number, to: number): VideoVersion {
  if (!inRange(version, from) || !inRange(version, to) || from === to) return version;
  const steps = [...version.steps];
  const [step] = steps.splice(from, 1);
  steps.splice(to, 0, step);
  return { ...version, steps };
}

/** Back to the plain cut: copies gone, every move back, in time order, at normal speed. */
export function resetToOriginal(version: VideoVersion): VideoVersion {
  const moves = version.steps
    .filter((step) => step.copyOf === null)
    .map((step) => step.move)
    .sort((a, b) => a.start - b.start);
  return createVersion(version.videoId, moves);
}

const sameMove = (a: Move, b: Move): boolean =>
  Math.abs(a.start - b.start) <= editSettings.matchToleranceSeconds &&
  Math.abs(a.end - b.end) <= editSettings.matchToleranceSeconds;

/** A kept step and the index of its move in the cutter's current list. */
interface Matched {
  step: VersionStep;
  cutIndex: number;
}

function match(version: VideoVersion, moves: Move[]): { matched: Matched[]; dropped: VersionStep[]; added: Move[] } {
  // Moves from the cut each claim one current move. Copies follow their original.
  const taken = new Set<number>();
  const originalCut = new Map<string, number>();
  for (const step of version.steps) {
    if (step.copyOf !== null) continue;
    const cutIndex = moves.findIndex((move, i) => !taken.has(i) && sameMove(step.move, move));
    if (cutIndex === -1) continue;
    taken.add(cutIndex);
    originalCut.set(step.id, cutIndex);
  }

  const matched: Matched[] = [];
  const dropped: VersionStep[] = [];
  for (const step of version.steps) {
    const cutIndex = originalCut.get(step.copyOf ?? step.id);
    if (cutIndex === undefined) dropped.push(step);
    else matched.push({ step: { ...step, move: { ...moves[cutIndex] } }, cutIndex });
  }

  const newId = idMaker(version.steps);
  const added: Move[] = [];
  moves.forEach((move, cutIndex) => {
    if (taken.has(cutIndex)) return;
    added.push({ ...move });
    // Place it after the kept move from the cut for the nearest earlier cut move, then past that move's copies
    // right behind it and any new moves already put there.
    let at = 0;
    let earlier = cutIndex - 1;
    for (; earlier >= 0; earlier--) {
      const found = matched.findIndex((entry) => entry.cutIndex === earlier && entry.step.copyOf === null);
      if (found !== -1) {
        at = found + 1;
        break;
      }
    }
    while (
      at < matched.length &&
      ((matched[at].cutIndex === earlier && matched[at].step.copyOf !== null) ||
        (matched[at].cutIndex < cutIndex && !taken.has(matched[at].cutIndex)))
    ) {
      at++;
    }
    matched.splice(at, 0, { step: freshStep(move, newId()), cutIndex });
  });

  return { matched, dropped, added };
}

/**
 * Checks my version against the cutter's current moves. Saved moves that still match one of them (same start and
 * end, within `matchToleranceSeconds`) keep my changes and my order, and take the cutter's current name and times;
 * their copies stay too. Saved moves that match nothing are dropped and reported, together with their copies.
 * Current moves my version did not have are added with no changes, right after the nearest earlier move in time
 * that is kept and its copies (or first, if there is none), and reported.
 */
export function reconcile(version: VideoVersion, moves: Move[]): Reconciled {
  const { matched, dropped, added } = match(version, moves);
  return {
    version: { format: editSettings.formatVersion, videoId: version.videoId, steps: matched.map((e) => e.step) },
    dropped,
    added,
  };
}

/**
 * The play order: one segment per step that is not removed, in my order. A move with two copies plays three times,
 * wherever the copies were put. With no version, the plain cut. `moveIndex` on each segment points into `moves`.
 * What `reconcile` dropped or added is returned too.
 */
export function playOrder(moves: Move[], version: VideoVersion | null): Reconciled & { segments: Segment[] } {
  const { matched, dropped, added } = match(version ?? createVersion("", moves), moves);
  const playing = matched.filter((entry) => !entry.step.removed);

  // A row with N rounds plays N times in a row; each round counts as one more time this move plays.
  const copies = new Map<number, number>();
  for (const { step, cutIndex } of playing) copies.set(cutIndex, (copies.get(cutIndex) ?? 0) + roundsOf(step));

  const seen = new Map<number, number>();
  const segments: Segment[] = playing.flatMap(({ step, cutIndex }) => {
    const rounds = roundsOf(step);
    return Array.from({ length: rounds }, (_, r): Segment => {
      const copyNumber = (seen.get(cutIndex) ?? 0) + 1;
      seen.set(cutIndex, copyNumber);
      return {
        moveIndex: cutIndex,
        name: step.move.name,
        start: step.move.start,
        end: step.move.end,
        speed: step.speed,
        stepId: step.id,
        copyNumber,
        copies: copies.get(cutIndex) ?? 1,
        round: r + 1,
        rounds,
      };
    });
  });

  const videoId = version?.videoId ?? "";
  return {
    version: { format: editSettings.formatVersion, videoId, steps: matched.map((e) => e.step) },
    dropped,
    added,
    segments,
  };
}

/** Every step at `speed` (clamped): the options page's speed for new videos, applied to a fresh version. */
export function withSpeed(version: VideoVersion, speed: number): VideoVersion {
  const value = clampSpeed(speed);
  return { ...version, steps: version.steps.map((step) => ({ ...step, speed: value })) };
}

/**
 * The moves a saved version was made from: its steps that are not copies, in time order. Used to play a saved
 * preference straight away, without cutting the video again.
 */
export function movesOfVersion(version: VideoVersion): Move[] {
  return version.steps
    .filter((step) => step.copyOf === null)
    .map((step) => ({ ...step.move }))
    .sort((a, b) => a.start - b.start);
}

const stepKey = (step: VersionStep): string =>
  [step.id, step.move.start, step.move.end, step.removed ? 1 : 0, step.speed, step.copyOf ?? "", roundsOf(step)].join(":");

/** True when two versions play the same: same steps in the same order, removed, speed, rounds and copies alike. Pure. */
export function sameVersion(a: VideoVersion, b: VideoVersion): boolean {
  return a.steps.length === b.steps.length && a.steps.every((step, i) => stepKey(step) === stepKey(b.steps[i]));
}
