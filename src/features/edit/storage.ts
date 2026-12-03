// Saving and loading "my version" per video id in chrome.storage.local (this computer only).
// Loading never throws: anything unreadable is ignored and the plain cut is returned with a `problem` note.

import type { Move } from "../../shared/types";
import { editSettings } from "./content";
import { createVersion, reconcile } from "./engine";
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

/** One saved step, or null if it is not readable. A repeat or speed that is not allowed falls back to the default. */
function readStep(value: unknown): VersionStep | null {
  if (typeof value !== "object" || value === null) return null;
  const { move, removed, repeat, speed } = value as Record<string, unknown>;
  if (typeof move !== "object" || move === null) return null;
  const { name, start, end } = move as Record<string, unknown>;
  if (typeof name !== "string" || !isNumber(start) || !isNumber(end)) return null;
  return {
    move: { name, start, end },
    removed: removed === true,
    repeat: isNumber(repeat) && editSettings.repeatOptions.includes(repeat) ? repeat : editSettings.defaultRepeat,
    speed: isNumber(speed) && editSettings.speedSteps.includes(speed) ? speed : editSettings.defaultSpeed,
  };
}

/** The saved value as a version, or a reason it cannot be used. */
function readVersion(value: unknown, videoId: string): VideoVersion | string {
  if (typeof value !== "object" || value === null) return "saved version is not an object";
  const { format, steps } = value as Record<string, unknown>;
  if (format !== editSettings.formatVersion) return `saved version has format ${String(format)}`;
  if (!Array.isArray(steps)) return "saved version has no step list";
  // Unreadable steps are skipped; reconcile then adds their moves back as new ones.
  const read = steps.map(readStep).filter((step): step is VersionStep => step !== null);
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
