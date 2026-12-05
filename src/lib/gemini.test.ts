import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiError, askGemini, buildGeminiRequest, geminiCost, getGeminiKey, readGeminiReply, removeGeminiKey, saveGeminiKey, testGeminiKey } from "./gemini";
import { FLOWQ_SERVER_URL } from "./flowq-server";

afterEach(() => vi.unstubAllGlobals());

/** A stand-in for chrome.storage.local backed by a plain object. */
function stubStorage(initial: Record<string, unknown> = {}): Record<string, unknown> {
  const data = { ...initial };
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
        set: async (items: Record<string, unknown>) => void Object.assign(data, items),
        remove: async (key: string) => void delete data[key],
      },
    },
  });
  return data;
}

const body = (text: string) => ({
  status: "completed",
  usage: { total_input_tokens: 1000, total_output_tokens: 40, total_thought_tokens: 10 },
  steps: [{ type: "thought", signature: "x" }, { type: "model_output", content: [{ type: "text", text }] }],
});
const answering = (status: number, json: unknown): typeof fetch => (async () => new Response(JSON.stringify(json), { status })) as typeof fetch;
const request = { apiKey: "test-key", system: "sys", input: [{ type: "text" as const, text: "hello" }], schema: { type: "object" }, timeoutMs: 1000 };

describe("Gemini key storage", () => {
  it("saves trimmed under its own name, reads back, and removes", async () => {
    const data = stubStorage({ anthropicApiKey: "other" });
    expect(await getGeminiKey()).toBeNull();
    await saveGeminiKey("  abc123  ");
    expect(data.geminiApiKey).toBe("abc123");
    expect(await getGeminiKey()).toBe("abc123");
    await removeGeminiKey();
    expect(await getGeminiKey()).toBeNull();
    expect(data.anthropicApiKey).toBe("other");
  });
});

describe("buildGeminiRequest", () => {
  it("sends the key in a header only, asks for JSON of the given shape, and stores nothing", () => {
    const { url, init } = buildGeminiRequest(request);
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(url).not.toContain("test-key");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    // Any other header makes Chrome block the request from a web page (Google's server does not allow it).
    expect(Object.keys(init.headers as Record<string, string>).sort()).toEqual(["content-type", "x-goog-api-key"]);
    const sent = JSON.parse(init.body as string);
    expect(JSON.stringify(sent)).not.toContain("test-key");
    expect(sent.store).toBe(false);
    expect(sent.system_instruction).toBe("sys");
    expect(sent.response_format).toEqual({ type: "text", mime_type: "application/json", schema: { type: "object" } });
  });

  it("with no key of the user's own, sends the same body to FlowQ's server with only the install id", () => {
    const { url, init } = buildGeminiRequest({ ...request, apiKey: null, installId: "install-test-0000000" });
    expect(url).toBe(FLOWQ_SERVER_URL);
    // Exactly the two headers the server allows (server/core.ts, corsHeaders); no Google key at all.
    expect(init.headers).toEqual({ "content-type": "application/json", "x-flowq-install": "install-test-0000000" });
    expect(JSON.parse(init.body as string).system_instruction).toBe("sys");
  });

  it("sends a video link whole, or as a clip with start and end in seconds, at low detail", () => {
    const url = "https://www.youtube.com/watch?v=abcdefghijk";
    const sent = JSON.parse(
      buildGeminiRequest({ ...request, input: [{ type: "video", url }, { type: "video", url, startSeconds: 300, endSeconds: 600 }, { type: "image", jpegBase64: "QUJD" }] }).init.body as string,
    );
    expect(sent.input[0]).toEqual({ type: "video", uri: url, resolution: "low" });
    expect(sent.input[1]).toEqual({ type: "video", uri: url, resolution: "low", processing: { type: "static", start_offset: "300s", end_offset: "600s" } });
    expect(sent.input[2]).toEqual({ type: "image", data: "QUJD", mime_type: "image/jpeg", resolution: "low" });
  });

  it("asks for plain text when no schema is given", () => {
    const sent = JSON.parse(buildGeminiRequest({ ...request, schema: undefined }).init.body as string);
    expect(sent.response_format).toBeUndefined();
  });
});

describe("readGeminiReply", () => {
  it("reads the JSON after the thinking step and counts thinking as output", () => {
    expect(readGeminiReply(body('{"moves":[]}'), true)).toEqual({ json: { moves: [] }, usage: { inputTokens: 1000, outputTokens: 50 } });
  });

  it("throws on a reply with no text, cut-off JSON, or the wrong shape", () => {
    expect(() => readGeminiReply({ steps: [{ type: "thought" }] }, true)).toThrow(GeminiError);
    expect(() => readGeminiReply(body('{"moves":[{"sta'), true)).toThrow(GeminiError);
    expect(() => readGeminiReply(null, true)).toThrow(GeminiError);
    expect(() => readGeminiReply({}, true)).toThrow(GeminiError);
  });
});

describe("askGemini", () => {
  it("returns the answer and the token counts", async () => {
    const reply = await askGemini(request, answering(200, body('{"ok":true}')));
    expect(reply.json).toEqual({ ok: true });
  });

  it("carries the status of a refused request and never the body", async () => {
    const error = await askGemini(request, answering(429, { error: { message: "limit for key test-key" } })).catch((e) => e);
    expect(error).toBeInstanceOf(GeminiError);
    expect(error.status).toBe(429);
    expect(error.message).not.toContain("test-key");
  });

  it("gives up after the timeout", async () => {
    const never: typeof fetch = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    const error = await askGemini({ ...request, timeoutMs: 5 }, never).catch((e) => e);
    expect(error).toBeInstanceOf(GeminiError);
    expect(error.status).toBe(0);
  });
});

describe("testGeminiKey", () => {
  it("tells a working key from a refused one, a used-up limit, and no connection", async () => {
    expect(await testGeminiKey("k", answering(200, body("ok")))).toBe("works");
    expect(await testGeminiKey("k", answering(400, {}))).toBe("refused");
    expect(await testGeminiKey("k", answering(403, {}))).toBe("refused");
    expect(await testGeminiKey("k", answering(429, {}))).toBe("limit");
    expect(await testGeminiKey("k", (async () => Promise.reject(new Error("offline"))) as typeof fetch)).toBe("unreachable");
  });
});

describe("geminiCost", () => {
  it("is list price from the token counts", () => {
    expect(geminiCost({ inputTokens: 1_000_000, outputTokens: 1_000_000 })).toBeCloseTo(1.75, 6);
  });
});
