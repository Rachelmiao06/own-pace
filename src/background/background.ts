// The extension's service worker. Its only job: "Open My Week" from the card (a content script cannot open the
// extension's own pages) and from the toolbar popup. It brings an open My Week page forward, or opens one, at
// week.html#my-week (with a day and an entry for the card's "View in My Week"). Needs no permission: tabs.create/update and windows.update work on our own pages, and
// runtime.getContexts finds them.
import { weekMessages, weekSettings } from "../features/week/content";
import { weekPageHash } from "../features/week/links";
import { SETTINGS_MESSAGE } from "../shared/ids";
import { cacheSettings } from "../features/moves/content";
import { editSettings } from "../features/edit";
import { feedSettings } from "../lib/feed";
import { syncFeed } from "../pages/week/plan-feed";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface BackgroundChrome {
  runtime: {
    getURL(path: string): string;
    getContexts(filter: { contextTypes: string[]; documentUrls?: string[] }): Promise<{ tabId: number; windowId: number; documentUrl?: string }[]>;
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, reply: (a: unknown) => void) => boolean | void): void;
    };
  };
  tabs: {
    create(props: { url: string }): Promise<unknown>;
    update(tabId: number, props: { active: boolean; url?: string }): Promise<unknown>;
  };
  windows: { update(windowId: number, props: { focused: boolean }): Promise<unknown> };
  storage: { onChanged: { addListener(listener: (changes: Record<string, unknown>, area: string) => void): void } };
}
const api = chrome as unknown as BackgroundChrome;

/** Opens (or brings forward) the home page at My Week; with a day, on that day with that entry in view. */
export async function openMyWeek(at: { date?: string; entry?: string } = {}): Promise<void> {
  const url = api.runtime.getURL(`week.html${weekPageHash(at)}`);
  const home = api.runtime.getURL("week.html");
  const open = await api.runtime
    .getContexts({ contextTypes: ["TAB"] })
    .then((all) => all.find((c) => c.tabId >= 0 && c.documentUrl?.startsWith(home)))
    .catch(() => undefined);
  if (open) {
    // A new address fragment only: the open page does not reload, it shows that day (hashchange).
    await api.tabs.update(open.tabId, at.date ? { active: true, url } : { active: true });
    await api.windows.update(open.windowId, { focused: true }).catch(() => undefined);
  } else await api.tabs.create({ url });
}

api.runtime.onMessage.addListener((message, _sender, reply) => {
  const m = message as { type?: unknown; date?: unknown; entry?: unknown } | null;
  // The card's gear → Settings: a content script cannot open the options page itself.
  if (m?.type === SETTINGS_MESSAGE) {
    void (chrome as unknown as { runtime: { openOptionsPage(): Promise<void> } }).runtime.openOptionsPage().then(
      () => reply({ ok: true }),
      () => reply({ ok: false }),
    );
    return true;
  }
  if (m?.type !== weekMessages.open) return;
  openMyWeek({ date: typeof m.date === "string" ? m.date : undefined, entry: typeof m.entry === "string" ? m.entry : undefined }).then(
    () => reply({ ok: true }),
    () => reply({ ok: false }),
  );
  return true;
});

// The subscribed FlowQ calendar (2026-12-05): after any change to the plan, a cut or a saved version, wherever it was
// made, the calendar file is sent again (only when it is on and something in it changed). A short wait folds a burst
// of changes (a drag, an import) into one send.
const feedWatch = [weekSettings.storageKey, cacheSettings.keyPrefix, editSettings.storageKeyPrefix];
let feedTimer: ReturnType<typeof setTimeout> | undefined;
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  const keys = Object.keys(changes).filter((k) => k !== feedSettings.storageKey);
  if (!keys.some((k) => feedWatch.some((w) => k === w || k.startsWith(w)))) return;
  clearTimeout(feedTimer);
  feedTimer = setTimeout(() => void syncFeed().catch(() => undefined), 2000);
});
