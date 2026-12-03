// A stand-in for chrome.storage.local backed by a plain object, for tests. Values are copied, as Chrome does.
import { vi } from "vitest";

export function stubStorage(initial: Record<string, unknown> = {}): Record<string, unknown> {
  const data: Record<string, unknown> = structuredClone(initial);
  const keys = (k: string | string[]) => (Array.isArray(k) ? k : [k]);
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (k: string | string[]) =>
          Object.fromEntries(keys(k).filter((key) => key in data).map((key) => [key, structuredClone(data[key])])),
        set: async (items: Record<string, unknown>) => void Object.assign(data, structuredClone(items)),
        remove: async (k: string | string[]) => keys(k).forEach((key) => delete data[key]),
      },
    },
  });
  return data;
}
