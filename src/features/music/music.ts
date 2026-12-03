// One music player for the page, and the few calls the card will use.

import type { MusicMood } from "./content";
import { type Music, type MusicState, createMusic } from "./engine";
import { type MusicPrefs, loadMusicPrefs, saveMusicPrefs } from "./settings";

let player: Music | null = null;

/** The page's one player, made on first use (nothing is created until music is wanted). */
function music(): Music {
  player ??= createMusic();
  return player;
}

/** For tests: use this player instead of the real one. */
export function useMusicPlayer(next: Music | null): void {
  player = next;
}

/**
 * Starts the music, fading in over about a second. If the page has had no click or key press yet, the browser would
 * keep it silent, so it waits and starts on the first one (state "waiting").
 */
export function startMusic(mood?: MusicMood): void {
  music().start(mood);
}

/** Fades out over about a second. Call it when Unrush is switched off and when the page moves to another video. */
export function stopMusic(): void {
  player?.stop();
}

/** 0 to 1, followed at once without a click. */
export function setMusicVolume(volume: number): void {
  music().setVolume(volume);
}

export function setMusicMood(mood: MusicMood): void {
  music().setMood(mood);
}

/** Lowers the music for a moment (for example under the spoken cue). Returns a function that brings it back. */
export function duckMusic(holdMs?: number): () => void {
  return music().duck(holdMs);
}

export function musicState(): MusicState {
  return player?.state() ?? "off";
}

export function onMusicState(listener: (state: MusicState) => void): () => void {
  return music().onState(listener);
}

/**
 * Applies the saved choice: volume and mood, and starts if it is on (waiting for a click or key if needed).
 * Call once when Unrush starts on a video. Returns the saved choice.
 */
export async function applySavedMusic(): Promise<MusicPrefs> {
  const prefs = await loadMusicPrefs();
  const m = music();
  m.setVolume(prefs.volume);
  m.setMood(prefs.mood);
  if (prefs.on) m.start(prefs.mood);
  return prefs;
}

/**
 * What the card's "Music" switch, mood picker and slider call: changes the sound at once and remembers the choice.
 * The sound changes even if saving fails.
 */
export async function setAndSaveMusic(patch: Partial<MusicPrefs>): Promise<MusicPrefs> {
  const m = music();
  if (patch.volume !== undefined) m.setVolume(patch.volume);
  if (patch.mood !== undefined) m.setMood(patch.mood);
  if (patch.on === true) m.start();
  if (patch.on === false) m.stop();
  return saveMusicPrefs(patch);
}
