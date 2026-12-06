import { afterEach, describe, expect, it, vi } from "vitest";
import { trackSettings } from "./content";
import { loadKindOverride, pickKind, saveKindOverride } from "./kind";

describe("which kind of music plays", () => {
  it("Calm for yoga, stretching, meditation, breathing and relaxing", () => {
    for (const title of [
      "20 Min Morning Yoga Flow",
      "Full Body Stretching Routine",
      "10 minute guided Meditation",
      "Breathwork for calm",
      "Relaxing evening wind down",
      "Yoga for strength",
    ]) {
      expect(pickKind(title)).toBe("calm");
    }
  });

  it("Chill for pilates, barre, mobility and strength", () => {
    for (const title of [
      "PILATES for beginners",
      "30 Min Standing Pilates x Strength Workout Full Body with weights | Low Impact",
      "Hip Mobility Routine",
      "Full body strength",
      "Barre sculpt at home",
      "Low impact dumbbell workout",
    ]) {
      expect(pickKind(title)).toBe("chill");
    }
  });

  it("Upbeat for everything else", () => {
    for (const title of ["30 Min HIIT Cardio", "Dance workout party", "10 min abs", ""]) {
      expect(pickKind(title)).toBe("upbeat");
    }
    expect(pickKind(undefined)).toBe("upbeat");
  });

  it("reads the description too, and matches word starts only", () => {
    expect(pickKind("Morning routine", "A gentle yoga practice for every body")).toBe("calm");
    expect(pickKind("Thestretcher 3000 review")).toBe("upbeat");
  });

  it("each kind has its three tracks in public/music/", () => {
    expect(trackSettings.kinds.calm.tracks).toEqual([
      "music/calm-kitsune.ogg",
      "music/calm-tanuki.ogg",
      "music/calm-kodama.ogg",
    ]);
    expect(trackSettings.kinds.chill.tracks).toEqual([
      "music/chill-bubbles.ogg",
      "music/chill-tranquil-mindscape.ogg",
      "music/chill-roof-tops.ogg",
    ]);
    expect(trackSettings.kinds.upbeat.tracks).toEqual([
      "music/upbeat-happy-dance.ogg",
      "music/upbeat-funky-pop.ogg",
      "music/upbeat-back-in-the-80s.ogg",
    ]);
    expect(Object.keys(trackSettings.kinds)).toEqual(["calm", "chill", "upbeat"]);
  });
});

describe("the person's choice per video", () => {
  afterEach(() => vi.unstubAllGlobals());
  function stub(data: Record<string, unknown> = {}) {
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: data[key] }),
          set: async (patch: Record<string, unknown>) => Object.assign(data, patch),
        },
      },
    });
    return data;
  }

  it("is remembered per video and wins over the guess", async () => {
    stub();
    expect(await loadKindOverride("v1")).toBeNull();
    await saveKindOverride("v1", "calm");
    await saveKindOverride("v2", "upbeat");
    expect(await loadKindOverride("v1")).toBe("calm");
    expect(await loadKindOverride("v2")).toBe("upbeat");
  });

  it("keeps only the newest videos, and ignores odd saved values", async () => {
    const data = stub({ [trackSettings.kindKey]: { bad: "jazz" } });
    expect(await loadKindOverride("bad")).toBeNull();
    for (let i = 0; i < trackSettings.maxKindOverrides + 5; i++) await saveKindOverride(`v${i}`, "calm");
    const kept = Object.keys(data[trackSettings.kindKey] as object);
    expect(kept).toHaveLength(trackSettings.maxKindOverrides);
    expect(kept).not.toContain("v0");
  });

  it("falls back to no choice when storage fails", async () => {
    vi.stubGlobal("chrome", { storage: { local: { get: async () => Promise.reject(new Error("x")) } } });
    expect(await loadKindOverride("v1")).toBeNull();
  });
});
