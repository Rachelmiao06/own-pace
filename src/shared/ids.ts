// Names shared between features. SHARED FILE: say so before changing it.

/** id of the element that holds the panel's shadow root. Playback uses it to leave the panel's own buttons alone. */
export const PANEL_HOST_ID = "own-pace-panel";

/**
 * Message the toolbar popup sends to the active tab: `{ type, set? }`. Without `set` it only asks; with `set` it
 * switches Unrush on (true) or off (false) for the open video. A watch page answers `PopupReply`; any other page
 * answers null or has no content script at all.
 */
export const POPUP_MESSAGE = "unrush:popup";

/** Asks the service worker to open the options page (the card's gear → Settings; content scripts cannot open it). */
export const SETTINGS_MESSAGE = "unrush:settings";

/** A watch page's answer to POPUP_MESSAGE: whether Unrush is on for its video (after `set`) and the video's title. */
export interface PopupReply {
  on: boolean;
  title: string;
}
