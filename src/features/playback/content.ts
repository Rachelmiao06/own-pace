// Timings and settings for playback, kept as data so tuning them does not touch logic.

export const playbackSettings = {
  /** Pause this many seconds before the next move starts, so the next instruction is not heard. */
  pauseLeadSeconds: 0.3,
  /**
   * If a pause point was missed by less than this (a late timer, a busy tab), still pause.
   * Past this window we assume the user went there on purpose and do not pause.
   */
  lateGraceSeconds: 1,
  /** A seek can land a hair before the time asked for; within this much, the move counts as started. */
  startToleranceSeconds: 0.05,
  /** Start the precise timer only when the pause point is this close (seconds of real time). */
  timerWindowSeconds: 1,
  /** Look for a swapped <video> at most this often while YouTube's player keeps changing (milliseconds). */
  swapCheckMs: 250,
  /**
   * After a swap during a hold, a play event within this long is taken as the new element starting on
   * its own, not as the user resuming: it is paused again and the hold stays (milliseconds).
   */
  swapIgnorePlayMs: 1000,
};

/** Settings for playing "my version": an ordered list of segments (segment-player.ts). */
export const segmentSettings = {
  /** "Wait for me": hold at the end of every segment until Space. Off means flow straight through. */
  waitForMeDefault: false,
  /**
   * When flowing, jump this many seconds before a segment's end. 0 jumps right at the end; the
   * precise timer keeps it within a few milliseconds.
   */
  flowLeadSeconds: 0,
  /**
   * If the next segment starts within this many seconds of where the video is, play on into it
   * without a seek (two moves that follow each other in the video), so there is no stutter.
   */
  joinGapSeconds: 0.5,
  /** A "seeked" this close to the time we asked for is our own jump, not the user scrubbing. */
  ownSeekToleranceSeconds: 0.5,
};

/** "Longer" (key L): more time in the pose at the end of the current segment, without rewinding. */
export const longerSettings = {
  /** Each press adds this many seconds of hold at the end of the segment. */
  stepSeconds: 15,
  /** The extra time waiting (banked, or left in the countdown) never goes above this. */
  maxSeconds: 60,
};

/** The spoken "Next: ..." a few seconds before a segment ends, for someone facing the floor. */
export const cueSettings = {
  /** Say what is next this many seconds (of real time) before the video moves on. */
  leadSeconds: 3,
  /**
   * Muted at the start? Off (the cue speaks): it is for people who cannot see the screen, and they
   * would never find a switch that starts off. It is a soft chime and two or three words.
   */
  mutedDefault: false,
  /** Never start a cue sooner than this after the last one (milliseconds), so it never cuts itself off. */
  minGapMs: 4000,
};

/** Read aloud by the cue. */
export const cueText = {
  next: (name: string): string => `Next: ${name}`,
  /** The next segment is another copy of the same move ("+" in the editor). */
  again: (name: string): string => `Again: ${name}`,
};

export const announceSettings = {
  /** Two soft notes, low then high (Hz). */
  chimeNotes: [523.25, 783.99],
  /** Seconds between the two notes. */
  chimeGapSeconds: 0.14,
  /** How long each note rings out. */
  chimeNoteSeconds: 0.5,
  /** 0 to 1. It plays into the silence of a hold and has to be heard from the mat. */
  chimeVolume: 0.2,
  /** Wait for the chime before speaking (milliseconds). */
  speakDelayMs: 450,
  /** 1 is the normal speaking speed. */
  speechRate: 0.85,
  speechPitch: 1,
  speechVolume: 0.9,
};

/** Read aloud when a hold starts. */
export const announceText = {
  hold: "Holding. Press space to go on.",
  holdThenNext: (nextMove: string): string => `Holding. Press space for ${nextMove}.`,
};

/** YouTube puts this class on its player element while an ad is playing. */
export const adClass = "ad-showing";
export const playerSelector = "#movie_player";
/** YouTube's box that holds the <video>, directly inside the player. */
export const videoContainerSelector = ".html5-video-container";
/** The player's own <video>. Never a bare "video": that can find YouTube's hover-preview player. */
export const playerVideoSelector = `${playerSelector} video`;
