// The calendar feed's rules, kept apart from the storage so they can be tested (feed.js uses them). Plain JS:
// this folder is deployed to Vercel as it is, next to the phone play page. Vercel does not turn files that start
// with "_" into functions.

export const feedRules = {
  /** The secret the extension made: 32 to 64 URL-safe characters. Only its hash is ever used as a name. */
  keyPattern: /^[A-Za-z0-9_-]{32,64}$/,
  /** A feed id: the first 32 hex characters of the key's SHA-256. */
  idPattern: /^[a-f0-9]{32}$/,
  /** Largest calendar file accepted (bytes): about 8 weeks of workouts is far below this. */
  maxBytes: 256 * 1024,
  /** How long calendars and the CDN may keep a copy (seconds). */
  cacheSeconds: 300,
};

/** The feed id for a key: hex SHA-256, first 32 characters. Uses Web Crypto (Node 18+ and browsers). */
export async function feedIdOf(key) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Where a feed is kept in the store. */
export const feedPath = (id) => `feeds/${id}.ics`;

/** Where the last calendar fetch of a feed is noted ({ at, by }), so the extension can tell the feed really was added. */
export const seenPath = (id) => `seen/${id}.json`;

/**
 * Which calendar app fetched the feed, from its User-Agent, or null for a web browser (someone opening the link, or
 * Google's "add calendar" page itself). Google's fetcher is "Google-Calendar-Importer"; Apple's are dataaccessd (iPhone)
 * and CalendarAgent (Mac). Any other non-browser client counts as "calendar".
 */
export function calendarClient(userAgent) {
  const ua = String(userAgent ?? "");
  if (/google/i.test(ua) && !/^Mozilla\//.test(ua)) return "google";
  if (/dataaccessd|CalendarAgent|iCal/i.test(ua)) return "apple";
  if (!ua || /^Mozilla\//.test(ua)) return null;
  return "calendar";
}

/** Checks a save request's body. Returns { key, ics } or { problem }. */
export function readSave(body) {
  if (!body || typeof body !== "object") return { problem: "body is not JSON" };
  const { key, ics } = body;
  if (typeof key !== "string" || !feedRules.keyPattern.test(key)) return { problem: "bad key" };
  if (typeof ics !== "string") return { problem: "no calendar" };
  if (new TextEncoder().encode(ics).length > feedRules.maxBytes) return { problem: "calendar too large" };
  const text = ics.trim();
  if (!text.startsWith("BEGIN:VCALENDAR") || !text.endsWith("END:VCALENDAR")) return { problem: "not a calendar" };
  return { key, ics };
}

/** Headers that let the extension's page call this from its own origin. The key is the only credential. */
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};
