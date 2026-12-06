// The FlowQ cut server: the extension asks it to have Gemini watch one piece of a YouTube video, so nobody needs a
// key of their own. Rachel's Gemini key lives only in this server's settings (GEMINI_API_KEY on Vercel); it is never
// sent to the extension and never logged.
//
// It is a narrow proxy for Google's Interactions endpoint (the same body the extension builds in src/lib/gemini.ts):
// - only one public YouTube video piece plus one short text, with an allowed model; anything else is refused (400),
//   so the server cannot be used as a free general-purpose Gemini;
// - each answer is kept by video, piece, model and prompt, so the same piece is paid for once for everyone;
// - new (uncached) pieces are capped per install, per address and in total per day (429 past a cap).
//
// Everything here is pure or takes its outside world as `deps`, so it is tested without a network (core.test.ts).

export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Models the server will pay for. Matches the flash and flash-lite families the extension uses. */
const MODEL_PATTERN = /^gemini-\d+(\.\d+)?-flash(-lite)?$/;
const VIDEO_URL_PATTERN = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/;
const OFFSET_PATTERN = /^\d{1,5}s$/;
const INSTALL_PATTERN = /^[\w-]{16,64}$/;

/** Size limits for what the extension sends (characters). The real prompt is about a quarter of each. */
export const limits = { system: 20_000, text: 4_000, schema: 10_000, body: 40_000 };

export interface Settings {
  /** New pieces one install may have cut per day. A 20-minute video is about 4 pieces. */
  installDaily: number;
  /** New pieces one network address may have cut per day. */
  ipDaily: number;
  /** New pieces for everyone together per day: the cap on what Rachel can be charged (about $0.0066 a piece). */
  allDaily: number;
  /** How long a cut piece is kept (seconds). */
  keepSeconds: number;
}

export const defaultSettings: Settings = { installDaily: 40, ipDaily: 120, allDaily: 500, keepSeconds: 180 * 24 * 3600 };

/** Pages allowed to call the server from a browser: YouTube (the card) and the extension's own pages. */
export function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (origin === "https://www.youtube.com" || /^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return origin;
  return null;
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = allowedOrigin(origin);
  if (!allowed) return {};
  return {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "POST, OPTIONS",
    // x-fitq-install: the header's name before the FlowQ rename (2026-12-05), still accepted.
    "access-control-allow-headers": "content-type, x-flowq-install, x-fitq-install",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

/** A request that passed the checks: what to send to Google and what to keep it under. */
export interface Checked {
  /** The body for Google, rebuilt from the checked fields only. */
  body: Record<string, unknown>;
  videoId: string;
  /** `${start}-${end}` in seconds, or "all" for the whole video. */
  piece: string;
  model: string;
  /** What the prompt and reply format say, hashed into the cache key (a new prompt is a new cache). */
  promptText: string;
}

/** Checks the extension's body. Returns the reason as a string when it is refused. Pure. */
export function checkBody(raw: unknown): Checked | string {
  if (typeof raw !== "object" || raw === null) return "not an object";
  const b = raw as Record<string, unknown>;
  if (typeof b.model !== "string" || !MODEL_PATTERN.test(b.model)) return "model";
  if (typeof b.system_instruction !== "string" || b.system_instruction.length > limits.system) return "system";
  const format = b.response_format as Record<string, unknown> | undefined;
  if (!format || typeof format !== "object" || format.mime_type !== "application/json" || typeof format.schema !== "object") return "format";
  const schemaText = JSON.stringify(format.schema);
  if (schemaText.length > limits.schema) return "schema";
  if (!Array.isArray(b.input) || b.input.length !== 2) return "input";
  const [video, text] = b.input as Array<Record<string, unknown> | null>;
  if (!video || video.type !== "video" || typeof video.uri !== "string") return "video";
  const match = VIDEO_URL_PATTERN.exec(video.uri);
  if (!match) return "video url";
  if (!text || text.type !== "text" || typeof text.text !== "string" || text.text.length > limits.text) return "text";

  let piece = "all";
  const processing = video.processing as Record<string, unknown> | undefined;
  if (processing !== undefined) {
    const start = processing?.start_offset;
    const end = processing?.end_offset;
    if (typeof start !== "string" || typeof end !== "string" || !OFFSET_PATTERN.test(start) || !OFFSET_PATTERN.test(end)) return "offsets";
    if (parseInt(start, 10) >= parseInt(end, 10)) return "offsets";
    piece = `${parseInt(start, 10)}-${parseInt(end, 10)}`;
  }

  const videoPart: Record<string, unknown> = { type: "video", uri: video.uri, resolution: "low" };
  if (processing !== undefined) videoPart.processing = { type: "static", start_offset: processing.start_offset, end_offset: processing.end_offset };
  return {
    body: {
      model: b.model,
      input: [videoPart, { type: "text", text: text.text }],
      system_instruction: b.system_instruction,
      response_format: { type: "text", mime_type: "application/json", schema: format.schema },
      store: false,
    },
    videoId: match[1],
    piece,
    model: b.model,
    promptText: `${b.system_instruction}\n${schemaText}`,
  };
}

/** Short hex hash of a text (SHA-256, first 16 characters). */
export async function shortHash(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes).slice(0, 8), (n) => n.toString(16).padStart(2, "0")).join("");
}

