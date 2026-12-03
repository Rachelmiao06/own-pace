import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { moods, musicSettings as s } from "./content";
import {
  type AudioContextLike,
  type EventTargetLike,
  type Music,
  type MusicDeps,
  createMusic,
  midiToHz,
  nextChordIndex,
  voiceChord,
  volumeToGain,
} from "./engine";
import { applySavedMusic, setAndSaveMusic, useMusicPlayer } from "./music";
import { cleanMusicPrefs, loadMusicPrefs, saveMusicPrefs } from "./settings";

// ---- A fake Web Audio that remembers every scheduled change, so values can be read at any time ----

type Event = { kind: "set" | "linear" | "exp"; value: number; time: number };

class FakeParam {
  events: Event[] = [];
  private base: number;
  constructor(initial = 0) {
    this.base = initial;
  }
  get value(): number {
    return this.events.length ? this.at(Infinity) : this.base;
  }
  set value(v: number) {
    this.base = v;
  }
  setValueAtTime(value: number, time: number): void {
    this.add({ kind: "set", value, time });
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.add({ kind: "linear", value, time });
  }
  exponentialRampToValueAtTime(value: number, time: number): void {
    this.add({ kind: "exp", value, time });
  }
  cancelScheduledValues(time: number): void {
    this.events = this.events.filter((e) => e.time < time);
  }
  cancelAndHoldAtTime(time: number): void {
    // Like Chrome: a ramp in progress is cut short at `time`, ending at the value it had reached.
    const held = this.at(time);
    const cut = this.events.find((e) => e.time > time);
    this.events = this.events.filter((e) => e.time < time);
    this.add({ kind: cut && cut.kind !== "set" ? cut.kind : "set", value: held, time });
  }
  private add(e: Event): void {
    this.events.push(e);
    this.events.sort((a, b) => a.time - b.time);
  }
  /** The value at `t`, following the scheduled sets and ramps (exponential ones treated as straight lines). */
  at(t: number): number {
    let v = this.base;
    let from = 0;
    for (const e of this.events) {
      if (e.time <= t) {
        v = e.value;
        from = e.time;
        continue;
      }
      if (e.kind === "set") break;
      return v + ((e.value - v) * (t - from)) / (e.time - from);
    }
    return v;
  }
}

class FakeNode {
  outputs: unknown[] = [];
  disconnected = false;
  constructor(public kind: string) {}
  connect(dest: unknown): unknown {
    this.outputs.push(dest);
    return dest;
  }
  disconnect(): void {
    this.disconnected = true;
    this.outputs = [];
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1);
  constructor() {
    super("gain");
  }
}

class FakeOsc extends FakeNode {
  type = "sine";
  frequency = new FakeParam(440);
  detune = new FakeParam(0);
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  constructor() {
    super("osc");
  }
  start(t = 0): void {
    this.startedAt = t;
  }
  stop(t = 0): void {
    this.stoppedAt = t;
  }
}

class FakeContext {
  currentTime = 0;
  state = "suspended";
  destination = new FakeNode("destination");
  gains: FakeGain[] = [];
  oscillators: FakeOsc[] = [];
  resumes = 0;
  suspends = 0;
  closes = 0;
  createGain(): FakeGain {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createOscillator(): FakeOsc {
    const o = new FakeOsc();
    this.oscillators.push(o);
    return o;
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode("filter"), { type: "", frequency: new FakeParam(350), Q: new FakeParam(1) });
  }
  createDelay() {
    return Object.assign(new FakeNode("delay"), { delayTime: new FakeParam(0) });
  }
  async resume(): Promise<void> {
    this.resumes += 1;
    this.state = "running";
  }
  async suspend(): Promise<void> {
    this.suspends += 1;
    this.state = "suspended";
  }
  async close(): Promise<void> {
    this.closes += 1;
    this.state = "closed";
  }
}

class FakePage implements EventTargetLike {
  listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, fn: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)?.add(fn);
  }
  removeEventListener(type: string, fn: () => void): void {
    this.listeners.get(type)?.delete(fn);
  }
  count(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
  fire(type: string): void {
    [...(this.listeners.get(type) ?? [])].forEach((fn) => fn());
  }
}

interface Rig {
  music: Music;
  ctx: () => FakeContext;
  contexts: FakeContext[];
  page: FakePage;
  activated: { value: boolean };
}

