// What other code may import from the playback feature.
export { createPlayer } from "./player";
export { createSegmentPlayer } from "./segment-player";
export type { SegmentPlayerController, SegmentPlayerOptions } from "./segment-player";
export type { PlaySegment, SegmentPlayerState } from "./segments";
export { announce, holdSpeech } from "./announce";
export { attachKeys } from "./keys";
export { listenForNavigation, pageChange } from "./navigation";
export { findPlayerVideo } from "./video-swap";
