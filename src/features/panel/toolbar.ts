// The toolbar popup's half on the YouTube page: the popup (src/pages/popup/) sends POPUP_MESSAGE to the active tab,
// and this answers with the switch's state and the video's title, switching first when it was asked to.
import { POPUP_MESSAGE, type PopupReply } from "../../shared/ids";

/** The one chrome.* call used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
export interface MessageChrome {
  runtime: {
    onMessage: {
      addListener(listener: (message: unknown, sender: unknown, reply: (answer: unknown) => void) => void): void;
    };
  };
}

/** What the page can tell and do. `isOn` is null when this page has no video (YouTube home, search). */
export interface PopupLink {
  isOn(): boolean | null;
  setOn(on: boolean): void;
  title(): string;
  /** The toolbar icon on a video that is on: hides the card when it shows, shows it when hidden. */
  toggleCard?(): void;
}

/** The tab title without YouTube's notification count "(3) " and its " - YouTube" ending. */
export function videoTitle(tabTitle: string): string {
  return tabTitle
    .replace(/^\(\d+\+?\)\s*/, "")
    .replace(/\s+-\s+YouTube$/, "")
    .trim();
}

export function answerPopup(link: PopupLink, message: unknown): PopupReply | null {
  const on = link.isOn();
  if (on === null) return null;
  const set = (message as { set?: unknown }).set;
  if (typeof set === "boolean" && set !== on) link.setOn(set);
  // The toolbar icon on a video: opens Unrush there; when it is already on, hides or shows the card.
  if ((message as { open?: unknown }).open === true) {
    if (on) link.toggleCard?.();
    else link.setOn(true);
  }
  return { on: link.isOn() ?? false, title: link.title() };
}

export function listenForPopup(api: MessageChrome, link: PopupLink): void {
  api.runtime.onMessage.addListener((message, _sender, reply) => {
    if ((message as { type?: unknown } | null)?.type !== POPUP_MESSAGE) return;
    reply(answerPopup(link, message));
  });
}
