// Video titles for the session list, from YouTube's public oEmbed endpoint (no key, no login).
// The extension page needs host permission for https://www.youtube.com/* for this to pass CORS.
import { TITLE_TIMEOUT_MS } from "./content";

export function oembedUrl(videoId: string): string {
  const watch = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  return `https://www.youtube.com/oembed?url=${encodeURIComponent(watch)}&format=json`;
}

/** The title from an oEmbed reply, or null if the reply has none. */
export function readOembedTitle(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const title = (json as Record<string, unknown>).title;
  return typeof title === "string" && title.trim() !== "" ? title.trim() : null;
}

/**
 * Asks oEmbed for a title. Never throws: on any failure (offline, private video, no permission,
 * timeout) it returns null and the list keeps showing the video id.
 */
export async function fetchTitle(
  videoId: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = TITLE_TIMEOUT_MS,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(oembedUrl(videoId), { signal: controller.signal, credentials: "omit" });
    if (!response.ok) return null;
    return readOembedTitle(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
