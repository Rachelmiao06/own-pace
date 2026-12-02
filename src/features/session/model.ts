// Pure edits on a Session. Each returns a new object, so the page can keep one value and re-render it.
import { SPEEDS, type PaceMode, type PaceSettings, type Session, type SessionItem, type Speed } from "../../shared/types";
import { DEFAULT_REST, DEFAULT_SETTINGS, REST_CHOICES, sessionText } from "./content";

/** A fresh, empty session. `id` comes from the caller so tests can pass a fixed one. */
export function createSession(id: string, now: Date, name = sessionText.untitled): Session {
  return { id, name, items: [], updatedAt: now.toISOString() };
}

/** A new item with the default pace (Wait for me, 1x, nothing skipped) and the default rest. */
export function createItem(videoId: string, title = ""): SessionItem {
  return { videoId, title, settings: { ...DEFAULT_SETTINGS, skippedStarts: [] }, restAfter: DEFAULT_REST };
}

export function addVideos(session: Session, videoIds: string[]): Session {
  return { ...session, items: [...session.items, ...videoIds.map((id) => createItem(id))] };
}

/** Moves the item at `index` one place up (-1) or down (+1). Out of range does nothing. */
export function moveItem(session: Session, index: number, direction: -1 | 1): Session {
  const target = index + direction;
  if (index < 0 || index >= session.items.length || target < 0 || target >= session.items.length) return session;
  const items = [...session.items];
  [items[index], items[target]] = [items[target], items[index]];
  return { ...session, items };
}

export function removeItem(session: Session, index: number): Session {
  if (index < 0 || index >= session.items.length) return session;
  return { ...session, items: session.items.filter((_, i) => i !== index) };
}

export interface ItemChange {
  title?: string;
  mode?: PaceMode;
  speed?: Speed;
  restAfter?: number;
  skippedStarts?: number[];
}

/** Changes one item's settings. Values outside the allowed choices are ignored rather than stored. */
export function updateItem(session: Session, index: number, change: ItemChange): Session {
  const old = session.items[index];
  if (!old) return session;
  const settings: PaceSettings = { ...old.settings };
  if (change.mode && isMode(change.mode)) settings.mode = change.mode;
  if (change.speed !== undefined && isSpeed(change.speed)) settings.speed = change.speed;
  if (change.skippedStarts) settings.skippedStarts = normaliseStarts(change.skippedStarts);
  const item: SessionItem = { ...old, settings };
  if (change.title !== undefined) item.title = change.title;
  if (change.restAfter !== undefined && isRest(change.restAfter)) item.restAfter = change.restAfter;
  const items = [...session.items];
  items[index] = item;
  return { ...session, items };
}

export function renameSession(session: Session, name: string): Session {
  return { ...session, name };
}

/** What the list shows for an item: its title once known, else the video id. */
export function itemLabel(item: SessionItem): string {
  return item.title.trim() !== "" ? item.title : item.videoId;
}

export function isMode(value: unknown): value is PaceMode {
  return value === "wait" || value === "flow" || value === "play";
}

export function isSpeed(value: unknown): value is Speed {
  return SPEEDS.includes(value as Speed);
}

export function isRest(value: unknown): value is number {
  return REST_CHOICES.includes(value as (typeof REST_CHOICES)[number]);
}

/** Sorted, de-duplicated, finite and not negative, so two saves of the same skips compare equal. */
export function normaliseStarts(starts: number[]): number[] {
  return [...new Set(starts.filter((s) => Number.isFinite(s) && s >= 0))].sort((a, b) => a - b);
}
