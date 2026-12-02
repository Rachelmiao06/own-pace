// The few chrome.* APIs this extension uses, declared by hand so no dependency is needed.
// Only what is listed here may be called. Add a line when a new API is really used.

interface OwnPaceStorageArea {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

declare const chrome: {
  storage: {
    /** Stored on this computer only; not synced to the user's Google account. */
    local: OwnPaceStorageArea;
  };
};