function rig(options: { activated?: boolean; random?: () => number } = {}): Rig {
  const contexts: FakeContext[] = [];
  const page = new FakePage();
  const activated = { value: options.activated ?? true };
  const deps: MusicDeps = {
    createContext: () => {
      const c = new FakeContext();
      contexts.push(c);
      return c as unknown as AudioContextLike;
    },
    random: options.random ?? (() => 0.5),
    hasUserActivation: () => activated.value,
    page,
  };
  return { music: createMusic(deps), ctx: () => contexts[contexts.length - 1], contexts, page, activated };
}

/** The gain nodes of the sound path, found by how they are wired: fade → level → duck → speakers. */
function chain(c: FakeContext): { fade: FakeGain; level: FakeGain; duck: FakeGain } {
  const duck = c.gains.find((g) => g.outputs.includes(c.destination)) as FakeGain;
  const level = c.gains.find((g) => g.outputs.includes(duck)) as FakeGain;
  const fade = c.gains.find((g) => g.outputs.includes(level)) as FakeGain;
  return { fade, level, duck };
}

/** The biggest jump between two samples 1 ms apart: a click is a sudden jump. */
function biggestJump(p: FakeParam, from: number, to: number): number {
  let max = 0;
  let prev = p.at(from);
  for (let t = from + 0.001; t <= to; t += 0.001) {
    const v = p.at(t);
    max = Math.max(max, Math.abs(v - prev));
    prev = v;
  }
  return max;
}

/** Moves the audio clock and the page timers forward together. */
function advance(r: Rig, seconds: number): void {
  for (const c of r.contexts) if (c.state === "running") c.currentTime += seconds;
  vi.advanceTimersByTime(seconds * 1000);
}

const playingOscillators = (c: FakeContext) =>
  c.oscillators.filter((o) => o.startedAt !== null && o.stoppedAt === null && o.frequency.value > 1);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useMusicPlayer(null);
});

// ---- Pure helpers ----

describe("helpers", () => {
  it("turns MIDI notes into pitches", () => {
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(midiToHz(57)).toBeCloseTo(220);
  });

  it("maps the slider to a gain that grows evenly to the ear and never goes past the cap", () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(1)).toBe(s.maxGain);
    expect(volumeToGain(0.5)).toBeCloseTo(s.maxGain / 4);
    expect(volumeToGain(7)).toBe(s.maxGain);
    expect(volumeToGain(-1)).toBe(0);
  });

  it("usually moves to the next chord in order, sometimes elsewhere, never the same chord twice", () => {
    expect(nextChordIndex(4, -1, () => 0.9)).toBe(0);
    expect(nextChordIndex(4, 3, () => 0.1)).toBe(0);
    for (let previous = 0; previous < 4; previous++) {
      for (const r of [0.71, 0.8, 0.95, 0.99]) {
        expect(nextChordIndex(4, previous, () => r)).not.toBe(previous);
      }
    }
  });

  it("varies a chord's voicing but always keeps its lowest note", () => {
    const chord = [50, 57, 61, 64, 66];
    expect(voiceChord(chord, () => 0.99)).toEqual(chord);
    const varied = voiceChord(chord, () => 0);
    expect(varied[0]).toBe(50);
    expect(varied).toHaveLength(4);
    expect(varied[varied.length - 1]).toBe(66 + 12);
  });

  it("has two or three moods, each with a few chords and no beats", () => {
    const names = Object.keys(moods);
    expect(names.length).toBeGreaterThanOrEqual(2);
    expect(names.length).toBeLessThanOrEqual(3);
    for (const recipe of Object.values(moods)) {
      expect(recipe.chords.length).toBeGreaterThanOrEqual(3);
      expect(recipe.chordSeconds[0]).toBeGreaterThanOrEqual(6);
    }
  });
});

// ---- Start, stop and fades ----

