// Flips YouTube's video picture left-right, so the teacher's left is on the follower's left.
//
// How: while on, one <style> element in the page head holds a rule that flips `#movie_player video`.
// A stylesheet rule, not an inline style on the <video>, because YouTube swaps its <video> element,
// rewrites the video's inline style on resize, and keeps the same page when moving to another video:
// the rule applies to whatever <video> is there now, also in fullscreen. While off, nothing is in the page.

import { mirrorSettings } from "./content";

/** The CSS that flips the video picture. */
export const mirrorCss = `${mirrorSettings.videoSelector} { transform: scaleX(-1) !important; }`;

/** The parts of `document` this feature uses, so tests can pass a small fake. */
export interface MirrorDocument {
  getElementById(id: string): { remove(): void } | null;
  createElement(tag: "style"): { id: string; textContent: string | null };
  head: { appendChild(node: unknown): unknown } | null;
}

/** Turns the mirror on (flips the video picture) or off (removes every trace of it). */
export function setMirror(on: boolean, doc: MirrorDocument = document): void {
  const existing = doc.getElementById(mirrorSettings.styleElementId);
  if (!on) {
    existing?.remove();
    return;
  }
  if (existing || !doc.head) return;
  const style = doc.createElement("style");
  style.id = mirrorSettings.styleElementId;
  style.textContent = mirrorCss;
  doc.head.appendChild(style);
}

/** Whether the mirror is on in this page right now. */
export function isMirrored(doc: MirrorDocument = document): boolean {
  return doc.getElementById(mirrorSettings.styleElementId) !== null;
}

/** The saved choice; the default (off) when nothing is saved, the value is unreadable or storage fails. */
export async function loadMirror(): Promise<boolean> {
  try {
    const stored = await chrome.storage.local.get(mirrorSettings.storageKey);
    const value = stored?.[mirrorSettings.storageKey];
    return typeof value === "boolean" ? value : mirrorSettings.defaultOn;
  } catch {
    return mirrorSettings.defaultOn;
  }
}

/** Remembers the choice for every video (one global setting, this computer only). */
export async function saveMirror(on: boolean): Promise<void> {
  await chrome.storage.local.set({ [mirrorSettings.storageKey]: on });
}

/** Turns the mirror on or off and remembers it. The page changes at once, even if saving fails. */
export async function setAndSaveMirror(on: boolean, doc: MirrorDocument = document): Promise<void> {
  setMirror(on, doc);
  await saveMirror(on);
}

/** Applies the saved choice to this page and returns it. Call once when the content script starts. */
export async function applySavedMirror(doc: MirrorDocument = document): Promise<boolean> {
  const on = await loadMirror();
  setMirror(on, doc);
  return on;
}
