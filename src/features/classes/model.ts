// Changes to one class: pure functions, no chrome.*. Each returns a new class; the one passed in is not changed.
// A bad place in the list returns the class unchanged instead of throwing.

import { classSettings, classText } from "./content";
import { parseVideoInput } from "./links";
import type { ClassItem, ClassResult, VideoInfo, WorkoutClass } from "./types";

const cleanName = (name: string): string => {
  const trimmed = name.trim().replace(/\s+/g, " ").slice(0, classSettings.maxNameLength);
  return trimmed === "" ? classText.defaultName : trimmed;
};

/** Whole seconds between 0 and the most allowed; anything else becomes the default. */
export function cleanRest(seconds: unknown): number {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return classSettings.defaultRestSeconds;
  return Math.min(Math.round(seconds), classSettings.maxRestSeconds);
}

const cleanDuration = (seconds: unknown): number =>
  typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 ? seconds : 0;

/** A new empty class. An empty name becomes "My class". */
export function createClass(id: string, name: string, now: Date): WorkoutClass {
  return {
    format: classSettings.formatVersion,
    id,
    name: cleanName(name),
    items: [],
    restSeconds: classSettings.defaultRestSeconds,
    updatedAt: now.toISOString(),
  };
}

const touch = (cls: WorkoutClass, change: Partial<WorkoutClass>, now: Date): WorkoutClass => ({
  ...cls,
  ...change,
  updatedAt: now.toISOString(),
});

export const renameClass = (cls: WorkoutClass, name: string, now: Date): WorkoutClass =>
  touch(cls, { name: cleanName(name) }, now);

export const setRest = (cls: WorkoutClass, seconds: number, now: Date): WorkoutClass =>
  touch(cls, { restSeconds: cleanRest(seconds) }, now);

/** A class item with display facts cleaned up. */
export const makeItem = (videoId: string, info: VideoInfo = {}): ClassItem => ({
  videoId,
  title: typeof info.title === "string" ? info.title.trim() : "",
  creator: typeof info.creator === "string" ? info.creator.trim() : "",
  durationSeconds: cleanDuration(info.durationSeconds),
});

/**
 * Adds a video at the end, from a bare id or a pasted YouTube link. The same video may be in a class more than once.
 * Anything that is not a YouTube video, or a full class, gives `{ ok: false, problem }`.
 */
export function addVideo(cls: WorkoutClass, input: string, info: VideoInfo, now: Date): ClassResult {
  const parsed = parseVideoInput(input);
  if (!parsed.ok) return parsed;
  if (cls.items.length >= classSettings.maxItems) return { ok: false, problem: classText.full };
  return { ok: true, cls: touch(cls, { items: [...cls.items, makeItem(parsed.videoId, info)] }, now) };
}

const inRange = (cls: WorkoutClass, index: number): boolean =>
  Number.isInteger(index) && index >= 0 && index < cls.items.length;

/** Takes the video at this place out of the class. */
export function removeVideo(cls: WorkoutClass, index: number, now: Date): WorkoutClass {
  if (!inRange(cls, index)) return cls;
  return touch(cls, { items: cls.items.filter((_, i) => i !== index) }, now);
}

/** Moves the video at `from` so it ends up at place `to` (drag and drop). */
export function moveVideo(cls: WorkoutClass, from: number, to: number, now: Date): WorkoutClass {
  if (!inRange(cls, from) || !inRange(cls, to) || from === to) return cls;
  const items = [...cls.items];
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
  return touch(cls, { items }, now);
}

/**
 * Fills in title, creator or length for every item of this video (for example once the video has been opened).
 * Only facts that are given and not empty replace what is there.
 */
export function updateVideoInfo(cls: WorkoutClass, videoId: string, info: VideoInfo, now: Date): WorkoutClass {
  if (!cls.items.some((item) => item.videoId === videoId)) return cls;
  const fresh = makeItem(videoId, info);
  const items = cls.items.map((item) =>
    item.videoId !== videoId
      ? item
      : {
          ...item,
          title: fresh.title || item.title,
          creator: fresh.creator || item.creator,
          durationSeconds: fresh.durationSeconds || item.durationSeconds,
        },
  );
  return touch(cls, { items }, now);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** A saved value read back as a class, small problems repaired; null when it cannot be used. */
export function readClass(value: unknown): WorkoutClass | null {
  if (!isObject(value) || value.format !== classSettings.formatVersion) return null;
  if (typeof value.id !== "string" || value.id === "" || !Array.isArray(value.items)) return null;
  const items = value.items.flatMap((raw): ClassItem[] => {
    if (!isObject(raw) || typeof raw.videoId !== "string" || !parseVideoInput(raw.videoId).ok) return [];
    return [makeItem(raw.videoId, raw as VideoInfo)];
  });
  return {
    format: classSettings.formatVersion,
    id: value.id,
    name: cleanName(typeof value.name === "string" ? value.name : ""),
    items: items.slice(0, classSettings.maxItems),
    restSeconds: cleanRest(value.restSeconds),
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date(0).toISOString(),
  };
}
