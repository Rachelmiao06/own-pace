// The FlowQ calendar feed on our small Vercel site (web/api/feed.js): one subscribe link per browser that Google or
// Apple Calendar keeps fetching (2026-12-05, Rachel chose "one subscribe link"). This file is the only place that
// talks to it.
//
// The browser makes a random secret (the key) once and keeps it in chrome.storage.local. The feed's public name is
// a hash of the key, so the subscribe link cannot be used to change the calendar. No account, no permission: the
// site answers with CORS headers, so the extension's pages and service worker may call it.

export const feedSettings = {
  /** FlowQ's own domain since 2026-12-05 (the old unrush-play.vercel.app address still serves the same site). */
  base: "https://fitq.app",
  /** Where this browser keeps its key and whether the calendar is on. */
  storageKey: "fitq.feed",
  name: "FlowQ",
  description: "Your FlowQ workouts. Each one opens your saved version on your phone.",
};

export interface FeedState {
  key: string;
  on: boolean;
  /** A fingerprint of the last calendar sent, so an unchanged plan is not sent again. */
  last?: string;
  /** "HH:MM" for workouts with no time of their own; none (or "") keeps them all-day events. */
  time?: string;
  /** The first time a calendar app fetched the feed (the address was fetched; not proof it shows in the app). */
  seen?: FeedSeen;
  /** The calendar app chosen in the Calendar sync panel. */
  app?: CalendarApp;
}

export type CalendarApp = "google" | "apple" | "outlook";
export const calendarApps: CalendarApp[] = ["google", "apple", "outlook"];

/** A calendar app's fetch of the feed, as the site noted it. */
export interface FeedSeen {
  at: string;
  /** "google", "apple" or "calendar". */
  by: string;
}

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

/** This browser's feed, or null when the calendar was never turned on (or storage is unavailable). */
export async function loadFeed(): Promise<FeedState | null> {
  try {
    const stored = (await chrome.storage.local.get(feedSettings.storageKey))[feedSettings.storageKey] as Partial<FeedState> | undefined;
    if (!stored || typeof stored.key !== "string" || !/^[A-Za-z0-9_-]{32,64}$/.test(stored.key)) return null;
    const seen = stored.seen && typeof stored.seen.at === "string" ? { at: stored.seen.at, by: String(stored.seen.by ?? "calendar") } : undefined;
    return {
      key: stored.key,
      on: stored.on === true,
      ...(typeof stored.last === "string" ? { last: stored.last } : {}),
      ...(typeof stored.time === "string" && (stored.time === "" || timePattern.test(stored.time)) ? { time: stored.time } : {}),
      ...(seen ? { seen } : {}),
      ...(calendarApps.includes(stored.app as CalendarApp) ? { app: stored.app } : {}),
    };
  } catch {
    return null;
  }
}

export async function saveFeed(state: FeedState | null): Promise<void> {
  if (state) await chrome.storage.local.set({ [feedSettings.storageKey]: state });
  else await chrome.storage.local.remove(feedSettings.storageKey);
}

/** A new random key: 32 bytes as URL-safe base64 (43 characters). */
export function newFeedKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The feed's public id: the first 32 hex characters of the key's SHA-256 (the same as the server's). */
export async function feedIdOf(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/**
 * The feed's addresses: the plain link (what people paste), the webcal:// one (opens Calendar on a Mac), Google
 * Calendar's "add this calendar" page, and Outlook on the web's "subscribe from web" page (personal accounts).
 */
export function feedUrls(id: string): { https: string; webcal: string; google: string; outlook: string } {
  const https = `${feedSettings.base}/feed/${id}.ics`;
  const webcal = https.replace(/^https:/, "webcal:");
  return {
    https,
    webcal,
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent(feedSettings.name)}`,
  };
}

/** Whether a calendar app has fetched the feed yet (null when not, or when the site cannot be reached). */
export async function feedStatus(id: string): Promise<FeedSeen | null> {
  try {
    const res = await fetch(`${feedSettings.base}/api/feed?id=${id}&status=1`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { seen?: Partial<FeedSeen> | null };
    return body.seen && typeof body.seen.at === "string" ? { at: body.seen.at, by: String(body.seen.by ?? "calendar") } : null;
  } catch {
    return null;
  }
}

/** Sends the whole calendar. True when the site kept it. */
export async function pushFeed(key: string, ics: string): Promise<boolean> {
  try {
    const res = await fetch(`${feedSettings.base}/api/feed`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, ics }) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Deletes the calendar on the site (turning it off). Best effort. */
export async function deleteFeed(key: string): Promise<void> {
  await fetch(`${feedSettings.base}/api/feed`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) }).catch(() => undefined);
}

/** A short fingerprint of a calendar file without its DTSTAMP lines (they change on every build). */
export async function feedFingerprint(ics: string): Promise<string> {
  const stable = ics.replace(/^DTSTAMP:.*\r\n/gm, "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
