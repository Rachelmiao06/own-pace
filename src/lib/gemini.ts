// The ONLY file that talks to Google's Gemini API. Everything else calls askGemini() and the key helpers below.
//
// The user's own key (optional) is typed on the options page and kept in chrome.storage.local. Without one, the
// same request goes to FlowQ's server (src/lib/flowq-server.ts), which adds Rachel's key on the server side.
// No key is ever bundled into the extension or logged; errors carry a status code, never a body.
//
// Field names follow Google's "Interactions" endpoint as read and tried on 2026-12-03 (see
// docs/experiments/segmentation.md). Handing it a YouTube link is a preview feature on Google's side.
import { FLOWQ_SERVER_URL } from "./flowq-server";

/**
 * The cheapest model that found 93% of true cut points in the experiment. One setting, because Google retires
 * models: change it here only.
 */
export const GEMINI_MODEL = "gemini-3.1-flash-lite";
const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";


/** List price in US dollars per million tokens, read on 2026-12-03. Only used to say what a cut cost. */
export const GEMINI_PRICE = { input: 0.25, output: 1.5 };

const KEY_NAME = "geminiApiKey";

/** `status` is the HTTP status when Google answered with an error; 0 for a timeout, no network or a bad reply. */
export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

/** The saved key, or null when the user has not saved one. */
export async function getGeminiKey(): Promise<string | null> {
  const stored = await chrome.storage.local.get(KEY_NAME);
  const value = stored[KEY_NAME];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export async function saveGeminiKey(key: string): Promise<void> {
  await chrome.storage.local.set({ [KEY_NAME]: key.trim() });
}

export async function removeGeminiKey(): Promise<void> {
  await chrome.storage.local.remove(KEY_NAME);
}

/** One piece of what the model is given. */
export type GeminiPart =
  | { type: "text"; text: string }
  /** A public YouTube link the model watches itself, whole or from `startSeconds` to `endSeconds`. */
  | { type: "video"; url: string; startSeconds?: number; endSeconds?: number }
  /** A small picture as base64 JPEG. */
  | { type: "image"; jpegBase64: string };

export interface GeminiRequest {
  /** The user's own key. Null: the request goes to FlowQ's server instead. */
  apiKey: string | null;
  /** The install id the server counts toward its daily cap (only with no `apiKey`). */
  installId?: string;
  /** Standing instructions for the model. */
  system: string;
  input: GeminiPart[];
  /** JSON Schema the reply must match. Leave out for a plain-text reply (the key test). */
  schema?: Record<string, unknown>;
  timeoutMs: number;
}

export interface GeminiUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface GeminiReply {
  /** The parsed JSON when a schema was given, otherwise the reply text. */
  json: unknown;
  usage: GeminiUsage;
}

function wirePart(part: GeminiPart): Record<string, unknown> {
  if (part.type === "text") return { type: "text", text: part.text };
  if (part.type === "image") return { type: "image", data: part.jpegBase64, mime_type: "image/jpeg", resolution: "low" };
  const clip = part.endSeconds !== undefined;
  return {
    type: "video",
    uri: part.url,
    // Low picture detail: high detail cost three times more and was not better in the experiment.
    resolution: "low",
    ...(clip ? { processing: { type: "static", start_offset: `${part.startSeconds ?? 0}s`, end_offset: `${part.endSeconds}s` } } : {}),
  };
}

/** Builds the HTTP request. Pure, so tests can check it without a network. */
export function buildGeminiRequest(req: GeminiRequest): { url: string; init: RequestInit } {
  return {
    url: req.apiKey ? API_URL : FLOWQ_SERVER_URL,
    init: {
      method: "POST",
      // Only these two headers. Google's optional "api-revision" header is left out on purpose: its server does
      // not allow that header from a web page, so Chrome blocks the whole request (checked in Chrome, 2026-12-03).
      // Without it the call works from the YouTube page and the options page with no extra permission.
      // The FlowQ server allows exactly content-type and x-flowq-install.
      headers: req.apiKey
        ? { "content-type": "application/json", "x-goog-api-key": req.apiKey }
        : { "content-type": "application/json", "x-flowq-install": req.installId ?? "" },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        input: req.input.map(wirePart),
        system_instruction: req.system,
        ...(req.schema ? { response_format: { type: "text", mime_type: "application/json", schema: req.schema } } : {}),
        // Nothing is kept on Google's side as a stored conversation.
        store: false,
      }),
    },
  };
}

