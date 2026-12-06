// The extension's service worker. Its only job: "Open My Week" from the card (a content script cannot open the
// extension's own pages) and from the toolbar popup. It brings an open My Week page forward, or opens one, at
// week.html#my-week (with a day and an entry for the card's "View in My Week"). Needs no permission: tabs.create/update and windows.update work on our own pages, and
// runtime.getContexts finds them.
import { weekMessages } from "../features/week/content";
import { weekPageHash } from "../features/week/links";
import { SETTINGS_MESSAGE } from "../shared/ids";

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
}
const api = chrome as unknown as BackgroundChrome;

/** Opens (or brings forward) the home page at My Week; with a day, on that day with that entry in view. */
export async function openMyWeek(at: { date?: string; entry?: string; video?: string } = {}): Promise<void> {
  const url = api.runtime.getURL(`week.html${weekPageHash(at)}`);
  const home = api.runtime.getURL("week.html");
  const open = await api.runtime
    .getContexts({ contextTypes: ["TAB"] })
    .then((all) => all.find((c) => c.tabId >= 0 && c.documentUrl?.startsWith(home)))
    .catch(() => undefined);
  if (open) {
    // A new address fragment only: the open page does not reload, it shows that day (hashchange).
    await api.tabs.update(open.tabId, at.date || at.video ? { active: true, url } : { active: true });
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
  const video = (m as { video?: unknown }).video;
  openMyWeek({ date: typeof m.date === "string" ? m.date : undefined, entry: typeof m.entry === "string" ? m.entry : undefined, video: typeof video === "string" ? video : undefined }).then(
    () => reply({ ok: true }),
    () => reply({ ok: false }),
  );
  return true;
});