/**
 * Where a piece's answer is kept. The text part (title, channel) is left out on purpose: YouTube can show a
 * translated title, and the same piece of the same video should still be found.
 */
export async function cacheKey(c: Checked): Promise<string> {
  return `fitq:piece:v1:${c.model}:${await shortHash(c.promptText)}:${c.videoId}:${c.piece}`;
}

/** The day (UTC) a cap counts in, as "2026-12-05". */
export const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

/** A reply from Google worth keeping: it has a model_output step with text. */
export function usableReply(body: unknown): boolean {
  const steps = (body as { steps?: unknown } | null)?.steps;
  if (!Array.isArray(steps)) return false;
  return steps.some((s: { type?: unknown; content?: unknown } | null) => s?.type === "model_output" && Array.isArray(s.content) && s.content.length > 0);
}

/** The outside world. */
export interface Deps {
  /** The Gemini key, or undefined when the server is not set up yet. */
  geminiKey: string | undefined;
  settings: Settings;
  now(): number;
  fetch: typeof fetch;
  store: Store | null;
}

/** The little the server needs from a key-value store (Upstash Redis on Vercel). */
export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, seconds: number): Promise<void>;
  /** Adds one and returns the new count; the count is forgotten after `seconds`. */
  count(key: string, seconds: number): Promise<number>;
}

const json = (status: number, data: unknown, headers: Record<string, string>): Response =>
  new Response(JSON.stringify(data), { status, headers: { ...headers, "content-type": "application/json", "cache-control": "no-store" } });

/** The client's network address, as Vercel passes it. */
export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/**
 * Handles one request. Statuses the extension understands (src/features/moves/gemini-cut.ts): 200 with Google's
 * reply body, 429 for any cap (the card says the limit is used up), 400 for a refused request, 5xx when Google or
 * the server failed (worth one more try).
 */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  const cors = corsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" }, cors);
  if (!deps.geminiKey || !deps.store) return json(503, { error: "not set up" }, cors);

  const text = await req.text();
  if (text.length > limits.body) return json(400, { error: "too big" }, cors);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json(400, { error: "not json" }, cors);
  }
  const checked = checkBody(raw);
  if (typeof checked === "string") return json(400, { error: checked }, cors);

  const store = deps.store;
  const key = await cacheKey(checked);
  const kept = await store.get(key).catch(() => null);
  if (kept) return new Response(kept, { status: 200, headers: { ...cors, "content-type": "application/json", "x-flowq-cache": "hit" } });

  // Caps count only pieces that cost money, and are counted before Google is asked.
  const install = req.headers.get("x-flowq-install") || req.headers.get("x-fitq-install") || "";
  if (!INSTALL_PATTERN.test(install)) return json(400, { error: "install" }, cors);
  const day = dayOf(deps.now());
  const ttl = 2 * 24 * 3600;
  const { installDaily, ipDaily, allDaily } = deps.settings;
  try {
    if ((await store.count(`fitq:cap:all:${day}`, ttl)) > allDaily) return json(429, { error: "daily cap" }, cors);
    // The address is kept only as a short hash, and the count is forgotten after two days.
    if ((await store.count(`fitq:cap:ip:${await shortHash(clientIp(req))}:${day}`, ttl)) > ipDaily) return json(429, { error: "address cap" }, cors);
    if ((await store.count(`fitq:cap:install:${install}:${day}`, ttl)) > installDaily) return json(429, { error: "install cap" }, cors);
  } catch {
    return json(503, { error: "store" }, cors);
  }

  let response: Response;
  try {
    response = await deps.fetch(GEMINI_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": deps.geminiKey },
      body: JSON.stringify(checked.body),
    });
  } catch {
    return json(502, { error: "google unreachable" }, cors);
  }
  // Google's error body is not passed on: only its status. A refused server key (401/403) is the server's problem,
  // so it goes out as 502, and the extension does not tell the user their (non-existent) key was refused.
  if (!response.ok) {
    const status = response.status === 429 ? 429 : response.status === 400 ? 400 : 502;
    return json(status, { error: "google", status: response.status }, cors);
  }
  const reply = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(reply);
  } catch {
    return json(502, { error: "google reply" }, cors);
  }
  if (usableReply(body)) await store.set(key, reply, deps.settings.keepSeconds).catch(() => undefined);
  return new Response(reply, { status: 200, headers: { ...cors, "content-type": "application/json", "x-flowq-cache": "miss" } });
}

