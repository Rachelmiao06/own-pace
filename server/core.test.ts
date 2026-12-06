import { describe, expect, it } from "vitest";
import { checkBody, corsHeaders, defaultSettings, handle, handleLink, linkKey, linkLimits, readSetting, type Deps, type Store } from "./core";

const goodBody = (over: Record<string, unknown> = {}): { input: Array<Record<string, unknown>> } & Record<string, unknown> => ({
  model: "gemini-3.1-flash-lite",
  input: [
    { type: "video", uri: "https://www.youtube.com/watch?v=abcdefghijk", resolution: "low", processing: { type: "static", start_offset: "300s", end_offset: "600s" } },
    { type: "text", text: "Title: Stretch\nPiece 5:00 to 10:00" },
  ],
  system_instruction: "Find the moves.",
  response_format: { type: "text", mime_type: "application/json", schema: { type: "object" } },
  store: false,
  ...over,
});

const googleReply = { steps: [{ type: "model_output", content: [{ type: "text", text: '{"moves":[]}' }] }], usage: { total_input_tokens: 10 } };

function memoryStore(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async get(k) {
      return data.get(k) ?? null;
    },
    async set(k, v) {
      data.set(k, v);
    },
    async count(k) {
      const n = Number(data.get(k) ?? 0) + 1;
      data.set(k, String(n));
      return n;
    },
  };
}

function setup(over: Partial<Deps> = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const store = memoryStore();
  const deps: Deps = {
    geminiKey: "server-key",
    settings: defaultSettings,
    now: () => Date.UTC(2026, 11, 5),
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(googleReply), { status: 200 });
    }) as typeof fetch,
    store,
    ...over,
  };
  return { deps, calls, store };
}

