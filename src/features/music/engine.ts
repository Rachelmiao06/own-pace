// Background music made on the spot with the Web Audio API: soft pads drifting slowly between chords.
//
// It is its own sound, separate from the YouTube video, so seeks, speed changes and holds in the video do not touch
// it: it keeps playing smoothly over every jump. Nothing is downloaded and there are no audio files.
//
// Sound path:  chord voices → bus → low-pass filter → space ─┬─────────────→ fade → volume → duck → speakers
//                                    ↑ slow drift            └→ echo ↺ → wet ┘
// Bells go straight into "space", after the filter, so they stay clear.
// fade = start/stop (0..1), volume = the user's slider, duck = briefly lower under a spoken cue.
// Every change to those three is a ramp from where the value is now, so nothing ever clicks.

import { type MoodRecipe, type MusicMood, moods, musicSettings as s } from "./content";

// ---- The small part of Web Audio used here, so tests can pass a fake ----

export interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
  cancelScheduledValues(time: number): unknown;
  /** Chrome has it: freezes the value exactly where a ramp has got to. */
  cancelAndHoldAtTime?(time: number): unknown;
}
export interface NodeLike {
  connect(destination: NodeLike | ParamLike): unknown;
  disconnect(): void;
}
export interface GainLike extends NodeLike {
  gain: ParamLike;
}
export interface OscillatorLike extends NodeLike {
  type: string;
  frequency: ParamLike;
  detune: ParamLike;
  start(time?: number): void;
  stop(time?: number): void;
}
export interface FilterLike extends NodeLike {
  type: string;
  frequency: ParamLike;
  Q: ParamLike;
}
export interface DelayLike extends NodeLike {
  delayTime: ParamLike;
}
export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: NodeLike;
  createGain(): GainLike;
  createOscillator(): OscillatorLike;
  createBiquadFilter(): FilterLike;
  createDelay(maxDelaySeconds?: number): DelayLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

/** Where page events are heard (window in the page). */
export interface EventTargetLike {
  addEventListener(type: string, listener: () => void, options?: { capture?: boolean }): void;
  removeEventListener(type: string, listener: () => void, options?: { capture?: boolean }): void;
}

export interface MusicDeps {
  /** A new audio context, or null when the browser has no Web Audio (then music simply never plays). */
  createContext(): AudioContextLike | null;
  /** 0 ≤ n < 1. Math.random in the page. */
  random(): number;
  /** Has the page had a click or key press yet? Browsers keep sound off until it has. */
  hasUserActivation(): boolean;
  /** Where clicks, key presses and "pagehide" are heard. */
  page: EventTargetLike | null;
}

/**
 * off: silent. waiting: asked to play, but the page has had no click or key yet (starts on the first one).
 * playing: playing or fading in. stopping: fading out.
 */
export type MusicState = "off" | "waiting" | "playing" | "stopping";

export interface Music {
  /** Starts (or keeps playing) in this mood, fading in. Changing mood while playing drifts into the new one. */
  start(mood?: MusicMood): void;
  /** Fades out over about a second, then goes quiet. */
  stop(): void;
  /** 0 to 1. Followed at once, without a click. Remembered for the next start. */
  setVolume(volume: number): void;
  /** Changes the mood without starting; while playing, drifts into it. */
  setMood(mood: MusicMood): void;
  /**
   * Lowers the music for a moment, for example under the spoken "Next: ..." cue. Returns a function that brings it
   * back. With `holdMs`, it also comes back by itself after that long. Ducks can overlap; the music comes back when
   * the last one is released.
   */
  duck(holdMs?: number): () => void;
  state(): MusicState;
  mood(): MusicMood;
  volume(): number;
  /** Calls `listener` with the new state whenever it changes. Returns a function that stops listening. */
  onState(listener: (state: MusicState) => void): () => void;
  /** Stops at once and lets go of the audio. Used when the tab closes. Music can be started again afterwards. */
  destroy(): void;
}

// ---- Pure helpers ----

export function midiToHz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** The slider (0..1) to a gain. Squared, so the slider feels even to the ear. Out-of-range values are clamped. */
export function volumeToGain(volume: number): number {
  const v = clampVolume(volume);
  return s.maxGain * v * v;
}

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return s.defaultVolume;
  return Math.min(1, Math.max(0, volume));
}

export function isMood(value: unknown): value is MusicMood {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(moods, value);
}

