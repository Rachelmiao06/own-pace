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
