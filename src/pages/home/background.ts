// The extension's service worker: the toolbar icon.
// On a YouTube video it switches Unrush on or off for that video, like the switch on the player (the icon is drawn as
// the same switch, so that is what people expect). Anywhere else it opens the home page in a new tab.
// Needs no permission: chrome.action comes with the manifest's "action" key, onClicked hands over the tab, and
// chrome.tabs.sendMessage / chrome.tabs.create work by tab id without the "tabs" permission. The worker cannot read the
// tab's address without "tabs", so it asks the tab instead: only a watch page's content script answers "handled".
import { TOOLBAR_TOGGLE_MESSAGE } from "../../shared/ids";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface WorkerChrome {
  action: { onClicked: { addListener(listener: (tab: { id?: number }) => void): void } };
  tabs: {
    create(props: { url: string }): Promise<unknown>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
  runtime: { getURL(path: string): string };
}

export const HOME_PAGE = "home.html";

export function openHome(api: WorkerChrome): Promise<unknown> {
  return api.tabs.create({ url: api.runtime.getURL(HOME_PAGE) });
}

/** Switches Unrush on the tab's video when the tab is a YouTube video page; otherwise opens the home page. */
export async function onIconClick(api: WorkerChrome, tab: { id?: number }): Promise<void> {
  if (tab.id !== undefined) {
    // Rejects when no content script listens (any non-YouTube tab); answers false on YouTube pages without a video.
    const answer = await api.tabs.sendMessage(tab.id, { type: TOOLBAR_TOGGLE_MESSAGE }).catch(() => undefined);
    if ((answer as { handled?: boolean } | undefined)?.handled === true) return;
  }
  await openHome(api);
}

export function start(api: WorkerChrome): void {
  api.action.onClicked.addListener((tab) => void onIconClick(api, tab));
}

// In tests there is no chrome; in the extension this runs once when the worker starts.
if (typeof chrome !== "undefined") start(chrome as unknown as WorkerChrome);
