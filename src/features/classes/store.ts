// Saving classes in chrome.storage.local (this computer only). Every class sits under one key as an object keyed
// by class id: there will be a handful, and one key makes listing a single read. Reading never throws: anything
// unreadable is skipped.

import { classSettings, classText } from "./content";
import { addVideo, createClass, moveVideo, readClass, removeVideo, renameClass, setRest, updateVideoInfo } from "./model";
import type { ClassResult, ClassRun, VideoInfo, WorkoutClass } from "./types";

/** Options for tests: a fixed clock and fixed ids. */
export interface StoreOptions {
  now?: () => Date;
  newId?: () => string;
}

const defaultId = (): string => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function readAll(): Promise<Record<string, WorkoutClass>> {
  let stored: Record<string, unknown>;
  try {
    stored = await chrome.storage.local.get(classSettings.storageKey);
  } catch {
    return {};
  }
  const all: Record<string, WorkoutClass> = {};
  const raw = stored?.[classSettings.storageKey];
  if (typeof raw !== "object" || raw === null) return all;
  for (const value of Object.values(raw)) {
    const cls = readClass(value);
    if (cls) all[cls.id] = cls;
  }
  return all;
}

const writeAll = (all: Record<string, WorkoutClass>): Promise<void> =>
  chrome.storage.local.set({ [classSettings.storageKey]: all });

/** Every saved class, the most recently changed first. */
export async function listClasses(): Promise<WorkoutClass[]> {
  return Object.values(await readAll()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One saved class, or null when there is no such class. */
export async function loadClass(id: string): Promise<WorkoutClass | null> {
  return (await readAll())[id] ?? null;
}

/** Makes and saves a new empty class. */
export async function saveNewClass(name: string, options: StoreOptions = {}): Promise<WorkoutClass> {
  const all = await readAll();
  const cls = createClass((options.newId ?? defaultId)(), name, (options.now ?? (() => new Date()))());
  all[cls.id] = cls;
  await writeAll(all);
  return cls;
}

/** Applies one change to a saved class and saves it. A missing class gives `{ ok: false }`. */
async function change(
  id: string,
  apply: (cls: WorkoutClass, now: Date) => WorkoutClass | ClassResult,
  options: StoreOptions,
): Promise<ClassResult> {
  const all = await readAll();
  const cls = all[id];
  if (!cls) return { ok: false, problem: classText.classMissing };
  const applied = apply(cls, (options.now ?? (() => new Date()))());
  const result: ClassResult = "ok" in applied ? applied : { ok: true, cls: applied };
  if (!result.ok || result.cls === cls) return result;
  all[id] = result.cls;
  await writeAll(all);
  return result;
}

export const saveRename = (id: string, name: string, options: StoreOptions = {}): Promise<ClassResult> =>
  change(id, (cls, now) => renameClass(cls, name, now), options);

export const saveRest = (id: string, seconds: number, options: StoreOptions = {}): Promise<ClassResult> =>
  change(id, (cls, now) => setRest(cls, seconds, now), options);

/** Adds a video by id or pasted link. A link that is not a YouTube video gives `{ ok: false, problem }`. */
export const saveAddVideo = (
  id: string,
  input: string,
  info: VideoInfo = {},
  options: StoreOptions = {},
): Promise<ClassResult> => change(id, (cls, now) => addVideo(cls, input, info, now), options);

export const saveRemoveVideo = (id: string, index: number, options: StoreOptions = {}): Promise<ClassResult> =>
  change(id, (cls, now) => removeVideo(cls, index, now), options);

export const saveMoveVideo = (id: string, from: number, to: number, options: StoreOptions = {}): Promise<ClassResult> =>
  change(id, (cls, now) => moveVideo(cls, from, to, now), options);

export const saveVideoInfo = (
  id: string,
  videoId: string,
  info: VideoInfo,
  options: StoreOptions = {},
): Promise<ClassResult> => change(id, (cls, now) => updateVideoInfo(cls, videoId, info, now), options);

/** Deletes a class for good. Also forgets it as the playing class. Nothing happens if it is not saved. */
export async function deleteClass(id: string): Promise<void> {
  const all = await readAll();
  if (id in all) {
    delete all[id];
    await writeAll(all);
  }
  const run = await loadRun();
  if (run?.classId === id) await clearRun();
}

/** Remembers the playing class and place, so it can resume if YouTube drops the address fragment. */
export const saveRun = (run: ClassRun, now: () => number = Date.now): Promise<void> =>
  chrome.storage.local.set({ [classSettings.runStorageKey]: { classId: run.classId, index: run.index, savedAt: now() } });

/** The remembered playing class and place, or null when there is none or it is older than `runMaxAgeMs`. */
export async function loadRun(now: () => number = Date.now): Promise<ClassRun | null> {
  try {
    const raw = (await chrome.storage.local.get(classSettings.runStorageKey))?.[classSettings.runStorageKey];
    if (typeof raw !== "object" || raw === null) return null;
    const { classId, index, savedAt } = raw as Record<string, unknown>;
    // Only a recent run counts (`runMaxAgeMs`); one without a time is from before this rule and is too old.
    if (typeof savedAt !== "number" || now() - savedAt > classSettings.runMaxAgeMs || savedAt > now() + 60_000) return null;
    if (typeof classId !== "string" || classId === "") return null;
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0) return null;
    return { classId, index };
  } catch {
    return null;
  }
}

/** Forgets the playing class (when it ends or the user leaves it). */
export const clearRun = (): Promise<void> => chrome.storage.local.remove(classSettings.runStorageKey);
