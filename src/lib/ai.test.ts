import { afterEach, describe, expect, it, vi } from "vitest";
import { AiError, askForJson, buildRequest, getApiKey, readReply, removeApiKey, saveApiKey } from "./ai";

const request = { apiKey: "test-key", system: "sys", user: "hello", schema: { type: "object" } };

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

describe("key storage", () => {
  it("returns null when nothing is saved", async () => {
    stubStorage();
    expect(await getApiKey()).toBeNull();
  });

  it("saves trimmed, reads back, and removes", async () => {
    stubStorage();
    await saveApiKey("  abc  ");
    expect(await getApiKey()).toBe("abc");
    await removeApiKey();
    expect(await getApiKey()).toBeNull();
  });

  it("treats a blank or non-text value as no key", async () => {
    stubStorage({ anthropicApiKey: "   " });
    expect(await getApiKey()).toBeNull();
    stubStorage({ anthropicApiKey: 42 });
    expect(await getApiKey()).toBeNull();
  });
});

describe("buildRequest", () => {
  it("sends the key and the browser-access header, and asks for schema-shaped JSON", () => {
    const { url, init } = buildRequest(request);
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("test-key");
    expect(headers["anthropic-dangerous-direct-browser-access"]).toBe("true");
    expect(headers["anthropic-version"]).toBeTruthy();
    const body = JSON.parse(init.body as string);
    expect(body.system).toBe("sys");
    expect(body.messages).toEqual([{ role: "user", content: "hello" }]);
    expect(body.output_config.format).toEqual({ type: "json_schema", schema: { type: "object" } });
    // The key travels in a header only, never in the body.
    expect(init.body as string).not.toContain("test-key");
  });
});

describe("readReply", () => {
  it("parses the text block and skips thinking blocks", () => {
    const body = {
      stop_reason: "end_turn",
      content: [
        { type: "thinking", thinking: "" },
        { type: "text", text: '{"moves":[]}' },
      ],
    };
    expect(readReply(body)).toEqual({ moves: [] });
  });

  it("throws on a refusal, a cut-off reply, bad JSON and missing text", () => {
    expect(() => readReply({ stop_reason: "refusal", content: [] })).toThrow(AiError);
    expect(() => readReply({ stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] })).toThrow(AiError);
    expect(() => readReply({ stop_reason: "end_turn", content: [{ type: "text", text: "not json" }] })).toThrow(AiError);
    expect(() => readReply({ stop_reason: "end_turn", content: [] })).toThrow(AiError);
    expect(() => readReply(null)).toThrow(AiError);
  });
});

describe("askForJson (network mocked)", () => {
  it("returns the parsed JSON on success", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: '{"ok":true}' }] })),
    );
    expect(await askForJson(request, fetchMock as unknown as typeof fetch)).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("throws AiError on an HTTP error without leaking the key", async () => {
    const fetchMock = vi.fn(async () => new Response("nope", { status: 401 }));
    const error = await askForJson(request, fetchMock as unknown as typeof fetch).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as Error).message).toContain("401");
    expect((error as Error).message).not.toContain("test-key");
  });

  it("throws AiError when the network fails", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(askForJson(request, fetchMock as unknown as typeof fetch)).rejects.toBeInstanceOf(AiError);
  });
});
