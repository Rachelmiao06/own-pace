// What the rest of the extension may use from the music feature. The card (panel/controller.ts) wires it to the
// "Calm music instead of the video's sound" switch in Playback settings.

export { insteadSettings, moods, musicSettings } from "./content";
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
export { defaultMusicPrefs, loadMusicInstead, loadMusicPrefs, saveMusicInstead, saveMusicPrefs } from "./settings";
export { createVideoMute, pageVideoMute } from "./video-mute";
export type { Mutable, VideoMute, VideoMuteDeps } from "./video-mute";
export type { MusicPrefs } from "./settings";
