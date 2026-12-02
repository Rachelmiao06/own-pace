// Test doubles shared by the session tests: in-memory storage and a clock that only moves when told.
import type { Clock } from "./runner";
import type { StorageAreaLike } from "./store";

export function fakeStorage(initial: Record<string, unknown> = {}): StorageAreaLike & { data: Record<string, unknown> } {
  // Round-trip through JSON like chrome.storage does, so tests catch values that would not survive.
  const data: Record<string, unknown> = JSON.parse(JSON.stringify(initial));
  return {
    data,
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of list) if (key in data) out[key] = JSON.parse(JSON.stringify(data[key]));
      return out;
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) data[key] = JSON.parse(JSON.stringify(value));
    },
  };
}

export function fakeClock(start = 1_000_000): Clock & { advance(ms: number): void; pending(): number } {
  let now = start;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
    /** Moves time forward, firing timers in order (a timer may add another). */
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let dueId: number | null = null;
        let dueAt = Infinity;
        for (const [id, t] of timers) if (t.at <= end && t.at < dueAt) [dueId, dueAt] = [id, t.at];
        if (dueId === null) break;
        const t = timers.get(dueId)!;
        timers.delete(dueId);
        now = t.at;
        t.fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
}
