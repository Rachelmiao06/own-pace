// Saving sessions in chrome.storage.local (this computer only). All sessions sit under one key as an
// object keyed by id: there will be a handful, and one key keeps list() to a single read.
import type { PaceSettings, Session, SessionItem } from "../../shared/types";
import { DEFAULT_REST, DEFAULT_SETTINGS, STORAGE_KEY } from "./content";
import { isMode, isRest, isSpeed, normaliseStarts } from "./model";

/** The part of chrome.storage.local the store uses (the global is declared in src/lib/chrome.d.ts). */
export interface StorageAreaLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface SessionStore {
  /** Newest first. */
  list(): Promise<Session[]>;
  load(id: string): Promise<Session | null>;
  /** Stores the session and returns it with `updatedAt` set to now. */
  save(session: Session): Promise<Session>;
  delete(id: string): Promise<void>;
}

/**
 * `area` defaults to chrome.storage.local, read when the store is made; tests pass a fake.
 * `now` is injectable so tests get a fixed updatedAt.
 */
export function createSessionStore(
  area: StorageAreaLike = chrome.storage.local,
  now: () => Date = () => new Date(),
): SessionStore {
  async function readAll(): Promise<Record<string, Session>> {
    const stored = (await area.get(STORAGE_KEY))[STORAGE_KEY];
    const out: Record<string, Session> = {};
    if (stored && typeof stored === "object") {
      for (const value of Object.values(stored as Record<string, unknown>)) {
        const session = toSession(value);
        if (session) out[session.id] = session;
      }
    }
    return out;
  }

  return {
    async list() {
      const all = Object.values(await readAll());
      return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async load(id) {
      return (await readAll())[id] ?? null;
    },
    async save(session) {
      const all = await readAll();
      const saved: Session = { ...session, updatedAt: now().toISOString() };
      all[saved.id] = saved;
      await area.set({ [STORAGE_KEY]: all });
      return saved;
    },
    async delete(id) {
      const all = await readAll();
      if (!(id in all)) return;
      delete all[id];
      await area.set({ [STORAGE_KEY]: all });
    },
  };
}

/**
 * Checks a stored value is a session, repairing small problems (a bad speed falls back to 1x) and
 * dropping what cannot be used. Storage outlives code versions, so it is read with care.
 */
export function toSession(value: unknown): Session | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || v.id === "" || !Array.isArray(v.items)) return null;
  const items = v.items.map(toItem).filter((item): item is SessionItem => item !== null);
  return {
    id: v.id,
    name: typeof v.name === "string" ? v.name : "",
    items,
    updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : new Date(0).toISOString(),
  };
}

function toItem(value: unknown): SessionItem | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.videoId !== "string" || v.videoId === "") return null;
  const s = (v.settings ?? {}) as Record<string, unknown>;
  const settings: PaceSettings = {
    mode: isMode(s.mode) ? s.mode : DEFAULT_SETTINGS.mode,
    speed: isSpeed(s.speed) ? s.speed : DEFAULT_SETTINGS.speed,
    skippedStarts: Array.isArray(s.skippedStarts)
      ? normaliseStarts(s.skippedStarts.filter((n): n is number => typeof n === "number"))
      : [],
  };
  return {
    videoId: v.videoId,
    title: typeof v.title === "string" ? v.title : "",
    settings,
    restAfter: isRest(v.restAfter) ? v.restAfter : DEFAULT_REST,
  };
}