/** Pulls the answer and the token counts out of the API's reply body. Pure. Throws GeminiError when unusable. */
export function readGeminiReply(body: unknown, wantJson: boolean): GeminiReply {
  if (typeof body !== "object" || body === null) throw new GeminiError("The reply was not an object.");
  const reply = body as { status?: unknown; steps?: unknown; usage?: { total_input_tokens?: unknown; total_output_tokens?: unknown; total_thought_tokens?: unknown } };
  if (!Array.isArray(reply.steps)) throw new GeminiError("The reply had no steps.");
  let text = "";
  for (const step of reply.steps as Array<{ type?: unknown; content?: unknown }>) {
    // "thought" steps come first; the answer is in the model_output step.
    if (!step || step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const part of step.content as Array<{ type?: unknown; text?: unknown }>) {
      if (part && part.type === "text" && typeof part.text === "string") text += part.text;
    }
  }
  if (text === "") throw new GeminiError("The reply had no text.");
  const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  const usage: GeminiUsage = {
    inputTokens: count(reply.usage?.total_input_tokens),
    // Thinking is billed as output.
    outputTokens: count(reply.usage?.total_output_tokens) + count(reply.usage?.total_thought_tokens),
  };
  if (!wantJson) return { json: text, usage };
  try {
    return { json: JSON.parse(text), usage };
  } catch {
    // A reply cut off by a limit ends mid-JSON.
    throw new GeminiError("The reply was not valid JSON.");
  }
}

/**
 * Sends one request and returns the answer with its token counts. Throws GeminiError on any failure (network,
 * timeout, bad key, limit reached, bad JSON); callers are expected to fall back.
 * `fetchImpl` exists so tests can replace the network.
 */
export async function askGemini(req: GeminiRequest, fetchImpl: typeof fetch = fetch): Promise<GeminiReply> {
  const { url, init } = buildGeminiRequest(req);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), req.timeoutMs);
  try {
    const response = await fetchImpl(url, { ...init, signal: abort.signal });
    // Status only. The response body and the request are never logged: they could expose the key.
    if (!response.ok) throw new GeminiError(`The request failed with status ${response.status}.`, response.status);
    return readGeminiReply(await response.json(), req.schema !== undefined);
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    throw new GeminiError("The request could not be sent or read.");
  } finally {
    clearTimeout(timer);
  }
}

/** What a list price cut costs in US dollars. Pure. */
export function geminiCost(usage: GeminiUsage): number {
  return (usage.inputTokens * GEMINI_PRICE.input + usage.outputTokens * GEMINI_PRICE.output) / 1_000_000;
}

export type KeyCheck = "works" | "refused" | "limit" | "unreachable";

/**
 * Tries the key with one tiny text question (a few tokens, far under a hundredth of a cent).
 * "refused": Google does not accept the key. "limit": the key is fine but its limit is used up for now.
 */
export async function testGeminiKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<KeyCheck> {
  try {
    await askGemini({ apiKey, system: "Answer with the single word: ok", input: [{ type: "text", text: "Say ok" }], timeoutMs: 15_000 }, fetchImpl);
    return "works";
  } catch (error) {
    const status = error instanceof GeminiError ? error.status : 0;
    if (status === 429) return "limit";
    if (status === 400 || status === 401 || status === 403) return "refused";
    return "unreachable";
  }
}
