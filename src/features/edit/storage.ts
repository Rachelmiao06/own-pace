// Saving and loading "my version" per video id in chrome.storage.local (this computer only).
// Loading never throws: anything unreadable is ignored and the plain cut is returned with a `problem` note.

import type { Move } from "../../shared/types";
import { editSettings } from "./content";
import { clampSpeed, createVersion, idMaker, reconcile, roundsOf } from "./engine";
import type { LoadResult, VersionStep, VideoVersion } from "./types";

const keyFor = (videoId: string): string => editSettings.storageKeyPrefix + videoId;

/** Saves my version under its video id, replacing what was saved before. */
export async function saveVersion(version: VideoVersion): Promise<void> {
  await chrome.storage.local.set({ [keyFor(version.videoId)]: version });
}

/** Forgets my version of this video and returns the plain cut of `moves`. */
export async function resetVersion(videoId: string, moves: Move[]): Promise<VideoVersion> {
  await chrome.storage.local.remove(keyFor(videoId));
  return createVersion(videoId, moves);
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The parts every saved step has, or null if it is not readable. A speed out of range is clamped (see clampSpeed). */
type CommonStep = Pick<VersionStep, "move" | "removed" | "speed"> & { raw: Record<string, unknown> };

function readCommon(value: unknown): CommonStep | null {
  if (!isObject(value) || !isObject(value.move)) return null;
  const { name, start, end } = value.move;
  if (typeof name !== "string" || !isNumber(start) || !isNumber(end)) return null;
  const { speed } = value;
  return {
    // A part marked talk keeps its mark, so a preference played without a fresh cut still shows "talk".
    move: { name, start, end, ...(value.move.kind === "talk" ? { kind: "talk" as const } : {}) },
    removed: value.removed === true,
    speed: clampSpeed(speed),
    raw: value,
  };
}

const readable = <T>(item: T | null): item is T => item !== null;

/**
 * Format 2 steps. Missing or repeated ids get new ones; a copy whose original is not in the list becomes a move of
 * its own.
 */
function readStepsV2(values: unknown[]): VersionStep[] {
  const read = values.map(readCommon).filter(readable);
  const seen = new Set<string>();
  const ids = read.map(({ raw }) => {
    if (typeof raw.id !== "string" || raw.id === "" || seen.has(raw.id)) return null;
    seen.add(raw.id);
    return raw.id;
  });
  // A copy can only point at an original saved with its own id; steps given a new id below cannot be pointed at.
  const originals = new Set(ids.filter((id, i): id is string => id !== null && typeof read[i].raw.copyOf !== "string"));
  const newId = idMaker([...seen].map((id) => ({ id })));
  return read.map(({ raw, move, removed, speed }, i) => {
    // Rounds came later: missing (every older save) or unreadable is 1 round, kept out of the step as before.
    const rounds = roundsOf({ rounds: raw.rounds as number | undefined });
    return {
      id: ids[i] ?? newId(),
      move,
      removed,
      speed,
      copyOf: typeof raw.copyOf === "string" && originals.has(raw.copyOf) ? raw.copyOf : null,
      ...(rounds > 1 ? { rounds } : {}),
    };
  });
}

/** Format 1 steps had a repeat count instead of copies: a repeat of N becomes the move plus N - 1 copies in a row. */
function readStepsV1(values: unknown[]): VersionStep[] {
  const steps: VersionStep[] = [];
  let next = 0;
  for (const step of values.map(readCommon).filter(readable)) {
    const { repeat } = step.raw;
    const times =
      isNumber(repeat) && Number.isInteger(repeat) && repeat >= 1 ? Math.min(repeat, editSettings.maxOldRepeat) : 1;
    const id = `s${next++}`;
    steps.push({ id, move: step.move, removed: step.removed, speed: step.speed, copyOf: null });
    for (let copy = 1; copy < times; copy++) {
      steps.push({ id: `s${next++}`, move: { ...step.move }, removed: step.removed, speed: step.speed, copyOf: id });
    }
  }
  return steps;
}

/** The saved value as a version, or a reason it cannot be used. */
function readVersion(value: unknown, videoId: string): VideoVersion | string {
  if (!isObject(value)) return "saved version is not an object";
  const { format, steps } = value;
  if (format !== 1 && format !== editSettings.formatVersion) return `saved version has format ${String(format)}`;
  if (!Array.isArray(steps)) return "saved version has no step list";
  // Unreadable steps are skipped; reconcile then adds their moves back as new ones.
  const read = format === 1 ? readStepsV1(steps) : readStepsV2(steps);
  return { format: editSettings.formatVersion, videoId, steps: read };
}

/**
 * My version of this video, checked against the cutter's current `moves` (see `reconcile` in engine.ts).
 * With nothing saved, or something unreadable, it is the plain cut and `fromSaved` is false.
 */
export async function loadVersion(videoId: string, moves: Move[]): Promise<LoadResult> {
  const plain = (problem?: string): LoadResult => ({
    version: createVersion(videoId, moves),
    dropped: [],
    added: [],
    fromSaved: false,
    ...(problem ? { problem } : {}),
  });

  let stored: Record<string, unknown>;
  try {
    stored = await chrome.storage.local.get(keyFor(videoId));
  } catch (error) {
    return plain(`could not read storage: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof stored !== "object" || stored === null || !(keyFor(videoId) in stored)) return plain();

  const read = readVersion(stored[keyFor(videoId)], videoId);
  if (typeof read === "string") return plain(read);
  return { ...reconcile(read, moves), fromSaved: true };
}

/**
 * The saved preference of this video as it was saved (not checked against a cut), or null when there is none or it
 * cannot be read. Never throws.
 */
export async function loadSaved(videoId: string): Promise<VideoVersion | null> {
  try {
    const stored = await chrome.storage.local.get(keyFor(videoId));
    if (typeof stored !== "object" || stored === null || !(keyFor(videoId) in stored)) return null;
    const read = readVersion(stored[keyFor(videoId)], videoId);
    return typeof read === "string" || read.steps.length === 0 ? null : read;
  } catch {
    return null;
  }
}

/** Forgets the saved preference of this video. The next visit cuts it as a new video. */
export async function removeSaved(videoId: string): Promise<void> {
  await chrome.storage.local.remove(keyFor(videoId));
}

/** The options page's speed for new videos (1 when none is set or it cannot be read). Never throws. */
export async function loadNewVideoSpeed(): Promise<number> {
  try {
    const stored = await chrome.storage.local.get(editSettings.newVideoSpeedKey);
    const value = stored?.[editSettings.newVideoSpeedKey];
    return typeof value === "number" ? clampSpeed(value) : editSettings.defaultSpeed;
  } catch {
    return editSettings.defaultSpeed;
  }
}

/** Saves the speed for new videos (clamped to the speed range). */
export async function saveNewVideoSpeed(speed: number): Promise<void> {
  await chrome.storage.local.set({ [editSettings.newVideoSpeedKey]: clampSpeed(speed) });
}