/** A Store on Upstash Redis's REST API (what Vercel's Upstash integration sets up). */
export function upstashStore(url: string, token: string, fetchImpl: typeof fetch): Store {
  const run = async (commands: unknown[][]): Promise<unknown[]> => {
    const res = await fetchImpl(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(commands),
    });
    if (!res.ok) throw new Error(`store ${res.status}`);
    const out = (await res.json()) as Array<{ result?: unknown; error?: unknown }>;
    if (out.some((o) => o.error)) throw new Error("store command");
    return out.map((o) => o.result);
  };
  return {
    async get(key) {
      const [value] = await run([["GET", key]]);
      return typeof value === "string" ? value : null;
    },
    async set(key, value, seconds) {
      await run([["SET", key, value, "EX", seconds]]);
    },
    async count(key, seconds) {
      const [n] = await run([["INCR", key], ["EXPIRE", key, seconds, "NX"]]);
      return Number(n);
    },
  };
}

/** Reads a whole number setting, or the default when missing or unreadable. */
export function readSetting(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value !== "" && Number.isInteger(n) && n >= 0 ? n : fallback;
}

// --- Routine links (2026-12-06) ---------------------------------------------------------------------------------
// A phone link for a routine whose videos do not all fit in a QR-sized link: My Week sends the whole link's fragment
// (format 2, as src/features/play/workout.ts writes it) and gets back a short id; the phone page asks for the
// fragment by that id. What is kept: the YouTube video ids, titles, move names and times, the routine's name. No
// install id, address or anything about the person is kept with it. The id is a hash of the fragment, so the same
// routine always gets the same id, and making it again only refreshes how long it is kept.

/** A fragment the phone page can read: format 2, and only the characters its writer uses. */
const FRAGMENT_PATTERN = /^p=2&[A-Za-z0-9\-_.!~*'()%+,:&=]+$/;
const LINK_ID_PATTERN = /^[0-9a-f]{16}$/;

export const linkLimits = {
  /** Longest fragment kept (characters): `playSettings.maxLength` in the extension. */
  fragment: 6000,
  /** New links one install may make per day. */
  installDaily: 100,
  /** New links for everyone together per day. */
  allDaily: 5000,
  /** How long a link is kept after it was last made (seconds): about a year, for events planned ahead. */
  keepSeconds: 400 * 24 * 3600,
};

/** Where a link's fragment is kept. */
export const linkKey = (id: string): string => `fitq:link:v1:${id}`;

/** The link's id: the first 16 hex characters of the fragment's SHA-256. */
export const linkId = (fragment: string): Promise<string> => shortHash(`link:${fragment}`);

/**
 * POST /api/link from the extension: `{ "fragment": "p=2&n=…" }` → `{ "id": "…" }`.
 * GET /api/link?id=… from anywhere (the phone page): → `{ "fragment": "…" }`, 404 when unknown or expired.
 */
export async function handleLink(req: Request, deps: Pick<Deps, "now" | "store">): Promise<Response> {
  const origin = req.headers.get("origin");
  if (req.method === "GET") {
    const open = { "access-control-allow-origin": "*" };
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!LINK_ID_PATTERN.test(id)) return json(400, { error: "id" }, open);
    if (!deps.store) return json(503, { error: "not set up" }, open);
    const fragment = await deps.store.get(linkKey(id)).catch(() => undefined);
    if (fragment === undefined) return json(503, { error: "store" }, open);
    if (fragment === null) return json(404, { error: "unknown" }, open);
    return new Response(JSON.stringify({ fragment }), {
      status: 200,
      headers: { ...open, "content-type": "application/json", "cache-control": "public, max-age=3600" },
    });
  }
  const cors = { ...corsHeaders(origin), ...(allowedOrigin(origin) ? { "access-control-allow-methods": "GET, POST, OPTIONS" } : {}) };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" }, cors);
  // Only FlowQ's own pages make links (a browser always sends its origin with a POST like this one).
  if (!origin || !/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) return json(403, { error: "origin" }, cors);
  if (!deps.store) return json(503, { error: "not set up" }, cors);
  const text = await req.text();
  if (text.length > linkLimits.fragment + 100) return json(400, { error: "too big" }, cors);
  let fragment: unknown;
  try {
    fragment = (JSON.parse(text) as { fragment?: unknown } | null)?.fragment;
  } catch {
    return json(400, { error: "not json" }, cors);
  }
  if (typeof fragment !== "string" || fragment.length > linkLimits.fragment || !FRAGMENT_PATTERN.test(fragment)) {
    return json(400, { error: "fragment" }, cors);
  }
  const install = req.headers.get("x-flowq-install") || "";
  if (!INSTALL_PATTERN.test(install)) return json(400, { error: "install" }, cors);
  const id = await linkId(fragment);
  const store = deps.store;
  const day = dayOf(deps.now());
  const ttl = 2 * 24 * 3600;
  try {
    const known = (await store.get(linkKey(id))) !== null;
    if (!known) {
      if ((await store.count(`fitq:cap:links:${day}`, ttl)) > linkLimits.allDaily) return json(429, { error: "daily cap" }, cors);
      if ((await store.count(`fitq:cap:links:${install}:${day}`, ttl)) > linkLimits.installDaily) return json(429, { error: "install cap" }, cors);
    }
    await store.set(linkKey(id), fragment, linkLimits.keepSeconds);
  } catch {
    return json(503, { error: "store" }, cors);
  }
  return json(200, { id }, cors);
}
