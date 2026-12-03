// The toolbar icon's half on the YouTube page: the service worker (src/pages/home/background.ts) sends
// TOOLBAR_TOGGLE_MESSAGE when the icon is clicked, and this answers whether the page switched Unrush.
import { TOOLBAR_TOGGLE_MESSAGE } from "../../shared/ids";

/** The one chrome.* call used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
export interface MessageChrome {
  runtime: {
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, reply: (answer: unknown) => void) => void): void;
    };
  };
}

/** `toggle` switches Unrush for the open video and returns false when this page has no video to switch. */
export function listenForToolbarIcon(api: MessageChrome, toggle: () => boolean): void {
  api.runtime.onMessage.addListener((message, _sender, reply) => {
    if ((message as { type?: unknown } | null)?.type !== TOOLBAR_TOGGLE_MESSAGE) return;
    reply({ handled: toggle() });
  });
}
