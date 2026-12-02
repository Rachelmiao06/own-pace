// Pure helpers for the session page: labels and ids. Kept apart from the DOM wiring so they can be tested.
import type { Session } from "../shared/types";
import { sessionText } from "../features/session/content";

/** "Hips (3 videos)". An unnamed session shows the default name. */
export function savedLabel(session: Session): string {
  const n = session.items.length;
  const name = session.name.trim() || sessionText.untitled;
  return `${name} (${n === 1 ? "1 video" : `${n} videos`})`;
}

/** A short random id for a new session; short because it sits in the YouTube address. */
export function newSessionId(random: () => string = () => crypto.randomUUID()): string {
  return random().replace(/-/g, "").slice(0, 12);
}

/** True when two sessions differ in anything the user edits (updatedAt is ignored). */
export function hasChanges(a: Session | null, b: Session): boolean {
  if (!a) return b.items.length > 0 || b.name !== sessionText.untitled;
  return JSON.stringify({ ...a, updatedAt: "" }) !== JSON.stringify({ ...b, updatedAt: "" });
}
