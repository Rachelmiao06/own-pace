// The cue: one short, soft chime ("ding") a few seconds before the move changes, and when a hold starts. No speech:
// move names change with every video, so they cannot be recorded in a calm voice, and the browser's voice sounds
// harsh (Rachel, 2026-12-03). A fixed, modest level. Every failure is swallowed: no sound is fine.
import { chimeSettings as s } from "./content";

/** The little of Web Audio the chime uses, so a test can pass a fake and nothing reaches the speakers. */
export interface ChimeAudio {
  currentTime: number;
  state: string;
  destination: unknown;
  resume(): Promise<unknown>;
  createOscillator(): {
    type: string;
    frequency: { value: number };
    connect(node: unknown): unknown;
    start(at: number): void;
    stop(at: number): void;
  };
  createGain(): {
    gain: { setValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void };
    connect(node: unknown): unknown;
  };
}

let audio: ChimeAudio | null = null;

/** Plays the chime once. `make` gives the audio context (the real one by default; tests pass a fake). */
export function chime(make: () => ChimeAudio | null = realAudio): void {
  try {
    audio ??= make();
    const ctx = audio;
    if (!ctx) return;
    // Chrome keeps audio asleep until the user has interacted with the page.
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = s.frequency;
    // Quick fade in, long fade out: a bell shape with no click at either end.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(s.volume, start + s.attackSeconds);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + s.ringSeconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + s.ringSeconds + 0.05);
  } catch {
    // No sound is fine.
  }
}

function realAudio(): ChimeAudio | null {
  const Ctx = globalThis.AudioContext;
  return Ctx ? (new Ctx() as unknown as ChimeAudio) : null;
}

/** Forgets the audio context (tests). */
export function resetChime(): void {
  audio = null;
}