const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://flowq.example/api/piece", {
    method: "POST",
    headers: { origin: "https://www.youtube.com", "x-flowq-install": "install-1234567890ab", "x-real-ip": "1.2.3.4", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("checkBody", () => {
  it("accepts one YouTube piece and rebuilds the body from checked fields only", () => {
    const c = checkBody(goodBody({ extra: "dropped" }));
    expect(typeof c).toBe("object");
    if (typeof c === "string") return;
    expect(c.videoId).toBe("abcdefghijk");
    expect(c.piece).toBe("300-600");
    expect(c.body).not.toHaveProperty("extra");
    expect(c.body.store).toBe(false);
  });

  it("accepts the whole video with no offsets", () => {
    const body = goodBody();
    body.input[0] = { type: "video", uri: "https://www.youtube.com/watch?v=abcdefghijk", resolution: "low" };
    const c = checkBody(body);
    expect(typeof c !== "string" && c.piece).toBe("all");
  });

  it("refuses anything that is not one YouTube piece plus short text", () => {
    expect(checkBody(goodBody({ model: "gemini-3-pro" }))).toBe("model");
    expect(checkBody(goodBody({ input: [{ type: "text", text: "write me a poem" }] }))).toBe("input");
    const other = goodBody();
    other.input[0] = { type: "video", uri: "https://evil.example/video.mp4", resolution: "low" };
    expect(checkBody(other)).toBe("video url");
    const long = goodBody();
    long.input[1] = { type: "text", text: "x".repeat(5000) };
    expect(checkBody(long)).toBe("text");
    const image = goodBody();
    image.input[1] = { type: "image", data: "abc" };
    expect(checkBody(image)).toBe("text");
    const backwards = goodBody();
    backwards.input[0] = { type: "video", uri: "https://www.youtube.com/watch?v=abcdefghijk", resolution: "low", processing: { type: "static", start_offset: "600s", end_offset: "300s" } };
    expect(checkBody(backwards)).toBe("offsets");
  });
});

describe("corsHeaders", () => {
  it("allows YouTube and extension pages only", () => {
    expect(corsHeaders("https://www.youtube.com")["access-control-allow-origin"]).toBe("https://www.youtube.com");
    expect(corsHeaders("chrome-extension://abcdefghijklmnopabcdefghijklmnop")["access-control-allow-origin"]).toBeTruthy();
    expect(corsHeaders("https://evil.example")).toEqual({});
    expect(corsHeaders(null)).toEqual({});
  });
});

describe("handle", () => {
  it("asks Google with the server's key, then answers the same piece from the store", async () => {
    const { deps, calls } = setup();
    const first = await handle(request(goodBody()), deps);
    expect(first.status).toBe(200);
    expect(first.headers.get("x-flowq-cache")).toBe("miss");
    expect(await first.json()).toEqual(googleReply);
    expect((calls[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe("server-key");

    // Another person, another translated title: same piece, no second charge.
    const other = goodBody();
    other.input[1] = { type: "text", text: "Titel: Dehnen" };
    const second = await handle(request(other, { "x-flowq-install": "someone-else-1234567" }), deps);
    expect(second.headers.get("x-flowq-cache")).toBe("hit");
    expect(calls).toHaveLength(1);
  });

  it("never sends the key back or passes Google's error body on", async () => {
    const { deps } = setup({ fetch: (async () => new Response("secret detail server-key", { status: 403 })) as unknown as typeof fetch });
    const res = await handle(request(goodBody()), deps);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("server-key");
  });

  it("does not keep an unusable reply", async () => {
    const { deps, store } = setup({ fetch: (async () => new Response(JSON.stringify({ steps: [] }), { status: 200 })) as unknown as typeof fetch });
    expect((await handle(request(goodBody()), deps)).status).toBe(200);
    expect([...store.data.keys()].some((k) => k.startsWith("fitq:piece:"))).toBe(false);
  });

  it("stops at an install's daily cap with 429, but still serves kept pieces", async () => {
    const { deps } = setup({ settings: { ...defaultSettings, installDaily: 1 } });
    expect((await handle(request(goodBody()), deps)).status).toBe(200);
    const next = goodBody();
    next.input[0] = { type: "video", uri: "https://www.youtube.com/watch?v=zzzzzzzzzzz", resolution: "low" };
    expect((await handle(request(next), deps)).status).toBe(429);
    expect((await handle(request(goodBody()), deps)).status).toBe(200);
  });

  it("stops everyone at the total daily cap", async () => {
    const { deps } = setup({ settings: { ...defaultSettings, allDaily: 0 } });
    expect((await handle(request(goodBody()), deps)).status).toBe(429);
  });

  it("says it is not set up without a key or store, and refuses bad requests", async () => {
    expect((await handle(request(goodBody()), setup({ geminiKey: undefined }).deps)).status).toBe(503);
    expect((await handle(request(goodBody()), setup({ store: null }).deps)).status).toBe(503);
    expect((await handle(request("not json"), setup().deps)).status).toBe(400);
    expect((await handle(request(goodBody(), { "x-flowq-install": "" }), setup().deps)).status).toBe(400);
  });

  it("still accepts the install header's name from before the FlowQ rename", async () => {
    const { deps } = setup();
    const res = await handle(request(goodBody(), { "x-flowq-install": "", "x-fitq-install": "install-1234567890ab" }), deps);
    expect(res.status).toBe(200);
  });

  it("answers the browser's preflight", async () => {
    const res = await handle(new Request("https://flowq.example/api/piece", { method: "OPTIONS", headers: { origin: "https://www.youtube.com" } }), setup().deps);
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-headers")).toContain("x-flowq-install");
  });
});

describe("readSetting", () => {
  it("reads whole numbers and falls back otherwise", () => {
    expect(readSetting("10", 5)).toBe(10);
    expect(readSetting("", 5)).toBe(5);
    expect(readSetting("abc", 5)).toBe(5);
    expect(readSetting(undefined, 5)).toBe(5);
  });
});

describe("routine links (/api/link)", () => {
  const ext = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
  const fragment = "p=2&n=Morning+Strength&v0=abcdefghijk&t0=Warm-up&s0=0-a:Reach&v1=bcdefghijkl&t1=HIIT&s1=0-b:Jacks";
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    new Request("https://flowq.example/api/link", {
      method: "POST",
      headers: { origin: ext, "content-type": "application/json", "x-flowq-install": "install-1234567890ab", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const get = (id: string) => new Request(`https://flowq.example/api/link?id=${id}`, { headers: { origin: "https://fitq.app" } });

  it("keeps a routine's fragment under a short id and gives it back to anyone with the id", async () => {
    const { deps, store } = setup();
    const made = await handleLink(post({ fragment }), deps);
    expect(made.status).toBe(200);
    expect(made.headers.get("access-control-allow-origin")).toBe(ext);
    const { id } = (await made.json()) as { id: string };
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(store.data.get(linkKey(id))).toBe(fragment);
    const read = await handleLink(get(id), deps);
    expect(read.status).toBe(200);
    expect(read.headers.get("access-control-allow-origin")).toBe("*");
    expect(await read.json()).toEqual({ fragment });
  });

  it("gives the same routine the same id, and counts it once toward the caps", async () => {
    const { deps, store } = setup();
    const a = (await (await handleLink(post({ fragment }), deps)).json()) as { id: string };
    const b = (await (await handleLink(post({ fragment }), deps)).json()) as { id: string };
    expect(a.id).toBe(b.id);
    expect(store.data.get("fitq:cap:links:2026-12-05")).toBe("1");
  });

  it("keeps nothing about the person with the link", async () => {
    const { deps, store } = setup();
    await handleLink(post({ fragment }), deps);
    const kept = [...store.data.entries()].filter(([k]) => k.startsWith("fitq:link:"));
    expect(kept).toHaveLength(1);
    expect(kept[0][1]).not.toContain("install-1234567890ab");
  });

  it("refuses links from web pages, odd fragments and missing install ids", async () => {
    const { deps } = setup();
    expect((await handleLink(post({ fragment }, { origin: "https://evil.example" }), deps)).status).toBe(403);
    expect((await handleLink(post({ fragment }, { origin: "https://www.youtube.com" }), deps)).status).toBe(403);
    expect((await handleLink(post({ fragment: "p=1&v=abcdefghijk" }), deps)).status).toBe(400);
    expect((await handleLink(post({ fragment: "p=2&n=<script>" }), deps)).status).toBe(400);
    expect((await handleLink(post({ fragment: `p=2&n=${"a".repeat(6000)}` }), deps)).status).toBe(400);
    expect((await handleLink(post("not json"), deps)).status).toBe(400);
    expect((await handleLink(post({ fragment }, { "x-flowq-install": "" }), deps)).status).toBe(400);
  });

  it("caps new links per install per day", async () => {
    const { deps } = setup();
    let last = 0;
    for (let i = 0; i <= linkLimits.installDaily; i++) last = (await handleLink(post({ fragment: `${fragment}${i}` }), deps)).status;
    expect(last).toBe(429);
  });

  it("answers 404 for an unknown id, 400 for a malformed one, 503 without a store", async () => {
    const { deps } = setup();
    expect((await handleLink(get("0123456789abcdef"), deps)).status).toBe(404);
    expect((await handleLink(get("nope"), deps)).status).toBe(400);
    expect((await handleLink(get("0123456789abcdef"), { ...deps, store: null })).status).toBe(503);
  });

  it("answers the extension's preflight with POST allowed", async () => {
    const { deps } = setup();
    const res = await handleLink(new Request("https://flowq.example/api/link", { method: "OPTIONS", headers: { origin: ext } }), deps);
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });
});
