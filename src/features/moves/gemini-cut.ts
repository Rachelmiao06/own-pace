// The AI cut with a Gemini key: Gemini watches the YouTube video itself, in 5-minute pieces sent side by side,
// and says where each part starts and what it is called. If Google refuses the video link (it is a preview
// feature on their side), one request with YouTube's own preview thumbnails and the captions is tried instead.
//
// What leaves the browser: the public YouTube link, the title, the channel name and the length; for the
// fallback also the thumbnails and the captions. Nothing about the person watching.
//
// Method and numbers: docs/experiments/segmentation.md. Everything here except `cutWithGemini` is pure.
import type { CaptionLine, Move } from "../../shared/types";
import { GEMINI_MODEL, GeminiError, askGemini, type GeminiPart, type GeminiUsage } from "../../lib/gemini";
import { cacheSettings, geminiReplySchema, geminiSettings as g, geminiSystemPrompt, geminiText } from "./content";
import { movesFromCaptions } from "./heuristic";
import { storyboardFrames, type Frame } from "./storyboard";
import { keepAMove, kindFromAi, kindFromChapterTitle, markIntroOutro } from "./talk";
import { inOrder, mergeShortMoves, withEndTimes, type MoveStart } from "./timing";

/** One part as the model gave it, times already in seconds on the full video's clock. */
export interface RawPart {
  start: number;
  name: string;
  kind: "move" | "talk" | "rest";
}

export interface GeminiCut {
  moves: Move[];
  usage: GeminiUsage;
  /** How many requests were made. */
  requests: number;
  /** "video": Gemini watched the link. "frames": the thumbnails + captions fallback. */
  route: "video" | "frames";
  /**
   * [from, to] stretches (seconds) whose 5-minute piece failed twice and were filled from the quick cut instead.
   * Empty or missing when every piece came from Gemini. The moves in these stretches are the quick cut's, not
   * Gemini's, so a comparison with the quick cut (moves.ts, `clearlyCoarser`) can leave them out.
   */
  filled?: Array<[number, number]>;
}

export interface GeminiCutArgs {
  /** The user's own key; null sends every request to FlowQ's server, which pays with Rachel's key. */
  apiKey: string | null;
  /** This install's id, counted by the server's daily cap (only used with no `apiKey`). */
  installId?: string;
  videoId: string;
  title: string;
  author?: string;
  /** Seconds. */
  duration: number;
  /** Read for the thumbnails fallback, and for the quick cut when `quick` is missing. */
  captions: Promise<CaptionLine[]>;
  /**
   * The quick cut (what the card shows without a key), used to fill the stretch of a piece that failed twice.
   * Missing: the caption cut is worked out here from `captions`.
   */
  quick?: Promise<Move[]>;
  /** Skips the video link (the test switch in content.ts). */
  framesOnly?: boolean;
  /** Told the HTTP status when Google refuses (429: the key's limit is used up). Never told the key or any text. */
  onRefused?(status: number): void;
  /** Told when the whole cut gave up after `geminiSettings.totalTimeoutMs`. */
  onTimeout?(): void;
  /** Each step, for the opt-in trace: a word and numbers only (never the key, a name or any text). */
  trace?(step: string, ...numbers: number[]): void;
}

/** Each piece Gemini answered, by `pieceKey`, as read from its reply (on the clip's or the video's clock). */
export type StoredPieces = Record<string, RawPart[]>;

/** The outside world; replaced in tests. */
export interface GeminiCutDeps {
  ask: typeof askGemini;
  frames(videoId: string): Promise<Frame[]>;
  sleep(ms: number): Promise<void>;
  now(): number;
  /** The pieces remembered for this video (empty when none). Never throws. */
  loadPieces(videoId: string): Promise<StoredPieces>;
  /** Remembers the pieces answered so far; null forgets them. Never throws. */
  savePieces(videoId: string, pieces: StoredPieces | null): Promise<void>;
}

// --- Pieces already paid for -----------------------------------------------------------------------------------
// Each piece Gemini answered is kept with the video ("ownPace.cutPieces.<id>"), so a later try or visit asks only
// for the pieces still missing. Forgotten once a cut is made from Gemini's pieces alone: the cut itself is then
// remembered (cache.ts) and the pieces are not needed. Kept only for the same model and cutting method.

