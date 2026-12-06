// Which kind of music plays for a video: Calm for yoga, stretching, meditation, breathing and relaxing; Chill for
// pilates, barre, mobility and strength; Upbeat for everything else. The person's own choice ("Calm · Chill · Upbeat"
// under the switch) wins, per video.
import { type MusicKind, trackSettings as s } from "./content";

const calmPattern = new RegExp(`\\b(${s.calmWords.join("|")})`, "i");
const chillPattern = new RegExp(`\\b(${s.chillWords.join("|")})`, "i");

/** Calm when the title or description names a calm practice, Chill for pilates / strength, Upbeat otherwise. Pure. */
export function pickKind(...texts: (string | undefined)[]): MusicKind {
  if (texts.some((text) => text && calmPattern.test(text))) return "calm";
  if (texts.some((text) => text && chillPattern.test(text))) return "chill";
  return "upbeat";
}

export const isKind = (value: unknown): value is MusicKind => value === "calm" || value === "chill" || value === "upbeat";

type Overrides = Record<string, MusicKind>;

async function loadOverrides(): Promise<Overrides> {
  try {
    const stored = (await chrome.storage.local.get(s.kindKey))?.[s.kindKey];
    if (!stored || typeof stored !== "object") return {};
    const out: Overrides = {};
    for (const [id, kind] of Object.entries(stored as Record<string, unknown>)) if (isKind(kind)) out[id] = kind;
    return out;
  } catch {
    return {};
  }
}

/** The person's choice for this video, or null when they never picked one. */
export async function loadKindOverride(videoId: string): Promise<MusicKind | null> {
  return (await loadOverrides())[videoId] ?? null;
}

/** Remembers the person's choice for this video (newest last; the oldest beyond the cap are dropped). */
export async function saveKindOverride(videoId: string, kind: MusicKind): Promise<void> {
  const all = await loadOverrides();
  delete all[videoId];
  all[videoId] = kind;
  const ids = Object.keys(all);
  for (const id of ids.slice(0, Math.max(0, ids.length - s.maxKindOverrides))) delete all[id];
  await chrome.storage.local.set({ [s.kindKey]: all });
}

/** The video's description as YouTube's page shows it, only when the page is on this video. Best effort. */
export function pageDescription(videoId: string): string {
  try {
    const watch = document.querySelector("ytd-watch-flexy");
    if (watch?.getAttribute("video-id") !== videoId) return "";
    return document.querySelector("ytd-watch-metadata #description")?.textContent ?? "";
  } catch {
    return "";
  }
}
