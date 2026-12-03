// The extension's service worker. Its only job: open the My Week side panel when the card on a YouTube page asks
// ("Open My Week" under "⋯"). A content script cannot open the side panel itself; the click's user gesture is
// carried with the message, and chrome.sidePanel.open must be called right away (no await before it) to keep it.
import { weekMessages } from "../features/week/content";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface BackgroundChrome {
  runtime: {
    onMessage: {
      addListener(listener: (message: unknown, sender: { tab?: { id?: number; windowId?: number } }, reply: (a: unknown) => void) => boolean | void): void;
    };
  };
  sidePanel: {
    open(options: { windowId?: number; tabId?: number }): Promise<void>;
    setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
  };
}
const api = chrome as unknown as BackgroundChrome;

// The toolbar icon keeps its popup; the panel opens from the popup's or the card's "Open My Week".
void api.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => undefined);

api.runtime.onMessage.addListener((message, sender, reply) => {
  if ((message as { type?: unknown } | null)?.type !== weekMessages.open) return;
  const windowId = sender.tab?.windowId;
  if (windowId === undefined) return reply({ ok: false });
  api.sidePanel.open({ windowId }).then(
    () => reply({ ok: true }),
    () => reply({ ok: false }),
  );
  return true;
});