// The storage name sits here, not in content.ts, so this change stays inside gemini-cut.ts (issue 100).
const piecesKeyFor = (videoId: string): string => `ownPace.cutPieces.${videoId}`;

/** The key of one piece: its bounds in whole seconds. */
export const pieceKey = (from: number, to: number): string => `${Math.round(from)}-${Math.round(to)}`;

/** Checks a stored entry. Empty for anything unreadable or from another model or method. Pure. */
export function readStoredPieces(value: unknown): StoredPieces {
  const v = value as { model?: unknown; method?: unknown; pieces?: unknown } | null;
  if (!v || v.model !== GEMINI_MODEL || v.method !== cacheSettings.method || typeof v.pieces !== "object" || v.pieces === null) return {};
  const out: StoredPieces = {};
  for (const [key, parts] of Object.entries(v.pieces as Record<string, unknown>)) {
    if (/^\d+-\d+$/.test(key) && Array.isArray(parts)) out[key] = readParts({ moves: parts });
  }
  return out;
}

async function loadPieces(videoId: string): Promise<StoredPieces> {
  try {
    const stored = await chrome.storage.local.get(piecesKeyFor(videoId));
    return readStoredPieces(stored?.[piecesKeyFor(videoId)]);
  } catch {
    return {};
  }
}

async function savePieces(videoId: string, pieces: StoredPieces | null): Promise<void> {
  try {
    if (pieces === null) await chrome.storage.local.remove(piecesKeyFor(videoId));
    else await chrome.storage.local.set({ [piecesKeyFor(videoId)]: { model: GEMINI_MODEL, method: cacheSettings.method, pieces } });
  } catch {
    // Best effort: a piece not remembered is only asked for again.
  }
}

const realDeps: GeminiCutDeps = {
  ask: askGemini,
  frames: storyboardFrames,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  loadPieces,
  savePieces,
};

/** 245 -> "4:05", 3723 -> "1:02:03". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}

/** "4:05", "1:02:03", "245" or 245 -> seconds; NaN for anything else. */
export function toSeconds(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !/^\s*\d+(?::\d{1,2}){0,2}(?:\.\d+)?\s*$/.test(value)) return NaN;
  return value.trim().split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** The video as [from, to] pieces in seconds. A short last piece is sent with the one before it. */
export function piecesOf(duration: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let from = 0; from < duration; from += g.pieceSeconds) {
    const to = duration - (from + g.pieceSeconds) < g.shortLastPieceSeconds ? duration : from + g.pieceSeconds;
    out.push([from, to]);
    if (to === duration) break;
  }
  return out;
}

/** The usable parts of one reply, sorted. Entries without a readable time or name are dropped. */
export function readParts(reply: unknown): RawPart[] {
  const list = (reply as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(list)) return [];
  const parts: RawPart[] = [];
  for (const item of list as Array<{ start?: unknown; name?: unknown; kind?: unknown } | null>) {
    const start = toSeconds(item?.start);
    const name = typeof item?.name === "string" ? item.name.replace(/\s+/g, " ").trim().slice(0, g.maxNameLength) : "";
    if (!Number.isFinite(start) || start < 0 || name === "") continue;
    parts.push({ start, name, kind: item?.kind === "talk" || item?.kind === "rest" ? item.kind : "move" });
  }
  return parts.sort((a, b) => a.start - b.start);
}

/** Seconds of play in where a piece's first part is taken to be "already running when the clip begins". */
const slack = 5;

/**
 * One piece's parts on the full video's clock, limited to the piece. If the model answered on the clip's own
 * clock (every time fits inside the clip's length and some lie before the clip), the times are shifted.
 * A first part within a few seconds of the piece's start is pulled to it: it was already running when the clip
 * began. A first part that starts clearly later is a real start the model saw, and stays where it is; until then
 * the part before the join runs on.
 */
export function placePiece(parts: RawPart[], from: number, to: number): RawPart[] {
  let placed = parts;
  if (from > 0 && parts.length > 0 && parts.every((p) => p.start < to - from + slack) && parts.some((p) => p.start < from - slack)) {
    placed = parts.map((p) => ({ ...p, start: p.start + from }));
  }
  return placed.filter((p) => p.start >= from - slack && p.start < to).map((p, i) => (i === 0 && p.start <= from + slack ? { ...p, start: from } : p));
}