describe("start and stop", () => {
  it("starts with a fade in of about a second from silence", () => {
    const r = rig();
    r.music.start();
    expect(r.music.state()).toBe("playing");
    const c = r.ctx();
    expect(c.resumes).toBe(1);
    const { fade } = chain(c);
    expect(fade.gain.at(0)).toBe(0);
    expect(fade.gain.at(s.fadeSeconds / 2)).toBeCloseTo(0.5);
    expect(fade.gain.at(s.fadeSeconds)).toBe(1);
    expect(playingOscillators(c).length).toBeGreaterThan(0);
  });

  it("stop fades out over about a second, then stops every voice and lets the audio sleep", () => {
    const r = rig();
    r.music.start();
    advance(r, 5);
    const c = r.ctx();
    const { fade } = chain(c);
    r.music.stop();
    expect(r.music.state()).toBe("stopping");
    expect(fade.gain.at(5)).toBe(1);
    expect(fade.gain.at(5 + s.fadeSeconds / 2)).toBeCloseTo(0.5);
    expect(fade.gain.at(5 + s.fadeSeconds)).toBe(0);
    expect(playingOscillators(c).length).toBeGreaterThan(0);
    advance(r, s.fadeSeconds + 0.2);
    expect(r.music.state()).toBe("off");
    expect(playingOscillators(c)).toHaveLength(0);
    expect(c.suspends).toBe(1);
  });

  it("never clicks: start, stop half way, start again and stop are all smooth", () => {
    const r = rig();
    r.music.start();
    advance(r, 3);
    r.music.stop();
    advance(r, 0.4);
    r.music.start(); // turns round from where the fade has got to
    expect(r.music.state()).toBe("playing");
    advance(r, 3);
    r.music.stop();
    const { fade } = chain(r.ctx());
    // A one-second fade moves at most 0.001 per millisecond; a click would be a jump of up to 1.
    expect(biggestJump(fade.gain, 0, 10)).toBeLessThan(0.0015);
  });

  it("starting again during the fade out keeps the same chords going instead of restarting", () => {
    const r = rig();
    r.music.start();
    advance(r, 2);
    const before = r.ctx().oscillators.length;
    r.music.stop();
    advance(r, 0.5);
    r.music.start();
    expect(r.ctx().oscillators.length).toBe(before);
    advance(r, 1);
    expect(r.music.state()).toBe("playing");
  });

  it("can start again after it has gone quiet, reusing the same audio", () => {
    const r = rig();
    r.music.start();
    advance(r, 2);
    r.music.stop();
    advance(r, 2);
    r.music.start();
    expect(r.contexts).toHaveLength(1);
    expect(r.ctx().resumes).toBe(2);
    expect(r.music.state()).toBe("playing");
    expect(playingOscillators(r.ctx()).length).toBeGreaterThan(0);
  });

  it("keeps changing chords slowly, crossfading so there is never a gap", () => {
    const r = rig();
    r.music.start();
    const c = r.ctx();
    const firstChord = playingOscillators(c);
    advance(r, moods.calm.chordSeconds[1] + 0.1);
    const secondChord = playingOscillators(c).filter((o) => !firstChord.includes(o));
    expect(secondChord.length).toBeGreaterThan(0);
    // The old chord is still sounding while it fades, and stops only once it has faded out.
    for (const o of firstChord) expect(o.stoppedAt).toBeGreaterThan(c.currentTime + s.chordReleaseSeconds - 0.5);
  });

  it("does nothing, and does not fail, when the browser has no Web Audio", () => {
    const music = createMusic({ createContext: () => null, random: () => 0.5, hasUserActivation: () => true, page: null });
    music.start();
    expect(music.state()).toBe("off");
    music.stop();
    music.setVolume(0.3);
    music.duck(100)();
  });

  it("tells listeners when its state changes", () => {
    const r = rig();
    const seen: string[] = [];
    r.music.onState((state) => seen.push(state));
    r.music.start();
    r.music.stop();
    advance(r, 2);
    expect(seen).toEqual(["playing", "stopping", "off"]);
  });
});

// ---- The click-or-key rule ----

describe("waiting for a click or key", () => {
  it("does not try to play before the page has had a click or key; it waits and starts on the first one", () => {
    const r = rig({ activated: false });
    r.music.start();
    expect(r.music.state()).toBe("waiting");
    expect(r.contexts).toHaveLength(0);
    expect(r.page.count("pointerdown")).toBe(1);
    expect(r.page.count("keydown")).toBe(1);

    r.activated.value = true;
    r.page.fire("keydown");
    expect(r.music.state()).toBe("playing");
    expect(r.ctx().resumes).toBe(1);
    expect(r.page.count("pointerdown")).toBe(0);
    expect(r.page.count("keydown")).toBe(0);
  });

  it("stop while waiting cancels the wait, so a later click does not start it", () => {
    const r = rig({ activated: false });
    r.music.start();
    r.music.stop();
    expect(r.music.state()).toBe("off");
    expect(r.page.count("pointerdown")).toBe(0);
    r.page.fire("pointerdown");
    expect(r.contexts).toHaveLength(0);
  });

  it("remembers a mood chosen while waiting", () => {
    const r = rig({ activated: false });
    r.music.start("focus");
    r.music.start("warm");
    r.page.fire("pointerdown");
    expect(r.music.mood()).toBe("warm");
    expect(playingOscillators(r.ctx())[0].type).toBe(moods.warm.wave);
  });
});

