// The plumbing of "Music instead of the video's sound", whatever music source plays: on, the source plays and
// the video is muted once the music really plays; off, the music fades and the video's sound comes back as it was.
// During an ad the music stops and the mute is left alone; it all resumes after. An unmute by hand turns it off.
import type { MusicSource } from "./source";
import type { VideoMute } from "./video-mute";

export interface MusicInsteadDeps {
  source: MusicSource;
  /** Makes the video mute; `onUnmutedByHand` is called when the person unmutes YouTube themselves. */
  mute(onUnmutedByHand: () => void): VideoMute;
  /** Saves the switch (one global choice). */
  save(on: boolean): void;
  /** The music's volume while the video is muted, 0 to 1. */
  volume: number;
  /** Something the card shows changed (the switch, or waiting for a click). */
  onChange(): void;
}

export interface MusicInstead {
  /** The switch, from a click on it: saved, and acted on at once. */
  set(on: boolean): void;
  /** An ad started (true) or ended (false). */
  ad(showing: boolean): void;
  /**
   * The video paused (true) or plays again (false). The music plays only while the video plays (Rachel, 2026-12-06):
   * paused, it fades out and the mute stays; playing again, it fades back in.
   */
  videoPaused(paused: boolean): void;
  isOn(): boolean;
  /** True while the switch is on but the browser keeps the page silent until a click. */
  waiting(): boolean;
  /** True while the music plays (the chime then lowers it for a moment). */
  playing(): boolean;
  /** Music off, the video's sound back, listeners gone. */
  destroy(): void;
}

export function createMusicInstead(deps: MusicInsteadDeps, savedOn: boolean, adShowing = false, videoPausedNow = false): MusicInstead {
  const { source } = deps;
  let on = savedOn;
  let adNow = adShowing;
  let pausedNow = videoPausedNow;
  let destroyed = false;
  const mute = deps.mute(() => {
    // Their choice wins: the switch goes off and the music fades out. The sound stays as they set it.
    on = false;
    deps.save(false);
    source.stop();
    deps.onChange();
  });

  function follow(): void {
    if (on && !adNow && !destroyed && source.state() === "playing") mute.mute();
  }
  function start(): void {
    if (adNow || pausedNow || destroyed) return;
    source.setVolume(deps.volume);
    source.play();
    follow();
  }
  const stopListening = source.onState(() => {
    follow();
    if (!destroyed) deps.onChange();
  });
  mute.pause(adNow);
  if (on) start();

  return {
    set(next) {
      if (destroyed) return;
      on = next;
      deps.save(next);
      if (next) start();
      else {
        source.stop();
        mute.restore();
      }
      deps.onChange();
    },
    ad(showing) {
      if (showing === adNow || destroyed) return;
      adNow = showing;
      mute.pause(showing);
      if (showing) source.stop();
      else if (on) start();
    },
    videoPaused(paused) {
      if (paused === pausedNow || destroyed) return;
      pausedNow = paused;
      if (paused) source.stop();
      else if (on) start();
    },
    isOn: () => on,
    waiting: () => on && source.state() === "waiting",
    playing: () => source.state() === "playing",
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopListening();
      source.stop();
      mute.destroy();
    },
  };
}