const sameName = (a: string, b: string): boolean => a.toLowerCase().replace(/[^a-z]/g, "") === b.toLowerCase().replace(/[^a-z]/g, "");

/**
 * The pieces' parts as one list; `froms` are the pieces' starts. A part running when a piece begins (its first
 * part sits on the piece's start) with the same name and kind as the part before the join is that same part, so
 * it is not doubled. The same name at a real start later in the piece is a new part: the second side of a move
 * ("Cossack ankle circles" twice, either side of 10:00), or a repeat. Differently named sides never merge.
 */
export function joinPieces(pieces: RawPart[][], froms: number[]): RawPart[] {
  const out: RawPart[] = [];
  pieces.forEach((piece, i) => {
    const rest = [...piece];
    const before = out[out.length - 1];
    const running = rest.length > 0 && rest[0].start === froms[i];
    if (before && running && before.kind === rest[0].kind && sameName(before.name, rest[0].name)) rest.shift();
    out.push(...rest);
  });
  return out;
}

/**
 * The quick cut's parts inside one stretch, for a piece Gemini could not answer. The quick move running at the
 * stretch's start begins it, so it joins the part before the stretch when the names match. Pure.
 */
export function fillFromQuick(quick: Move[], from: number, to: number): RawPart[] {
  return quick
    .filter((m) => m.end > from && m.start < to)
    .map((m) => ({ start: Math.max(m.start, from), name: m.name, kind: m.kind === "talk" ? ("talk" as const) : ("move" as const) }));
}

/**
 * Finished moves from the model's parts:
 * - a "rest" (a get-ready break) up to `leadInMaxSeconds` belongs to the part AFTER it: that part starts where the
 *   break starts, so the teacher's explanation of an exercise sits with the exercise it explains, and is removed
 *   or repeated with it (Rachel, 2026-12-03). A longer rest is a real rest and stays a part of its own; a rest
 *   with nothing after it is the tail of the part before;
 * - a part under `minPartSeconds` joins the part before it;
 * - "talk" is kept only when the name does not name exercise, and never for every part. A part the model calls a
 *   move but names like a chapter of talk ("Talk", "Intro", "Welcome") is talk too: on a no-talking stretch video
 *   Gemini gave a 25 s opening "Talk" marked as a move, and it played (QA 2026-12-03).
 * null when fewer than two moves are left, so the caller keeps the list it has.
 */
export function tidyParts(parts: RawPart[], duration: number): Move[] | null {
  const starts: MoveStart[] = [];
  /** Where a short break before the next part began, so that part starts there. */
  let leadIn: number | null = null;
  parts.forEach((part, i) => {
    // A rest at the very start has no part before it: it stays, as the opening.
    if (part.kind === "rest" && i > 0) {
      const next = parts[i + 1];
      if (!next) return;
      if (next.start - (leadIn ?? part.start) <= g.leadInMaxSeconds) {
        leadIn ??= part.start;
        return;
      }
      starts.push({ name: part.name, start: leadIn ?? part.start });
      leadIn = null;
      return;
    }
    const kind = kindFromAi(part.kind, part.name) === "talk" || kindFromChapterTitle(part.name) === "talk" ? "talk" : "move";
    starts.push({ name: part.name, start: leadIn ?? part.start, ...(kind === "talk" ? { kind } : {}) });
    leadIn = null;
  });
  const merged = mergeShortMoves(inOrder(starts, duration), duration, g.minPartSeconds);
  if (merged.length < 2) return null;
  return withEndTimes(keepAMove(markIntroOutro(merged)), duration);
}

const addUsage = (a: GeminiUsage, b: GeminiUsage): GeminiUsage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
});

const noUsage: GeminiUsage = { inputTokens: 0, outputTokens: 0 };

/** The HTTP status of a failure; 0 for a timeout, no answer or an unreadable reply. */
const statusOf = (error: unknown): number => (error instanceof GeminiError ? error.status : 0);

/**
 * A failed piece worth one more try: a timeout or unreadable reply (0), a busy server (5xx) or a rate limit (429;
 * only while another piece got through, see `run`). Not a refused key or a refused video link (4xx): that fails
 * the same way again.
 */