// ---- Volume, mood and duck ----

describe("volume", () => {
  it("follows a new volume quickly and smoothly", () => {
    const r = rig();
    r.music.start();
    advance(r, 2);
    const { level } = chain(r.ctx());
    expect(level.gain.at(2)).toBeCloseTo(volumeToGain(s.defaultVolume));
    r.music.setVolume(1);
    expect(level.gain.at(2)).toBeCloseTo(volumeToGain(s.defaultVolume));
    expect(level.gain.at(2 + s.volumeRampSeconds)).toBeCloseTo(volumeToGain(1));
    expect(biggestJump(level.gain, 0, 3)).toBeLessThan(0.01);
  });

  it("remembers a volume set before starting", () => {
    const r = rig();
    r.music.setVolume(0.2);
    r.music.start();
    expect(chain(r.ctx()).level.gain.value).toBeCloseTo(volumeToGain(0.2));
    expect(r.music.volume()).toBe(0.2);
  });

  it("clamps the volume to 0..1", () => {
    const r = rig();
    r.music.setVolume(3);
    expect(r.music.volume()).toBe(1);
    r.music.setVolume(-2);
    expect(r.music.volume()).toBe(0);
  });
});

describe("mood", () => {
  it("starts in the mood asked for", () => {
    const r = rig();
    r.music.start("warm");
    expect(r.music.mood()).toBe("warm");
    const notes = playingOscillators(r.ctx()).map((o) => Math.round(o.frequency.value));
    expect(notes).toContain(Math.round(midiToHz(moods.warm.chords[0][0])));
  });

  it("drifts into a new mood while playing: the new chord swells in, the old one fades out", () => {
    const r = rig();
    r.music.start("calm");
    advance(r, 2);
    const c = r.ctx();
    const calmVoices = playingOscillators(c);
    r.music.setMood("focus");
    expect(r.music.mood()).toBe("focus");
    expect(r.music.state()).toBe("playing");
    const focusVoices = playingOscillators(c).filter((o) => !calmVoices.includes(o));
    expect(focusVoices.length).toBeGreaterThan(0);
    expect(Math.round(focusVoices[0].frequency.value)).toBe(Math.round(midiToHz(moods.focus.chords[0][0])));
    for (const o of calmVoices) expect(o.stoppedAt).toBeCloseTo(2 + s.chordReleaseSeconds + 0.05);
    // No fade out of the whole music: it keeps playing through the change.
    expect(chain(c).fade.gain.at(4)).toBe(1);
  });

  it("start with another mood while playing changes mood without restarting", () => {
    const r = rig();
    r.music.start("calm");
    advance(r, 2);
    r.music.start("warm");
    expect(r.music.mood()).toBe("warm");
    expect(chain(r.ctx()).fade.gain.at(3)).toBe(1);
  });

  it("ignores a mood it does not know", () => {
    const r = rig();
    r.music.setMood("disco" as never);
    expect(r.music.mood()).toBe(s.defaultMood);
  });
});

describe("duck", () => {
  it("lowers the music quickly and brings it back gently when released", () => {
    const r = rig();
    r.music.start();
    advance(r, 2);
    const { duck } = chain(r.ctx());
    const release = r.music.duck();
    expect(duck.gain.at(2 + s.duckDownSeconds)).toBeCloseTo(s.duckLevel);
    advance(r, 1);
    release();
    expect(duck.gain.at(3 + s.duckUpSeconds)).toBeCloseTo(1);
    expect(biggestJump(duck.gain, 0, 5)).toBeLessThan(0.01);
  });

  it("comes back by itself after the hold time", () => {
    const r = rig();
    r.music.start();
    advance(r, 1);
    const { duck } = chain(r.ctx());
    r.music.duck(1500);
    advance(r, 1.5);
    expect(duck.gain.at(2.5 + s.duckUpSeconds)).toBeCloseTo(1);
  });

  it("overlapping ducks: the music comes back only when the last one is released", () => {
    const r = rig();
    r.music.start();
    advance(r, 1);
    const { duck } = chain(r.ctx());
    const a = r.music.duck();
    const b = r.music.duck();
    a();
    a(); // releasing twice counts once
    advance(r, 1);
    expect(duck.gain.at(2)).toBeCloseTo(s.duckLevel);
    b();
    expect(duck.gain.at(2 + s.duckUpSeconds)).toBeCloseTo(1);
  });

  it("a duck held while starting starts ducked", () => {
    const r = rig();
    r.music.duck();
    r.music.start();
    expect(chain(r.ctx()).duck.gain.value).toBe(s.duckLevel);
  });
});

