// Settings and moods for the background music, kept as data so tuning the sound does not touch logic.

export type MusicMood = "calm" | "warm" | "focus";

/** One mood: which chords it moves between and how they sound. Notes are MIDI numbers (60 = middle C). */
export interface MoodRecipe {
  /** Shown in the card's settings later. */
  label: string;
  /** The chords it drifts between, in their usual order. */
  chords: number[][];
  /** Each chord lasts a random time between these two (seconds). */
  chordSeconds: [number, number];
  /** Oscillator shape. "sine" is the softest, "triangle" a little warmer. */
  wave: "sine" | "triangle";
  /** Low-pass filter: nothing brighter than this passes (Hz). Lower = darker, softer. */
  cutoffHz: number;
  /** Each note is two oscillators, this many cents apart either way, which makes it shimmer slowly. */
  detuneCents: number;
  /** Chance per chord of one soft high bell note on top (0 = never). */
  bellChance: number;
}

export const moods: Record<MusicMood, MoodRecipe> = {
  // D major, I–vi–IV–V with open, airy voicings.
  calm: {
    label: "Calm",
    chords: [
      [50, 57, 61, 64, 66], // Dmaj9
      [47, 54, 57, 62, 64], // Bm11
      [43, 50, 57, 59, 66], // Gmaj9
      [45, 52, 57, 59, 64], // Asus2
    ],
    chordSeconds: [8, 12],
    wave: "sine",
    cutoffHz: 1400,
    detuneCents: 6,
    bellChance: 0.4,
  },
  // F major, lower and rounder.
  warm: {
    label: "Warm",
    chords: [
      [41, 48, 52, 57, 60], // Fmaj7
      [38, 45, 52, 53, 57], // Dm9
      [46, 53, 57, 62], // Bbmaj7
      [48, 55, 57, 62, 64], // C6/9
    ],
    chordSeconds: [9, 13],
    wave: "triangle",
    cutoffHz: 900,
    detuneCents: 8,
    bellChance: 0.25,
  },
  // A minor, sparse and slow, no bells: something to hold a pose to.
  focus: {
    label: "Focus",
    chords: [
      [45, 52, 59, 60], // Am(add9)
      [41, 48, 52, 59], // Fmaj7#11
      [48, 55, 62, 64], // Cadd9
      [40, 47, 55, 62], // Em7
    ],
    chordSeconds: [12, 16],
    wave: "sine",
    cutoffHz: 1100,
    detuneCents: 4,
    bellChance: 0,
  },
};

export const musicSettings = {
  /** Off until the follower turns it on. */
  defaultOn: false,
  defaultMood: "calm" as MusicMood,
  /** 0 to 1, as the card's slider will show it. */
  defaultVolume: 0.3,
  /** chrome.storage.local key for { on, mood, volume } (one global choice, this computer only). */
  storageKey: "ownPace.music",

  /** Fade in when starting and fade out when stopping (seconds). Never a hard start or stop. */
  fadeSeconds: 1,
  /** How fast a volume change is followed (seconds), short enough to feel instant, long enough not to click. */
  volumeRampSeconds: 0.15,
  /** Loudest the music can be (gain at volume 1). It sits under the teacher's voice, never over it. */
  maxGain: 0.35,

  /** A new chord swells in over this long (seconds). */
  chordAttackSeconds: 3,
  /** The old chord fades out over this long, overlapping the new one (seconds). */
  chordReleaseSeconds: 4,
  /** Loudness of a whole chord before the volume (it is shared out between its notes). */
  chordLevel: 0.6,
  /** Chance of moving to the next chord in order; otherwise a different chord is picked at random. */
  inOrderChance: 0.7,
  /** Chance of leaving out one middle note of a chord, so the same chord is not voiced the same each time. */
  dropNoteChance: 0.3,
  /** Chance of lifting the top note of a chord by an octave. */
  liftTopChance: 0.2,

  /** A bell is the chord's note this many semitones higher. */
  bellSemitones: 24,
  bellLevel: 0.12,
  /** A bell rings out over this long (seconds). */
  bellSeconds: 3.5,

  /** Echo that gives the pads space. */
  echoSeconds: 0.45,
  echoFeedback: 0.35,
  echoLevel: 0.3,
  /** The filter drifts slowly up and down by this share of its cutoff, so long chords keep moving. */
  driftDepth: 0.25,
  /** One full drift up and down takes 1 / driftHz seconds. */
  driftHz: 0.05,

  /** "Duck": while something speaks over the music, it drops to this share of its volume. */
  duckLevel: 0.3,
  duckDownSeconds: 0.25,
  duckUpSeconds: 0.8,

  /** Page events that count as the click or key press the browser wants before it allows sound. */
  gestureEvents: ["pointerdown", "keydown"],
};

