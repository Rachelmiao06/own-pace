// The extension's service worker: clicking the toolbar icon opens the home page in a new tab.
// Needs no permission: chrome.action comes with the manifest's "action" key, and chrome.tabs.create works without
// the "tabs" permission. It does not look for an already open home tab, because that would need "tabs".

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface WorkerChrome {
  action: { onClicked: { addListener(listener: () => void): void } };
  tabs: { create(props: { url: string }): Promise<unknown> };
  runtime: { getURL(path: string): string };
}

export const HOME_PAGE = "home.html";

export function openHome(api: WorkerChrome): Promise<unknown> {
  return api.tabs.create({ url: api.runtime.getURL(HOME_PAGE) });
}

export function start(api: WorkerChrome): void {
  api.action.onClicked.addListener(() => void openHome(api));
}

// In tests there is no chrome; in the extension this runs once when the worker starts.
if (typeof chrome !== "undefined") start(chrome as unknown as WorkerChrome);
