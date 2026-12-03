// "My version" of a video: pure functions, no chrome.* and no DOM.
// Every change returns a new version; the one passed in is never modified. A bad index or a value that is not
// one of the allowed options returns the version unchanged instead of throwing.

import type { Move } from "../../shared/types";
import { editSettings } from "./content";
import type { Reconciled, Segment, VersionStep, VideoVersion } from "./types";

const freshStep = (move: Move): VersionStep => ({
  move: { ...move },
  removed: false,
  repeat: editSettings.defaultRepeat,
  speed: editSettings.defaultSpeed,
});

/** The plain cut: every move, in the cutter's order, played once at normal speed. */
export function createVersion(videoId: string, moves: Move[]): VideoVersion {
  return { format: editSettings.formatVersion, videoId, steps: moves.map(freshStep) };
}

const inRange = (version: VideoVersion, index: number): boolean =>
  Number.isInteger(index) && index >= 0 && index < version.steps.length;

function changeStep(version: VideoVersion, index: number, change: Partial<VersionStep>): VideoVersion {
  if (!inRange(version, index)) return version;
  const steps = version.steps.map((step, i) => (i === index ? { ...step, ...change } : step));
  return { ...version, steps };
}

/** Takes the move at this place in my order out of the play order. It stays listed so it can come back. */
export const removeMove = (version: VideoVersion, index: number): VideoVersion =>
  changeStep(version, index, { removed: true });

/** Brings a removed move back. */
export const restoreMove = (version: VideoVersion, index: number): VideoVersion =>
  changeStep(version, index, { removed: false });

/** Sets how many times in a row the move plays. Only `editSettings.repeatOptions` are accepted. */
export function setRepeat(version: VideoVersion, index: number, repeat: number): VideoVersion {
  if (!editSettings.repeatOptions.includes(repeat)) return version;
  return changeStep(version, index, { repeat });
}

/** Sets the move's playback speed. Only `editSettings.speedSteps` are accepted. */
export function setSpeed(version: VideoVersion, index: number, speed: number): VideoVersion {
  if (!editSettings.speedSteps.includes(speed)) return version;
  return changeStep(version, index, { speed });
}

/** Moves the step at `from` so that it ends up at `to`; the others shift to make room. */
export function moveStep(version: VideoVersion, from: number, to: number): VideoVersion {
  if (!inRange(version, from) || !inRange(version, to) || from === to) return version;
  const steps = [...version.steps];
  const [step] = steps.splice(from, 1);
  steps.splice(to, 0, step);
  return { ...version, steps };
}

/** Back to the plain cut: every move back, in time order, once, at normal speed. */
export function resetToOriginal(version: VideoVersion): VideoVersion {
  const moves = version.steps.map((step) => step.move).sort((a, b) => a.start - b.start);
  return createVersion(version.videoId, moves);
}

const sameMove = (a: Move, b: Move): boolean =>
  Math.abs(a.start - b.start) <= editSettings.matchToleranceSeconds &&
  Math.abs(a.end - b.end) <= editSettings.matchToleranceSeconds;

/**
 * Checks my version against the cutter's current moves. Saved moves that still match one of them (same start and
 * end, within `matchToleranceSeconds`) keep my changes and my order, and take the cutter's current name and times.
 * Saved moves that match nothing are dropped and reported. Current moves my version did not have are added with no
 * changes, right after the nearest earlier move in time that is kept (or first, if there is none), and reported.
 */
export function reconcile(version: VideoVersion, moves: Move[]): Reconciled {
  const taken = new Set<number>();
  const kept: { step: VersionStep; cutIndex: number }[] = [];
  const dropped: VersionStep[] = [];

  for (const step of version.steps) {
    const cutIndex = moves.findIndex((move, i) => !taken.has(i) && sameMove(step.move, move));
    if (cutIndex === -1) {
      dropped.push(step);
      continue;
    }
    taken.add(cutIndex);
    kept.push({ step: { ...step, move: { ...moves[cutIndex] } }, cutIndex });
  }

  const added: Move[] = [];
  moves.forEach((move, cutIndex) => {
    if (taken.has(cutIndex)) return;
    added.push({ ...move });
    // Place it after the kept step for the nearest earlier cut move, after any new moves already put there.
    let at = 0;
    for (let earlier = cutIndex - 1; earlier >= 0; earlier--) {
      const found = kept.findIndex((entry) => entry.cutIndex === earlier);
      if (found !== -1) {
        at = found + 1;
        break;
      }
    }
    while (at < kept.length && kept[at].cutIndex < cutIndex && !taken.has(kept[at].cutIndex)) at++;
    kept.splice(at, 0, { step: freshStep(move), cutIndex });
  });

  return {
    version: { format: editSettings.formatVersion, videoId: version.videoId, steps: kept.map((e) => e.step) },
    dropped,
    added,
  };
}

/**
 * The play order: the cutter's moves as changed by my version, as segments to play one after another.
 * A move set to ×3 appears three times in a row; removed moves do not appear. With no version, the plain cut.
 * `moveIndex` on each segment points into `moves`. What `reconcile` dropped or added is returned too.
 */
export function playOrder(moves: Move[], version: VideoVersion | null): Reconciled & { segments: Segment[] } {
  const checked = version ? reconcile(version, moves) : { version: createVersion("", moves), dropped: [], added: [] };
  const used = new Set<number>();
  const segments: Segment[] = [];

  for (const step of checked.version.steps) {
    // Same lookup as reconcile, so two moves with equal times still point at two different entries.
    const moveIndex = moves.findIndex((move, i) => !used.has(i) && sameMove(step.move, move));
    if (moveIndex === -1) continue;
    used.add(moveIndex);
    if (step.removed) continue;
    for (let pass = 1; pass <= step.repeat; pass++) {
      segments.push({
        moveIndex,
        name: step.move.name,
        start: step.move.start,
        end: step.move.end,
        speed: step.speed,
        pass,
        passes: step.repeat,
      });
    }
  }

  return { ...checked, segments };
}
