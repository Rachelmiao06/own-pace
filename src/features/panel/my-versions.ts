// The card's own list of videos with a saved "my version", for the home page's "My versions" section.
// The edit feature saves each version under its own key and keeps no title, so the card, which knows the title,
// writes one small entry here whenever it saves a version. chrome.storage.local only (this computer).
import { wiringSettings } from "./content";

/** One video with a saved version, as the home page lists it. */
export interface MyVersionEntry {
  videoId: string;
  title: string;
  /** "" when YouTube gave none. */
  author: string;
  /** Length of the whole video (seconds); 0 when not known. */
  durationSeconds: number;
  /** Steps that differ from a fresh version (see changedCount). */
  changed: number;
  /** How long my version plays (seconds), for class lengths; 0 when not known. */
  seconds: number;
  /** When it was last saved (ms since 1970). */
  updatedAt: number;
}

interface SavedList {
  format: number;
  entries: Record<string, MyVersionEntry>;
}

const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);

/** A stored entry tidied up, or null when it cannot be used. */
export function cleanVersionEntry(value: unknown): MyVersionEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.videoId !== "string" || !/^[\w-]{11}$/.test(v.videoId)) return null;
  return {
    videoId: v.videoId,
    title: typeof v.title === "string" ? v.title : "",
    author: typeof v.author === "string" ? v.author : "",
    durationSeconds: num(v.durationSeconds),
    changed: Math.round(num(v.changed)),
    seconds: num(v.seconds),
    updatedAt: num(v.updatedAt),
  };
}

async function readAll(): Promise<Record<string, MyVersionEntry>> {
  let stored: Record<string, unknown> | undefined;
  try {
    stored = await chrome.storage.local.get(wiringSettings.myVersionsKey);
  } catch {
    return {};
  }
  const raw = stored?.[wiringSettings.myVersionsKey] as Partial<SavedList> | undefined;
  if (!raw || raw.format !== wiringSettings.myVersionsFormat || typeof raw.entries !== "object" || !raw.entries) return {};
  const all: Record<string, MyVersionEntry> = {};
  for (const value of Object.values(raw.entries)) {
    const entry = cleanVersionEntry(value);
    if (entry) all[entry.videoId] = entry;
  }
  return all;
}

/** Every video with a saved version, the most recently saved first. Never throws. */
export async function readMyVersions(): Promise<MyVersionEntry[]> {
  return Object.values(await readAll()).sort((a, b) => b.updatedAt - a.updatedAt);
}

let queue: Promise<unknown> = Promise.resolve();

/** Adds or replaces one video's entry. A title already known is kept when the new one is empty. */
export function recordMyVersion(entry: MyVersionEntry): Promise<void> {
  const run = queue.then(async () => {
    const clean = cleanVersionEntry(entry);
    if (!clean) return;
    const all = await readAll();
    const old = all[clean.videoId];
    all[clean.videoId] = {
      ...clean,
      title: clean.title || old?.title || "",
      author: clean.author || old?.author || "",
      durationSeconds: clean.durationSeconds || old?.durationSeconds || 0,
    };
    const saved: SavedList = { format: wiringSettings.myVersionsFormat, entries: all };
    await chrome.storage.local.set({ [wiringSettings.myVersionsKey]: saved });
  });
  queue = run.catch(() => {});
  return run;
}

/** Takes one video out of the list (its saved preference was removed). */
export function forgetMyVersion(videoId: string): Promise<void> {
  const run = queue.then(async () => {
    const all = await readAll();
    if (!(videoId in all)) return;
    delete all[videoId];
    const saved: SavedList = { format: wiringSettings.myVersionsFormat, entries: all };
    await chrome.storage.local.set({ [wiringSettings.myVersionsKey]: saved });
  });
  queue = run.catch(() => {});
  return run;
}
