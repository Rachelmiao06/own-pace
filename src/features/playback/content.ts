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