const worthRetry = (status: number): boolean => status === 0 || status === 429 || status >= 500;

/** A key Google does not accept, or a used-up limit: the fallback would fail the same way. */
const noUseTrying = (error: unknown): boolean => [401, 403, 429].includes(statusOf(error));

/** The failure that says most about why every piece failed: a refused key, then a limit, then the first. */
function mainError(errors: unknown[]): unknown {
  return errors.find((e) => [401, 403].includes(statusOf(e))) ?? errors.find((e) => statusOf(e) === 429) ?? errors[0];
}

function captionText(lines: CaptionLine[]): string {
  let text = "";
  for (const line of lines) {
    const next = `[${clock(line.start)}] ${line.text.replace(/\s+/g, " ").trim()}\n`;
    if (text.length + next.length > g.maxCaptionChars) break;
    text += next;
  }
  return text;
}

/**
 * Cuts one video with Gemini. Resolves null when no usable cut could be made (no length, a refused key, a limit,
 * a timeout, an unreadable reply). Never throws and logs nothing, so a key can never reach the console.
 */
export async function cutWithGemini(args: GeminiCutArgs, deps: GeminiCutDeps = realDeps): Promise<GeminiCut | null> {
  if (!(args.duration > 0)) return null;
  // The whole cut has one deadline: after it the card says Gemini took too long, and a late answer is dropped.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      args.trace?.("give up after ms", g.totalTimeoutMs);
      args.onTimeout?.();
      resolve(null);
    }, g.totalTimeoutMs);
  });
  try {
    return await Promise.race([run(args, deps), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function run(args: GeminiCutArgs, deps: GeminiCutDeps): Promise<GeminiCut | null> {
  const header = geminiText.header(args.title, args.author ?? "", clock(args.duration));
  // A retry is only started while it can still finish before the whole cut's deadline (one wait to spare).
  const deadline = deps.now() + g.totalTimeoutMs - g.retryAfterMs;
  let requests = 0;

  const askOnce = async (input: GeminiPart[], timeoutMs: number): Promise<{ parts: RawPart[]; usage: GeminiUsage }> => {
    requests += 1;
    const reply = await deps.ask({
      apiKey: args.apiKey,
      ...(args.installId ? { installId: args.installId } : {}),
      system: geminiSystemPrompt,
      input,
      schema: geminiReplySchema,
      timeoutMs,
    });
    return { parts: readParts(reply.json), usage: reply.usage };
  };

  /** Time left for one more try after the wait, or 0 when a try could not finish in time. */
  const timeForRetry = (): number => {
    const left = Math.min(g.pieceTimeoutMs, deadline - deps.now() - g.retryAfterMs);
    return left >= 2 * g.retryAfterMs ? left : 0;
  };

  const fromVideo = async (): Promise<GeminiCut | null> => {
    const url = `https://www.youtube.com/watch?v=${args.videoId}`;
    const pieces = piecesOf(args.duration);
    args.trace?.("start: pieces, seconds", pieces.length, Math.round(args.duration));
    const stored = await deps.loadPieces(args.videoId);
    const answered: StoredPieces = {};
    const errors: unknown[] = [];
    let got = 0;
    let cached = 0;
    let retried = 0;

    const onePiece = async ([from, to]: [number, number], n: number): Promise<{ parts: RawPart[]; usage: GeminiUsage } | null> => {
      const key = pieceKey(from, to);
      const hit = stored[key];
      if (hit) {
        // Paid for on an earlier try: not asked again.
        answered[key] = hit;
        got += 1;
        cached += 1;
        args.trace?.("piece: number, remembered", n, 1);
        return { parts: hit, usage: noUsage };
      }
      const whole = pieces.length === 1;
      const text = `${header}\n\n${whole ? geminiText.wholeVideo : geminiText.piece(clock(from), clock(to))}`;
      const video: GeminiPart = whole ? { type: "video", url } : { type: "video", url, startSeconds: from, endSeconds: to };
      let timeoutMs: number = g.pieceTimeoutMs;
      for (let attempt = 1; ; attempt += 1) {
        try {
          const reply = await askOnce([video, { type: "text", text }], timeoutMs);
          args.trace?.("piece: number, status, try", n, 200, attempt);
          answered[key] = reply.parts;
          got += 1;
          void deps.savePieces(args.videoId, { ...stored, ...answered });
          return reply;
        } catch (error) {
          const status = statusOf(error);
          args.trace?.("piece: number, status, try", n, status, attempt);
          if (attempt > 1 || !worthRetry(status)) {
            errors.push(error);
            return null;
          }
          await deps.sleep(g.retryAfterMs);
          timeoutMs = timeForRetry();
          // A 429 while no piece got through is the used-up limit: stop at once, as before (no retry). With another
          // piece through it is a per-minute limit on pieces sent together, worth one more try.
          if (timeoutMs === 0 || (status === 429 && got === 0)) {
            errors.push(error);
            return null;
          }
          retried += 1;
        }
      }
    };

    const replies = await Promise.all(pieces.map((piece, i) => onePiece(piece, i + 1)));
    if (got === 0) throw mainError(errors);

    const filled = pieces.filter((_, i) => replies[i] === null);
    const quick = filled.length > 0 ? await (args.quick ?? args.captions.then((lines) => movesFromCaptions(lines, args.duration))).catch(() => []) : [];
    const placed = pieces.map(([from, to], i) => {
      const reply = replies[i];
      return reply ? placePiece(reply.parts, from, to) : fillFromQuick(quick, from, to);
    });
    const parts = joinPieces(placed, pieces.map(([from]) => from));
    args.trace?.("pieces: total, remembered, asked, retried, filled", pieces.length, cached, requests, retried, filled.length);
    const moves = tidyParts(parts, args.duration);
    if (!moves) return null;
    // Every piece from Gemini: the cut is remembered whole (cache.ts), so the pieces are no longer needed.
    if (filled.length === 0) await deps.savePieces(args.videoId, null);
    const usage = replies.map((r) => r?.usage ?? noUsage).reduce(addUsage, noUsage);
    return { moves, usage, requests, route: "video", filled };
  };

  const fromFrames = async (): Promise<GeminiCut | null> => {
    const [frames, captions] = await Promise.all([deps.frames(args.videoId), args.captions]);
    args.trace?.("fallback: thumbnails", frames.length);
    if (frames.length < 2) return null;
    const input: GeminiPart[] = [{ type: "text", text: `${header}\n\n${geminiText.frames(Math.round(frames[1].seconds - frames[0].seconds))}` }];
    for (const frame of frames) {
      input.push({ type: "text", text: `[${clock(frame.seconds)}]` }, { type: "image", jpegBase64: frame.jpegBase64 });
    }
    input.push({ type: "text", text: captions.length > 0 ? `${geminiText.captions}\n${captionText(captions)}` : geminiText.noCaptions });
    let reply: { parts: RawPart[]; usage: GeminiUsage };
    try {
      reply = await askOnce(input, g.framesTimeoutMs);
      args.trace?.("fallback: status, try", 200, 1);
    } catch (error) {
      const status = statusOf(error);
      args.trace?.("fallback: status, try", status, 1);
      // Only a busy server is worth one more try here: this is already the last way to a cut.
      if (status < 500) throw error;
      await deps.sleep(g.retryAfterMs);
      reply = await askOnce(input, g.framesTimeoutMs);
      args.trace?.("fallback: status, try", 200, 2);
    }
    const moves = tidyParts(reply.parts, args.duration);
    return moves ? { moves, usage: reply.usage, requests, route: "frames", filled: [] } : null;
  };

  if (!args.framesOnly) {
    try {
      const cut = await fromVideo();
      if (cut) return cut;
    } catch (error) {
      if (error instanceof GeminiError) args.onRefused?.(error.status);
      // A refused key or a used-up limit: the thumbnails would be refused the same way, so no fallback.
      if (noUseTrying(error)) {
        args.trace?.("give up: refused", statusOf(error));
        return null;
      }
    }
  }
  // The FlowQ server takes only video pieces (server/core.ts), so the thumbnails fallback needs the user's own key.
  if (!args.apiKey) return null;
  try {
    return await fromFrames();
  } catch (error) {
    if (error instanceof GeminiError) args.onRefused?.(error.status);
    return null;
  }
}