/**
 * "Music instead of the video's sound" (the one music switch on the card, 2026-12-06): the video is muted with
 * YouTube's own mute and the tracks below (`trackSettings`) play in its place.
 */
export const insteadSettings = {
  /** chrome.storage.local key for the switch: true or false (one global choice, like Mirror). Missing = off. */
  storageKey: "ownPace.musicInstead",
  /**
   * The <audio> volume, 0 to 1. The tracks are mastered to -18 LUFS, a little under YouTube's usual -14, and the
   * teacher is muted, so the music is the only sound: 0.6 keeps it gentle (about -22 LUFS). Unverified by ear.
   */
  volume: 0.6,
  /**
   * The music follows the video (2026-12-06): it fades out once the video has stayed paused this long (ms), so the
   * short pause of a jump between my-version parts doesn't cut it; playing again brings it back at once.
   */
  pauseGraceMs: 700,
  /** YouTube's own mute button: pressing it keeps YouTube's mute icon and its remembered mute in step. */
  muteButtonSelector: "#movie_player .ytp-mute-button",
  /** If the button did not change the video's mute by then (ms), the video element is muted directly instead. */
  settleMs: 200,
};

/** Which kind of music plays: picked from the video, and the person can override it per video. */
export type MusicKind = "calm" | "chill" | "upbeat";

/** The tracks (in public/music/, CC0, see CREDITS.md) and how they are played. */
export const trackSettings = {
  kinds: {
    calm: { label: "Calm", tracks: ["music/calm-kitsune.ogg", "music/calm-tanuki.ogg", "music/calm-kodama.ogg"] },
    // Chill (2026-12-06, Rachel: "like Marie Steffen's videos"): relaxed lo-fi with a light steady beat, for pilates,
    // strength and mobility. Her own music is licensed library music and can't be bundled; these are CC0.
    chill: {
      label: "Chill",
      tracks: ["music/chill-bubbles.ogg", "music/chill-tranquil-mindscape.ogg", "music/chill-roof-tops.ogg"],
    },
    upbeat: {
      label: "Upbeat",
      tracks: ["music/upbeat-happy-dance.ogg", "music/upbeat-funky-pop.ogg", "music/upbeat-back-in-the-80s.ogg"],
    },
  } as Record<MusicKind, { label: string; tracks: string[] }>,
  /** A title or description with one of these gets Calm (checked first). Matched as word starts. */
  calmWords: ["yoga", "stretch", "meditat", "breath", "relax"],
  /** Then one of these gets Chill; everything else gets Upbeat. Matched as word starts. */
  chillWords: ["pilates", "barre", "mobility", "strength", "sculpt", "toning", "low impact", "dumbbell", "weights"],
  /** Fade in when starting, fade out when stopping (seconds). */
  fadeSeconds: 1,
  /** One track blends into the next over this long (seconds); the kind's tracks loop in order. */
  crossfadeSeconds: 2,
  /** How often the volumes are stepped while something fades (ms). Short enough to sound smooth. */
  tickMs: 50,
  /** Under the chime the music drops to this share of its volume, then comes back. */
  duckLevel: 0.3,
  /** chrome.storage.local key for the per-video override: { [videoId]: kind }. */
  kindKey: "ownPace.musicKind",
  /** At most this many videos keep an override; the oldest go first. */
  maxKindOverrides: 200,
  /** Page events that count as the click or key press the browser wants before it allows sound. */
  gestureEvents: ["pointerdown", "keydown"],
};
