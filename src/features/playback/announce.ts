// Tells the user the video is waiting for them: a soft chime, then a short line read aloud.
// It plays when a hold starts (the video is silent then), never over the teacher's voice.
// Both parts are optional extras, so every failure here is swallowed on purpose.
import type { Move } from "../../shared/types";
import { announceSettings as s, announceText } from "./content";

let audio: AudioContext | null = null;
let speakTimer: ReturnType<typeof setTimeout> | undefined;

function chime(): void {
  try {
    const Ctx = globalThis.AudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    // Chrome keeps audio asleep until the user has interacted with the page.
    if (audio.state === "suspended") void audio.resume().catch(() => {});

    const now = audio.currentTime;
    s.chimeNotes.forEach((frequency, i) => {
      const ctx = audio as AudioContext;
      const start = now + i * s.chimeGapSeconds;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      // Quick fade in, long fade out: a bell shape with no click at either end.
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(s.chimeVolume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + s.chimeNoteSeconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + s.chimeNoteSeconds + 0.05);
    });
  } catch {
    // No sound is fine.
  }
}

function speak(text: string): void {
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined" || !text.trim()) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = s.speechRate;
    utterance.pitch = s.speechPitch;
    utterance.volume = s.speechVolume;
    synth.speak(utterance);
  } catch {
    // No voice is fine.
  }
}

/** What is said when the hold at the end of move `index` starts. Pure. */
export function holdSpeech(moves: Move[], index: number): string {
  const next = moves[index + 1];
  return next ? announceText.holdThenNext(next.name) : announceText.hold;
}

export function announce(text: string): void {
  // If holds come quickly, only the newest line is spoken.
  clearTimeout(speakTimer);
  try {
    globalThis.speechSynthesis?.cancel();
  } catch {
    // Ignore.
  }
  chime();
  // A fixed wait, not the chime's "ended" event: if audio is blocked that event never comes.
  speakTimer = setTimeout(() => speak(text), s.speakDelayMs);
}

/** Stops anything waiting to be spoken or being spoken now (for example when the cue is muted). */
export function hush(): void {
  clearTimeout(speakTimer);
  speakTimer = undefined;
  try {
    globalThis.speechSynthesis?.cancel();
  } catch {
    // Ignore.
  }
}
