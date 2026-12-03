// The AI cut with a Gemini key: Gemini watches the YouTube video itself, in 5-minute pieces sent side by side,
// and says where each part starts and what it is called. If Google refuses the video link (it is a preview
// feature on their side), one request with YouTube's own preview thumbnails and the captions is tried instead.
//
// What leaves the browser: the public YouTube link, the title, the channel name and the length; for the
// fallback also the thumbnails and the captions. Nothing about the person watching.
//
// Method and numbers: docs/experiments/segmentation.md. Everything here except `cutWithGemini` is pure.
import type { CaptionLine, Move } from "../../shared/types";
import { GeminiError, askGemini, type GeminiPart, type GeminiUsage } from "../../lib/gemini";
import { geminiReplySchema, geminiSettings as g, geminiSystemPrompt, geminiText } from "./content";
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
}

export interface GeminiCutArgs {
  apiKey: string;
  videoId: string;
  title: string;
  author?: string;
  /** Seconds. */
  duration: number;
  /** Only read for the fallback. */
  captions: Promise<CaptionLine[]>;
  /** Skips the video link (the test switch in content.ts). */
  framesOnly?: boolean;
  /** Told the HTTP status when Google refuses (429: the key's limit is used up). Never told the key or any text. */
  onRefused?(status: number): void;
  /** Told when the whole cut gave up after `geminiSettings.totalTimeoutMs`. */
  onTimeout?(): void;
  /** Each step, for the opt-in trace: a word and numbers only (never the key, a name or any text). */
  trace?(step: string, ...numbers: number[]): void;
}

/** The outside world; replaced in tests. */
export interface GeminiCutDeps {
  ask: typeof askGemini;
  frames(videoId: string): Promise<Frame[]>;
  sleep(ms: number): Promise<void>;
}

const realDeps: GeminiCutDeps = {
  ask: askGemini,
  frames: storyboardFrames,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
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

/**
 * One piece's parts on the full video's clock, limited to the piece. If the model answered on the clip's own
 * clock (every time fits inside the clip's length and some lie before the clip), the times are shifted.
 * The first part is pulled to the piece's start, since the piece begins there whatever the model said.
 */
export function placePiece(parts: RawPart[], from: number, to: number): RawPart[] {
  let placed = parts;
  const slack = 5;
  if (from > 0 && parts.length > 0 && parts.every((p) => p.start < to - from + slack) && parts.some((p) => p.start < from - slack)) {
    placed = parts.map((p) => ({ ...p, start: p.start + from }));
  }
  return placed.filter((p) => p.start >= from - slack && p.start < to).map((p, i) => (i === 0 ? { ...p, start: from } : p));
}

const sameName = (a: string, b: string): boolean => a.toLowerCase().replace(/[^a-z]/g, "") === b.toLowerCase().replace(/[^a-z]/g, "");

/** The pieces' parts as one list. A part that runs across a join (same name on both sides) is one part. */
export function joinPieces(pieces: RawPart[][]): RawPart[] {
  const out: RawPart[] = [];
  for (const piece of pieces) {
    const rest = [...piece];
    const before = out[out.length - 1];
    if (before && rest.length > 0 && before.kind === rest[0].kind && sameName(before.name, rest[0].name)) rest.shift();
    out.push(...rest);
  }
  return out;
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

/**
 * A busy server (500, 503) or a rate limit (429) answers fast and is worth another try. A timeout or no answer
 * at all (0) is not tried again: waiting 45 s three times kept the card waiting over three minutes in a test.
 */
const worthRetry = (error: unknown): boolean => error instanceof GeminiError && [500, 503].includes(error.status);

/** A key Google does not accept, or a used-up limit: the fallback would fail the same way. */
const noUseTrying = (error: unknown): boolean => error instanceof GeminiError && [401, 403, 429].includes(error.status);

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
  let requests = 0;

  const ask = async (input: GeminiPart[], timeoutMs: number): Promise<{ parts: RawPart[]; usage: GeminiUsage }> => {
    const request = { apiKey: args.apiKey, system: geminiSystemPrompt, input, schema: geminiReplySchema, timeoutMs };
    for (let attempt = 1; ; attempt += 1) {
      requests += 1;
      try {
        const reply = await deps.ask(request);
        args.trace?.("piece status", 200, requests);
        return { parts: readParts(reply.json), usage: reply.usage };
      } catch (error) {
        args.trace?.("piece status", error instanceof GeminiError ? error.status : 0, requests);
        if (attempt > g.retries || !worthRetry(error)) throw error;
        await deps.sleep(g.retryAfterMs);
      }
    }
  };

  const fromVideo = async (): Promise<GeminiCut | null> => {
    const url = `https://www.youtube.com/watch?v=${args.videoId}`;
    const pieces = piecesOf(args.duration);
    args.trace?.("start: pieces, seconds", pieces.length, Math.round(args.duration));
    const replies = await Promise.all(
      pieces.map(([from, to]) => {
        const whole = pieces.length === 1;
        const text = `${header}\n\n${whole ? geminiText.wholeVideo : geminiText.piece(clock(from), clock(to))}`;
        const video: GeminiPart = whole ? { type: "video", url } : { type: "video", url, startSeconds: from, endSeconds: to };
        return ask([video, { type: "text", text }], g.pieceTimeoutMs);
      }),
    );
    const parts = joinPieces(replies.map((reply, i) => placePiece(reply.parts, pieces[i][0], pieces[i][1])));
    const moves = tidyParts(parts, args.duration);
    const usage = replies.map((r) => r.usage).reduce(addUsage, { inputTokens: 0, outputTokens: 0 });
    return moves ? { moves, usage, requests, route: "video" } : null;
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
    const reply = await ask(input, g.framesTimeoutMs);
    const moves = tidyParts(reply.parts, args.duration);
    return moves ? { moves, usage: reply.usage, requests, route: "frames" } : null;
  };

  if (!args.framesOnly) {
    try {
      const cut = await fromVideo();
      if (cut) return cut;
    } catch (error) {
      if (error instanceof GeminiError) args.onRefused?.(error.status);
      // A refused key or a used-up limit: the thumbnails would be refused the same way, so no fallback.
      if (noUseTrying(error)) {
        args.trace?.("give up: refused", error instanceof GeminiError ? error.status : 0);
        return null;
      }
    }
  }
  try {
    return await fromFrames();
  } catch (error) {
    if (error instanceof GeminiError) args.onRefused?.(error.status);
    return null;
  }
}
