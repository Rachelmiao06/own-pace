// The ONLY file that knows which AI provider and model the extension uses.
// Everything else calls askForJson() and the key helpers below.
//
// The key is typed by the user on the options page and kept in chrome.storage.local.
// It is never bundled into the extension and never logged.

/** Small and fast: the job is reading a transcript and returning a short list. */
const MODEL = "claude-haiku-5-5";
const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2026-10-21";
/** Non-streaming requests should stay well under HTTP timeouts; the reply here is tiny anyway. */
const MAX_TOKENS = 16000;
/** Give up and let the caller fall back rather than leave the panel on "loading". */
const TIMEOUT_MS = 20_000;

const KEY_NAME = "anthropicApiKey";

export class AiError extends Error {}

/** The saved key, or null when the user has not saved one. */
export async function getApiKey(): Promise<string | null> {
  const stored = await chrome.storage.local.get(KEY_NAME);
  const value = stored[KEY_NAME];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export async function saveApiKey(key: string): Promise<void> {
  await chrome.storage.local.set({ [KEY_NAME]: key.trim() });
}

export async function removeApiKey(): Promise<void> {
  await chrome.storage.local.remove(KEY_NAME);
}

export interface JsonRequest {
  apiKey: string;
  /** Standing instructions for the model. */
  system: string;
  /** The material to work on. */
  user: string;
  /** JSON Schema the reply must match (every object needs additionalProperties: false). */
  schema: Record<string, unknown>;
}

/** Builds the HTTP request. Pure, so tests can check it without a network. */
export function buildRequest(req: JsonRequest): { url: string; init: RequestInit } {
  return {
    url: API_URL,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": req.apiKey,
        "anthropic-version": API_VERSION,
        // The API refuses requests that come straight from a browser unless this header is sent.
        // Acceptable here because the key belongs to the person using the browser.
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: req.system,
        messages: [{ role: "user", content: req.user }],
        // "low" keeps it quick; the schema makes the reply valid JSON of the asked shape.
        output_config: {
          effort: "low",
          format: { type: "json_schema", schema: req.schema },
        },
      }),
    },
  };
}

/** Pulls the JSON out of the API's reply body. Pure. Throws AiError when there is no usable answer. */
export function readReply(body: unknown): unknown {
  if (typeof body !== "object" || body === null) throw new AiError("The AI reply was not an object.");
  const reply = body as { stop_reason?: unknown; content?: unknown };
  // Check why the model stopped before trusting the text: a refusal or a cut-off reply is not valid JSON.
  if (reply.stop_reason === "refusal") throw new AiError("The AI declined this request.");
  if (reply.stop_reason === "max_tokens") throw new AiError("The AI reply was cut off.");
  if (!Array.isArray(reply.content)) throw new AiError("The AI reply had no content.");
  // The reply can start with "thinking" blocks; the answer is the text block.
  for (const block of reply.content as Array<{ type?: unknown; text?: unknown }>) {
    if (block && block.type === "text" && typeof block.text === "string") {
      try {
        return JSON.parse(block.text);
      } catch {
        throw new AiError("The AI reply was not valid JSON.");
      }
    }
  }
  throw new AiError("The AI reply had no text.");
}

/**
 * Sends one request and returns the parsed JSON. Throws AiError on any failure
 * (network, bad key, refusal, bad JSON); callers are expected to fall back.
 * `fetchImpl` exists so tests can replace the network.
 */
export async function askForJson(req: JsonRequest, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const { url, init } = buildRequest(req);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { ...init, signal: abort.signal });
    if (!response.ok) {
      // Status only. The response body and the request are never logged: they could expose the key.
      throw new AiError(`The AI request failed with status ${response.status}.`);
    }
    return readReply(await response.json());
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError("The AI request could not be sent or read.");
  } finally {
    clearTimeout(timer);
  }
}