// ---- Leaving the page ----

describe("leaving the page", () => {
  it("stops at once and lets go of the audio when the tab closes", () => {
    const r = rig();
    r.music.start();
    advance(r, 2);
    expect(r.page.count("pagehide")).toBe(1);
    r.page.fire("pagehide");
    expect(r.music.state()).toBe("off");
    expect(r.ctx().closes).toBe(1);
    expect(playingOscillators(r.ctx())).toHaveLength(0);
    expect(r.page.count("pagehide")).toBe(0);
    // It can be started again (for example after the browser restores the page) with fresh audio.
    r.music.start();
    expect(r.contexts).toHaveLength(2);
    expect(r.music.state()).toBe("playing");
  });
});

// ---- Saved settings ----

function stubStorage(initial: Record<string, unknown> = {}): Record<string, unknown> {
  const data: Record<string, unknown> = { ...initial };
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(data, items),
        remove: async (key: string) => void delete data[key],
      },
    },
  });
  return data;
}

describe("saved settings", () => {
  it("are off, calm and half volume by default", async () => {
    stubStorage();
    expect(await loadMusicPrefs()).toEqual({ on: false, mood: "calm", volume: 0.5 });
  });

  it("save the parts given and keep the rest, under one key", async () => {
    const data = stubStorage();
    await saveMusicPrefs({ on: true });
    await saveMusicPrefs({ mood: "focus" });
    expect(data[s.storageKey]).toEqual({ on: true, mood: "focus", volume: 0.5 });
    expect(await loadMusicPrefs()).toEqual({ on: true, mood: "focus", volume: 0.5 });
  });

  it("replace anything odd with the default", () => {
    expect(cleanMusicPrefs({ on: "yes", mood: "disco", volume: 9 })).toEqual({ on: false, mood: "calm", volume: 1 });
    expect(cleanMusicPrefs(null)).toEqual({ on: false, mood: "calm", volume: 0.5 });
    expect(cleanMusicPrefs({ volume: Number.NaN }).volume).toBe(0.5);
  });

  it("fall back to the defaults when storage fails", async () => {
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("quota")) } } });
    expect(await loadMusicPrefs()).toEqual({ on: false, mood: "calm", volume: 0.5 });
  });

  it("applySavedMusic starts the saved mood at the saved volume when it is on", async () => {
    stubStorage({ [s.storageKey]: { on: true, mood: "warm", volume: 0.8 } });
    const r = rig();
    useMusicPlayer(r.music);
    const prefs = await applySavedMusic();
    expect(prefs.on).toBe(true);
    expect(r.music.state()).toBe("playing");
    expect(r.music.mood()).toBe("warm");
    expect(r.music.volume()).toBe(0.8);
  });

  it("applySavedMusic stays silent when it is off (the default)", async () => {
    stubStorage();
    const r = rig();
    useMusicPlayer(r.music);
    await applySavedMusic();
    expect(r.music.state()).toBe("off");
    expect(r.contexts).toHaveLength(0);
  });

  it("applySavedMusic on a page with no click yet waits for one", async () => {
    stubStorage({ [s.storageKey]: { on: true, mood: "calm", volume: 0.5 } });
    const r = rig({ activated: false });
    useMusicPlayer(r.music);
    await applySavedMusic();
    expect(r.music.state()).toBe("waiting");
  });

  it("setAndSaveMusic changes the sound at once and remembers it", async () => {
    const data = stubStorage();
    const r = rig();
    useMusicPlayer(r.music);
    await setAndSaveMusic({ on: true, volume: 0.3 });
    expect(r.music.state()).toBe("playing");
    expect(r.music.volume()).toBe(0.3);
    expect(data[s.storageKey]).toEqual({ on: true, mood: "calm", volume: 0.3 });
    await setAndSaveMusic({ on: false });
    expect(r.music.state()).toBe("stopping");
    expect(data[s.storageKey]).toEqual({ on: false, mood: "calm", volume: 0.3 });
  });
});
