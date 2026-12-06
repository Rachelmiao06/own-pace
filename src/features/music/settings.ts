// The saved music choice: on or off, mood and volume. One global setting, kept on this computer only.

import { type MusicMood, insteadSettings, musicSettings as s } from "./content";
import { clampVolume, isMood } from "./engine";

export interface MusicPrefs {
  on: boolean;
  mood: MusicMood;
  volume: number;
}

export const defaultMusicPrefs: MusicPrefs = { on: s.defaultOn, mood: s.defaultMood, volume: s.defaultVolume };

/** Keeps what is valid and puts the default in place of anything missing or odd. Pure. */
export function cleanMusicPrefs(raw: unknown): MusicPrefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    on: typeof r.on === "boolean" ? r.on : defaultMusicPrefs.on,
    mood: isMood(r.mood) ? r.mood : defaultMusicPrefs.mood,
    volume: typeof r.volume === "number" && Number.isFinite(r.volume) ? clampVolume(r.volume) : defaultMusicPrefs.volume,
  };
}

/** The saved choice; the defaults (off) when nothing is saved or storage fails. */
export async function loadMusicPrefs(): Promise<MusicPrefs> {
  try {
    const stored = await chrome.storage.local.get(s.storageKey);
    return cleanMusicPrefs(stored?.[s.storageKey]);
  } catch {
    return { ...defaultMusicPrefs };
  }
}

/** Saves the parts given and keeps the rest as saved. Returns the whole saved choice. */
export async function saveMusicPrefs(patch: Partial<MusicPrefs>): Promise<MusicPrefs> {
  const next = cleanMusicPrefs({ ...(await loadMusicPrefs()), ...patch });
  await chrome.storage.local.set({ [s.storageKey]: next });
  return next;
}

/** "Calm music instead of the video's sound": saved on or off (one global choice). Off when missing or unreadable. */
export async function loadMusicInstead(): Promise<boolean> {
  try {
    const stored = await chrome.storage.local.get(insteadSettings.storageKey);
    return stored?.[insteadSettings.storageKey] === true;
  } catch {
    return false;
  }
}

export async function saveMusicInstead(on: boolean): Promise<void> {
  await chrome.storage.local.set({ [insteadSettings.storageKey]: on });
}
