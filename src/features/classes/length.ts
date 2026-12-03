// How long a class takes, estimated from each video's saved version. Pure except `estimateClassLength`, which
// fetches versions through a function passed in.

import { roundsOf, type VideoVersion } from "../edit";
import type { WorkoutClass } from "./types";

/**
 * Seconds my version of one video plays: every step that is not removed (copies count again), each at its speed,
 * times its rounds.
 * Null when the version has no steps, since then it says nothing about the length.
 */
export function versionSeconds(version: VideoVersion): number | null {
  if (version.steps.length === 0) return null;
  return version.steps.reduce(
    (sum, step) => (step.removed ? sum : sum + (roundsOf(step) * Math.max(0, step.move.end - step.move.start)) / step.speed),
    0,
  );
}

export interface ClassLength {
  /** Videos plus the rests between them, in seconds. */
  totalSeconds: number;
  /** The rests alone. */
  restSeconds: number;
  /** One per video, in class order: seconds, and where the number came from. */
  items: { seconds: number; from: "version" | "video" | "unknown" }[];
  /** True when a video has neither a saved version nor a known length, so the total is too low. */
  incomplete: boolean;
}

/**
 * The length of a class. A video with a saved version counts as that version (`versionSeconds`); without one, the
 * whole video length; with neither, 0 and `incomplete`. Rests are counted between videos, not after the last one.
 * `versions` maps a video id to its saved version; missing or null means none is saved.
 */
export function classLength(cls: WorkoutClass, versions: Record<string, VideoVersion | null | undefined>): ClassLength {
  const items = cls.items.map((item): ClassLength["items"][number] => {
    const version = versions[item.videoId];
    const fromVersion = version ? versionSeconds(version) : null;
    if (fromVersion !== null) return { seconds: fromVersion, from: "version" };
    if (item.durationSeconds > 0) return { seconds: item.durationSeconds, from: "video" };
    return { seconds: 0, from: "unknown" };
  });
  const restSeconds = cls.restSeconds * Math.max(0, cls.items.length - 1);
  return {
    totalSeconds: items.reduce((sum, item) => sum + item.seconds, 0) + restSeconds,
    restSeconds,
    items,
    incomplete: items.some((item) => item.from === "unknown"),
  };
}

/**
 * `classLength` with versions fetched by `getVersion` (null when none is saved), once per distinct video. The caller
 * supplies it, for example with the edit feature's `loadVersion` and the video's cached moves, so this feature never
 * reads another feature's storage. A `getVersion` that fails counts as no version.
 */
export async function estimateClassLength(
  cls: WorkoutClass,
  getVersion: (videoId: string) => Promise<VideoVersion | null>,
): Promise<ClassLength> {
  const ids = [...new Set(cls.items.map((item) => item.videoId))];
  const found = await Promise.all(ids.map((id) => getVersion(id).catch(() => null)));
  return classLength(cls, Object.fromEntries(ids.map((id, i) => [id, found[i]])));
}
