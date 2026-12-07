// What the rest of the extension may use from the music feature. The card (panel/controller.ts) wires the track
// source (source.ts) and the switch plumbing (instead.ts) to "Calm music instead of the video's sound". The generated
// engine below (createMusic, startMusic…) stays built but is not used by the card.

export { insteadSettings, moods, musicSettings, trackSettings } from "./content";
export type { MoodRecipe, MusicKind, MusicMood } from "./content";
export { createMusicInstead } from "./instead";
export type { MusicInstead, MusicInsteadDeps } from "./instead";
export { isKind, loadKindOverride, pageDescription, pickKind, saveKindOverride } from "./kind";
export { createTrackSource, pageMusicSource } from "./source";
export type { AudioLike, MusicSource, SourceState, TrackDeps } from "./source";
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
