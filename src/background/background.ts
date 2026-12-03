// The extension's service worker. Its only job: "Open My Week" from the card (a content script cannot open the
// extension's own pages) and from the toolbar popup. It brings an open home page forward, or opens one, at
// home.html#my-week. Needs no permission: tabs.create/update and windows.update work on our own pages, and
// runtime.getContexts finds them.
import { weekMessages } from "../features/week/content";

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
    update(tabId: number, props: { active: boolean }): Promise<unknown>;
  };
  windows: { update(windowId: number, props: { focused: boolean }): Promise<unknown> };
}
const api = chrome as unknown as BackgroundChrome;

/** The home page, at My Week. */
const WEEK_PAGE = "home.html#my-week";

export async function openMyWeek(): Promise<void> {
  const home = api.runtime.getURL("home.html");
  const open = await api.runtime
    .getContexts({ contextTypes: ["TAB"] })
    .then((all) => all.find((c) => c.tabId >= 0 && c.documentUrl?.startsWith(home)))
    .catch(() => undefined);
  if (open) {
    await api.tabs.update(open.tabId, { active: true });
    await api.windows.update(open.windowId, { focused: true }).catch(() => undefined);
  } else await api.tabs.create({ url: api.runtime.getURL(WEEK_PAGE) });
}

api.runtime.onMessage.addListener((message, _sender, reply) => {
  if ((message as { type?: unknown } | null)?.type !== weekMessages.open) return;
  openMyWeek().then(
    () => reply({ ok: true }),
    () => reply({ ok: false }),
  );
  return true;
});
