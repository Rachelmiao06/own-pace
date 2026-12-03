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
   * Ready: for this long after the player is made, a play event is YouTube's own autoplay (the page loading), so
   * the video is paused again. After it, a play from YouTube's controls begins my version where the video is (ms).
   */
  readyHoldMs: 2000,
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
  /**
   * A real jump (a seek) starts this many seconds before the segment's end, so the fade-out covers the
   * teacher's first words of the next instruction instead of cutting the move short.
   */
  seekLeadSeconds: 0.3,
  /**
   * Switched on with the video no further in than this (seconds) past the start of the earliest kept part (a
   * removed intro does not count): my version starts from its first move. Later
   * than this the video is left where it is and my version carries on from the move there, so switching on in the
   * middle of a practice never sends the video back to the start.
   */
  freshStartSeconds: 15,
  /** Switched off during an ad: look for the ad's end at most this long (ms) to put the speed back. */
  restoreAfterAdMaxMs: 600000,
};

/**
 * What to do with a short removed stretch between two segments that follow each other forward in the
 * video (for example a 4 s "rest" left out between two moves). A seek costs a visible stall while
 * YouTube loads, so a short gap is cheaper to pass through than to jump over.
 * - "fast": play the gap at `fastSpeed` with the sound faded out, and say `skipping` in the state. A 6 s
 *   gap goes by in 1.5 s, with no stall, and looks like what it is (fast-forward). The default.
 * - "play": play the gap normally (the removed part is seen and heard, but nothing jumps).
 * - "seek": always jump, as before.
 */
export type ShortSkipMode = "fast" | "play" | "seek";

export const shortSkipSettings = {
  mode: "fast" as ShortSkipMode,
  /** Gaps shorter than this many seconds of video are passed through instead of jumped over. */
  maxSeconds: 10,
  /** Speed for "fast". Chrome plays up to 16x; 4x keeps the picture readable and stays in the buffer. */
  fastSpeed: 4,
};

/** Making a real jump soft: the volume fades around the seek, and the card gets a calm moment. */
export const jumpSettings = {
  /** Fade the video's volume down this long before a seek, and back up this long after it lands (ms). */
  fadeMs: 150,
  /** Steps in each fade. */
  fadeSteps: 6,
  /**
   * If a seek has not landed after this long (ms), fade back up anyway, so the user's volume is never
   * left down.
   */
  landTimeoutMs: 3000,
  /** How long the state's `transition` ("Next: <move>") lasts after a jump starts (ms). */
  transitionMs: 1000,
  /** While an ad plays, look this often (ms) for it to end, so a start or a jump waiting for it can happen. */
  adCheckMs: 250,
  /** localStorage key: set it to "1" to log each jump's gap in the console (dev only). */
  debugKey: "unrush:debugJumps",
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
  /** Chime this many seconds (of real time) before the video moves on to another move. */
  leadSeconds: 3,
  /**
   * Muted at the start? Off (the chime sounds): it is for people who cannot see the screen, and they
   * would never find a switch that starts off. It is one soft note.
   */
  mutedDefault: false,
  /** Never start a cue sooner than this after the last one (milliseconds), so it never cuts itself off. */
  minGapMs: 4000,
  /**
   * When the video simply plays on into the next part (no jump), a cue is given only if the last one was at least
   * this long ago (milliseconds). Parts are often 20 to 40 s; a cue before each one was about forty in a 36-minute
   * class. A real jump is always announced: that is when someone facing the floor needs to hear what is coming.
   */
  quietMs: 60000,
};

/** Read aloud by the cue. */
export const cueText = {
  next: (name: string): string => `Next: ${name}`,
  /** The next segment is another copy of the same move ("+" in the editor). */
  again: (name: string): string => `Again: ${name}`,
};

/** The chime: one soft sine note, quick in and ringing out. A fixed, modest level (Rachel, 2026-12-03). */
export const chimeSettings = {
  /** Hz: a soft high A, clear over a teacher's voice without being sharp. */
  frequency: 880,
  /** 0 to 1, fixed. */
  volume: 0.12,
  attackSeconds: 0.02,
  /** How long it rings out. */
  ringSeconds: 0.7,
};

/** YouTube puts this class on its player element while an ad is playing. */
export const adClass = "ad-showing";
export const playerSelector = "#movie_player";
/** YouTube's own error screen inside the player ("Something went wrong", "Video unavailable"), there only while it shows. */
export const playerErrorSelector = ".ytp-error";
/** A watch page with no player at all ("This video isn't available anymore"): YouTube marks the page with this. */
export const playerUnavailableSelector = "ytd-watch-flexy[player-unavailable]";
/** YouTube's box that holds the <video>, directly inside the player. */
export const videoContainerSelector = ".html5-video-container";
/** The player's own <video>. Never a bare "video": that can find YouTube's hover-preview player. */
export const playerVideoSelector = `${playerSelector} video`;
