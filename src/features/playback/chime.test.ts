import { afterEach, describe, expect, it } from "vitest";
import { chime, resetChime, type ChimeAudio } from "./chime";
import { chimeSettings } from "./content";

/** A fake audio context that records what would be played; nothing reaches the speakers. */
function fakeAudio() {
  const notes: { frequency: number; peak: number; seconds: number }[] = [];
  let peak = 0;
  const ctx: ChimeAudio = {
    currentTime: 10,
    state: "running",
    destination: {},
    resume: async () => {},
    createOscillator: () => {
      const osc = { type: "", frequency: { value: 0 }, connect: (n: unknown) => n, start: () => {}, stop: (at: number) => void notes.push({ frequency: osc.frequency.value, peak, seconds: at - 10 }) };
      return osc;
    },
    createGain: () => ({
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: (v: number) => void (peak = Math.max(peak, v)) },
      connect: (n: unknown) => n,
    }),
  };
  return { ctx, notes };
}

afterEach(() => resetChime());

describe("chime", () => {
  it("is one short, soft note at a fixed level", () => {
    const { ctx, notes } = fakeAudio();
    chime(() => ctx);
    expect(notes).toHaveLength(1);
    expect(notes[0].frequency).toBe(chimeSettings.frequency);
    expect(notes[0].peak).toBe(chimeSettings.volume);
    expect(chimeSettings.volume).toBeLessThanOrEqual(0.15);
    expect(notes[0].seconds).toBeLessThan(1);
  });

  it("is quiet, never broken, when there is no audio", () => {
    expect(() => chime(() => null)).not.toThrow();
    resetChime();
    expect(() =>
      chime(() => {
        throw new Error("no audio");
      }),
    ).not.toThrow();
  });
});
