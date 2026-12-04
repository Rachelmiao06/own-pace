// After Unrush is reloaded or updated in chrome://extensions, the copy of this script already running in an open
// YouTube tab is cut off from the extension: every chrome.* call it makes then fails with "Extension context
// invalidated", and Chrome lists each one under the extension's Errors. This notices that once, stops the old copy
// (its card goes; a refresh of the tab brings the new one) and keeps its last failures out of the console.

/** The few page and chrome calls used, so a test can stand in for them. */
export interface OrphanEnv {
  /** chrome.runtime.id: present while the extension is reachable, gone once this copy is cut off. */
  runtimeId(): string | undefined;
  addEventListener(type: "error" | "unhandledrejection", listener: (event: Event) => void): void;
  setInterval(run: () => void, ms: number): number;
  clearInterval(id: number): void;
}

const CUT_OFF = /Extension context invalidated/i;

/** True for an error (or rejection reason) that only says this copy lost its extension. */
export function isCutOffError(reason: unknown): boolean {
  const text = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : String((reason as { message?: unknown } | null)?.message ?? "");
  return CUT_OFF.test(text);
}

/**
 * Watches for the cut-off (every `everyMs`, and at the first failure that says so) and calls `retire` once.
 * Failures that only say "Extension context invalidated" are kept out of the console from then on.
 */
export function retireWhenCutOff(retire: () => void, env: OrphanEnv, everyMs = 2000): void {
  let done = false;
  const stop = (): void => {
    if (done) return;
    done = true;
    env.clearInterval(timer);
    try {
      retire();
    } catch {
      // The old copy is going anyway.
    }
  };
  const quiet = (reason: unknown, event: Event): void => {
    if (!isCutOffError(reason)) return;
    event.preventDefault();
    stop();
  };
  env.addEventListener("unhandledrejection", (e) => quiet((e as PromiseRejectionEvent).reason, e));
  env.addEventListener("error", (e) => quiet((e as ErrorEvent).error ?? (e as ErrorEvent).message, e));
  const timer = env.setInterval(() => {
    if (!env.runtimeId()) stop();
  }, everyMs);
}

/** The real page and chrome. */
export const pageEnv: OrphanEnv = {
  runtimeId: () => {
    try {
      return (globalThis as { chrome?: { runtime?: { id?: string } } }).chrome?.runtime?.id;
    } catch {
      return undefined;
    }
  },
  addEventListener: (type, listener) => window.addEventListener(type, listener),
  setInterval: (run, ms) => window.setInterval(run, ms),
  clearInterval: (id) => window.clearInterval(id),
};
