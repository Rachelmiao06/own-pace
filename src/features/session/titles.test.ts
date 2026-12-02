import { describe, expect, it } from "vitest";
import { fetchTitle, oembedUrl, readOembedTitle } from "./titles";

describe("titles", () => {
  it("builds the oEmbed address", () => {
    expect(oembedUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ&format=json",
    );
  });

  it("reads the title or null", () => {
    expect(readOembedTitle({ title: " Yoga for stiff hips " })).toBe("Yoga for stiff hips");
    expect(readOembedTitle({ title: "" })).toBeNull();
    expect(readOembedTitle({})).toBeNull();
    expect(readOembedTitle(null)).toBeNull();
  });

  it("returns the title from a good reply", async () => {
    const fake = (async () => new Response(JSON.stringify({ title: "Hips" }), { status: 200 })) as typeof fetch;
    expect(await fetchTitle("dQw4w9WgXcQ", fake)).toBe("Hips");
  });

  it("returns null on an error status, a network failure or a timeout", async () => {
    const notFound = (async () => new Response("Not Found", { status: 404 })) as typeof fetch;
    const offline = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    const hangs = ((_url: string, init?: RequestInit) =>
      new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    expect(await fetchTitle("x", notFound)).toBeNull();
    expect(await fetchTitle("x", offline)).toBeNull();
    expect(await fetchTitle("x", hangs, 10)).toBeNull();
  });
});
