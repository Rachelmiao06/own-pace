// FlowQ's own cut server (server/ in this repo, deployed on Vercel). With no Gemini key of the user's own, the
// Gemini request goes here instead of to Google, and the server adds Rachel's key. The server keeps each answered
// piece for everyone and caps new pieces per install and per day (server/core.ts).
//
// What is sent: the same request as to Google (public YouTube link, title, channel, length, the prompt) plus a
// random install id, made on first use and kept in chrome.storage.local, which only counts toward the daily cap.
// Nothing about the person.

/** Where the server answers. Empty turns the server route off (the extension then needs the user's own key). */
export const FLOWQ_SERVER_URL = "https://flowq-server.vercel.app/api/piece";

const INSTALL_KEY = "ownPace.installId";

/** A random id for this install, made once. Falls back to a fresh one each time if storage fails. */
export async function installId(): Promise<string> {
  try {
    const stored = await chrome.storage.local.get(INSTALL_KEY);
    const value = stored[INSTALL_KEY];
    if (typeof value === "string" && /^[\w-]{16,64}$/.test(value)) return value;
    const made = crypto.randomUUID();
    await chrome.storage.local.set({ [INSTALL_KEY]: made });
    return made;
  } catch {
    return crypto.randomUUID();
  }
}

/** Short links for routines on the phone (server/core.ts, `handleLink`). */
export const FLOWQ_LINK_URL = "https://flowq-server.vercel.app/api/link";

/**
 * Keeps a routine's whole phone-link fragment on the server and answers its short id, or null when the server is
 * not reachable or refuses (the caller then uses the link that fits on its own). Sent: the fragment (video ids,
 * titles, move names and times, the routine's name) and the install id, which only counts toward a daily cap.
 */
export async function saveLink(fragment: string): Promise<string | null> {
  try {
    const res = await fetch(FLOWQ_LINK_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-flowq-install": await installId() },
      body: JSON.stringify({ fragment }),
    });
    if (!res.ok) return null;
    const id = ((await res.json()) as { id?: unknown }).id;
    return typeof id === "string" && /^[0-9a-f]{16}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** The phone page: a routine's fragment by its short id, or why it could not be read. No chrome.* here. */
export async function readLink(id: string): Promise<{ ok: true; fragment: string } | { ok: false; problem: string }> {
  try {
    const res = await fetch(`${FLOWQ_LINK_URL}?id=${encodeURIComponent(id)}`);
    if (res.status === 404) return { ok: false, problem: "this routine link has expired" };
    if (!res.ok) return { ok: false, problem: `the routine could not be loaded (${res.status})` };
    const fragment = ((await res.json()) as { fragment?: unknown }).fragment;
    return typeof fragment === "string" ? { ok: true, fragment } : { ok: false, problem: "the routine could not be read" };
  } catch {
    return { ok: false, problem: "no connection" };
  }
}
