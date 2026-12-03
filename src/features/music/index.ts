// What the rest of the extension may use from the music feature. Not wired into src/content/index.ts yet:
// the wiring PR adds a "Music" switch to the card's settings.

export { moods, musicSettings } from "./content";
export type { MoodRecipe, MusicMood } from "./content";
export {
  applySavedMusic,
  duckMusic,
  musicState,
  onMusicState,
  setAndSaveMusic,
  setMusicMood,
  setMusicVolume,
  startMusic,
  stopMusic,
} from "./music";
export { createMusic } from "./engine";
export type { Music, MusicState } from "./engine";
export { defaultMusicPrefs, loadMusicPrefs, saveMusicPrefs } from "./settings";
export type { MusicPrefs } from "./settings";