/** Which chord comes next: usually the next one in order, sometimes another one (never the same one twice). */
export function nextChordIndex(count: number, previous: number, random: () => number): number {
  if (count <= 1 || previous < 0) return 0;
  if (random() < s.inOrderChance) return (previous + 1) % count;
  const other = Math.floor(random() * (count - 1));
  return other >= previous ? other + 1 : other;
}

/** A small change to how a chord is voiced, so it does not sound the same each time. Never loses the lowest note. */
export function voiceChord(notes: number[], random: () => number): number[] {
  const out = [...notes];
  if (out.length > 3 && random() < s.dropNoteChance) {
    const inner = 1 + Math.floor(random() * (out.length - 2));
    out.splice(inner, 1);
  }
  if (out.length > 1 && random() < s.liftTopChance) out[out.length - 1] += 12;
  return out;
}

/** Ramps a value from wherever it is right now to `target`, with no jump. */
export function rampFromHere(param: ParamLike, target: number, now: number, seconds: number): void {
  if (param.cancelAndHoldAtTime) {
    param.cancelAndHoldAtTime(now);
  } else {
    const here = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(here, now);
  }
  param.linearRampToValueAtTime(target, now + Math.max(seconds, 0.01));
}

// ---- The engine ----

interface Graph {
  bus: GainLike;
  filter: FilterLike;
  space: GainLike;
  fade: GainLike;
  level: GainLike;
  duck: GainLike;
  drift: OscillatorLike;
  driftDepth: GainLike;
}

interface Chord {
  gain: GainLike;
  oscillators: OscillatorLike[];
}

type Timer = ReturnType<typeof setTimeout>;

export function defaultMusicDeps(): MusicDeps {
  return {
    createContext: () => {
      const Ctx = globalThis.AudioContext;
      return Ctx ? (new Ctx() as unknown as AudioContextLike) : null;
    },
    random: Math.random,
    // navigator.userActivation (Chrome 72+) says whether the page has had a click or key yet. Without it, try.
    hasUserActivation: () =>
      (globalThis.navigator as { userActivation?: { hasBeenActive: boolean } } | undefined)?.userActivation
        ?.hasBeenActive ?? true,
    page: typeof window === "undefined" ? null : window,
  };
}

export function createMusic(deps: MusicDeps = defaultMusicDeps()): Music {
  let ctx: AudioContextLike | null = null;
  let graph: Graph | null = null;
  let state: MusicState = "off";
  let mood: MusicMood = s.defaultMood;
  let volume = s.defaultVolume;
  let ducks = 0;
  let chord: Chord | null = null;
  let chordIndex = -1;
  let chordTimer: Timer | undefined;
  let stopTimer: Timer | undefined;
  const sideTimers = new Set<Timer>();
  const listeners = new Set<(state: MusicState) => void>();
  let gestureListening = false;
  let pageHideListening = false;

  const setState = (next: MusicState): void => {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => {
      try {
        listener(next);
      } catch {
        // A listener's mistake must not stop the music.
      }
    });
  };

  const later = (fn: () => void, ms: number): void => {
    const timer = setTimeout(() => {
      sideTimers.delete(timer);
      fn();
    }, ms);
    sideTimers.add(timer);
  };

  // ---- Building the sound path ----

  function ensureGraph(): boolean {
    if (graph && ctx && ctx.state !== "closed") return true;
    try {
      ctx = deps.createContext();
    } catch {
      ctx = null;
    }
    if (!ctx) return false;
    const c = ctx;
    const recipe = moods[mood];
    const bus = c.createGain();
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = recipe.cutoffHz;
    filter.Q.value = 0.5;
    const space = c.createGain();
    const echo = c.createDelay(2);
    echo.delayTime.value = s.echoSeconds;
    const feedback = c.createGain();
    feedback.gain.value = s.echoFeedback;
    const wet = c.createGain();
    wet.gain.value = s.echoLevel;
    const fade = c.createGain();
    fade.gain.value = 0;
    const level = c.createGain();
    level.gain.value = volumeToGain(volume);
    const duck = c.createGain();
    duck.gain.value = ducks > 0 ? s.duckLevel : 1;

    bus.connect(filter);
    filter.connect(space);
    space.connect(fade);
    space.connect(echo);
    echo.connect(feedback);
    feedback.connect(echo);
    echo.connect(wet);
    wet.connect(fade);
    fade.connect(level);
    level.connect(duck);
    duck.connect(c.destination);

    // A very slow wobble of the filter, so a long chord keeps gently moving.
    const drift = c.createOscillator();
    drift.type = "sine";
    drift.frequency.value = s.driftHz;
    const driftDepth = c.createGain();
    driftDepth.gain.value = recipe.cutoffHz * s.driftDepth;
    drift.connect(driftDepth);
    driftDepth.connect(filter.frequency);
    drift.start();

    graph = { bus, filter, space, fade, level, duck, drift, driftDepth };
    return true;
  }

  // ---- Chords ----

  function playChord(notes: number[], recipe: MoodRecipe, at: number, attack: number): Chord {
    const c = ctx as AudioContextLike;
    const g = graph as Graph;
    const gain = c.createGain();
    const peak = s.chordLevel / (notes.length * 2);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.connect(g.bus);
    const oscillators: OscillatorLike[] = [];
    for (const note of notes) {
      for (const cents of [-recipe.detuneCents, recipe.detuneCents]) {
        const osc = c.createOscillator();
        osc.type = recipe.wave;
        osc.frequency.value = midiToHz(note);
        osc.detune.value = cents;
        osc.connect(gain);
        osc.start(at);
        oscillators.push(osc);
      }
    }
    return { gain, oscillators };
  }

  function releaseChord(old: Chord, at: number, seconds: number): void {
    rampFromHere(old.gain.gain, 0, at, seconds);
    old.oscillators.forEach((osc) => osc.stop(at + seconds + 0.05));
    later(() => old.gain.disconnect(), (seconds + 0.2) * 1000);
  }

  function silenceChord(): void {
    if (!chord) return;
    const old = chord;
    chord = null;
    old.oscillators.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // Already stopped.
      }
    });
    old.gain.disconnect();
  }

  function bell(notes: number[]): void {
    if (!ctx || !graph || state !== "playing") return;
    const c = ctx;
    const at = c.currentTime;
    const note = notes[Math.floor(deps.random() * notes.length)] + s.bellSemitones;
    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.value = midiToHz(note);
    const gain = c.createGain();
    // Soft strike, long ring: a bell shape with no click at either end.
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(s.bellLevel, at + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + s.bellSeconds);
    osc.connect(gain);
    gain.connect(graph.space);
    osc.start(at);
    osc.stop(at + s.bellSeconds + 0.05);
    later(() => gain.disconnect(), (s.bellSeconds + 0.2) * 1000);
  }

  /** Moves to the next chord (crossfading) and plans the one after. */
  function step(first = false): void {
    if (!ctx || !graph) return;
    const recipe = moods[mood];
    chordIndex = nextChordIndex(recipe.chords.length, chordIndex, deps.random);
    const notes = voiceChord(recipe.chords[chordIndex], deps.random);
    const now = ctx.currentTime;
    const next = playChord(notes, recipe, now, first ? s.fadeSeconds : s.chordAttackSeconds);
    if (chord) releaseChord(chord, now, s.chordReleaseSeconds);
    chord = next;

    const [min, max] = recipe.chordSeconds;
    const seconds = min + (max - min) * deps.random();
    if (deps.random() < recipe.bellChance) later(() => bell(notes), (1 + (seconds - 2) * deps.random()) * 1000);
    clearTimeout(chordTimer);
    // If this timer comes late (a background tab), the chord simply rings on longer: never a gap.
    chordTimer = setTimeout(() => step(), seconds * 1000);
  }

  function applyMoodTone(): void {
    if (!ctx || !graph) return;
    const recipe = moods[mood];
    const now = ctx.currentTime;
    rampFromHere(graph.filter.frequency, recipe.cutoffHz, now, s.chordAttackSeconds);
    rampFromHere(graph.driftDepth.gain, recipe.cutoffHz * s.driftDepth, now, s.chordAttackSeconds);
  }

  // ---- Starting and stopping ----

  function onGesture(): void {
    stopGestureWait();
    if (state === "waiting") begin();
  }

  function waitForGesture(): void {
    if (gestureListening || !deps.page) return;
    gestureListening = true;
    s.gestureEvents.forEach((type) => deps.page?.addEventListener(type, onGesture, { capture: true }));
  }

  function stopGestureWait(): void {
    if (!gestureListening) return;
    gestureListening = false;
    s.gestureEvents.forEach((type) => deps.page?.removeEventListener(type, onGesture, { capture: true }));
  }

  const onPageHide = (): void => destroy();

  function begin(): void {
    if (!ensureGraph() || !ctx || !graph) {
      setState("off");
      return;
    }
    setState("playing");
    if (!pageHideListening && deps.page) {
      pageHideListening = true;
      deps.page.addEventListener("pagehide", onPageHide);
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    // While the context wakes up its clock stands still, so these ramps still start from the beginning.
    const now = ctx.currentTime;
    graph.fade.gain.cancelScheduledValues(now);
    graph.fade.gain.setValueAtTime(0, now);
    graph.fade.gain.linearRampToValueAtTime(1, now + s.fadeSeconds);
    applyMoodTone();
    chordIndex = -1;
    step(true);
  }

  function start(nextMood?: MusicMood): void {
    const moodChanged = nextMood !== undefined && isMood(nextMood) && nextMood !== mood;
    if (moodChanged) mood = nextMood;

    if (state === "playing") {
      if (moodChanged) driftIntoMood();
      return;
    }
    if (state === "stopping" && ctx && graph) {
      // Asked to play again during the fade out: turn round from where the fade has got to.
      clearTimeout(stopTimer);
      stopTimer = undefined;
      setState("playing");
      rampFromHere(graph.fade.gain, 1, ctx.currentTime, s.fadeSeconds);
      if (moodChanged) driftIntoMood();
      return;
    }
    if (state === "waiting") return;

    if (!deps.hasUserActivation()) {
      // The browser would keep the sound off. Wait for the first click or key press on the page, then start.
      setState("waiting");
      waitForGesture();
      return;
    }
    begin();
  }

  function driftIntoMood(): void {
    applyMoodTone();
    chordIndex = -1;
    step();
  }

  function stop(): void {
    if (state === "waiting") {
      stopGestureWait();
      setState("off");
      return;
    }
    if (state !== "playing" || !ctx || !graph) return;
    setState("stopping");
    rampFromHere(graph.fade.gain, 0, ctx.currentTime, s.fadeSeconds);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(goQuiet, (s.fadeSeconds + 0.1) * 1000);
  }

  /** After the fade out: stop every voice and let the audio sleep (no work for the computer while off). */
  function goQuiet(): void {
    stopTimer = undefined;
    clearTimeout(chordTimer);
    chordTimer = undefined;
    sideTimers.forEach((timer) => clearTimeout(timer));
    sideTimers.clear();
    silenceChord();
    if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
    setState("off");
  }

  function destroy(): void {
    stopGestureWait();
    clearTimeout(stopTimer);
    stopTimer = undefined;
    if (ctx && graph && state === "playing") {
      // The page is going away; a very short fade is all there is time for, so there is no click.
      rampFromHere(graph.fade.gain, 0, ctx.currentTime, 0.05);
    }
    clearTimeout(chordTimer);
    chordTimer = undefined;
    sideTimers.forEach((timer) => clearTimeout(timer));
    sideTimers.clear();
    silenceChord();
    if (pageHideListening) {
      deps.page?.removeEventListener("pagehide", onPageHide);
      pageHideListening = false;
    }
    if (graph) {
      try {
        graph.drift.stop();
      } catch {
        // Already stopped.
      }
    }
    if (ctx) void ctx.close().catch(() => {});
    ctx = null;
    graph = null;
    setState("off");
  }

  // ---- Volume and duck ----

  function setVolume(next: number): void {
    volume = clampVolume(next);
    if (ctx && graph) rampFromHere(graph.level.gain, volumeToGain(volume), ctx.currentTime, s.volumeRampSeconds);
  }

  function setMood(next: MusicMood): void {
    if (!isMood(next) || next === mood) return;
    mood = next;
    if (state === "playing") driftIntoMood();
  }

  function duck(holdMs?: number): () => void {
    ducks += 1;
    if (ducks === 1 && ctx && graph) rampFromHere(graph.duck.gain, s.duckLevel, ctx.currentTime, s.duckDownSeconds);
    let released = false;
    let timer: Timer | undefined;
    const release = (): void => {
      if (released) return;
      released = true;
      clearTimeout(timer);
      ducks -= 1;
      if (ducks === 0 && ctx && graph) rampFromHere(graph.duck.gain, 1, ctx.currentTime, s.duckUpSeconds);
    };
    if (holdMs !== undefined) timer = setTimeout(release, Math.max(0, holdMs));
    return release;
  }

  return {
    start,
    stop,
    setVolume,
    setMood,
    duck,
    state: () => state,
    mood: () => mood,
    volume: () => volume,
    onState(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy,
  };
}
