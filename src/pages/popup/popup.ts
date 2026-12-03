// The toolbar popup (public/popup.html). On a YouTube video: one big switch that shows and flips the same state as
// the switch on the player. Anywhere else: a line, "Find a follow-along video" and the practice page link. Both
// have a Settings link (the options page, where a Gemini key is added).
// Needs no permission: tabs.query gives the active tab's id (not its address), and tabs.sendMessage / tabs.create work
// by id. Whether the tab is a YouTube video is decided by whether its content script answers, not by the URL.
// "Open My Week" asks the service worker to bring the home page forward (or open it) at My Week; on a video,
// "Add this video to My Week" asks the page to add itself.
import { POPUP_MESSAGE } from "../../shared/ids";
import { weekMessages } from "../../features/week/content";
import { popupContent as c } from "./content";
import { describePopup, readReply, type PopupView } from "./view";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface PopupChrome {
  tabs: {
    query(q: { active: boolean; currentWindow: boolean }): Promise<{ id?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    create(props: { url: string }): Promise<unknown>;
  };
  runtime: { getURL(path: string): string; openOptionsPage(): Promise<void>; sendMessage(message: unknown): Promise<unknown> };
}
const api = chrome as unknown as PopupChrome;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const videoPart = byId("video");
const elsewherePart = byId("elsewhere");
const toggle = byId<HTMLButtonElement>("switch");
const title = byId("title");
const note = byId("note");

let tabId: number | undefined;

/** Asks the active tab (switching first when `set` is given). Rejects into undefined when nobody listens. */
async function ask(set?: boolean): Promise<unknown> {
  if (tabId === undefined) return undefined;
  const message = set === undefined ? { type: POPUP_MESSAGE } : { type: POPUP_MESSAGE, set };
  return api.tabs.sendMessage(tabId, message).catch(() => undefined);
}

function show(view: PopupView): void {
  videoPart.hidden = view.mode !== "video";
  elsewherePart.hidden = view.mode !== "elsewhere";
  if (view.mode === "video") {
    toggle.setAttribute("aria-checked", String(view.on));
    title.textContent = view.title;
    title.title = view.title;
  }
  document.body.dataset.ready = view.mode;
}

async function open(url: string): Promise<void> {
  await api.tabs.create({ url });
  window.close();
}

toggle.addEventListener("click", async () => {
  const wanted = toggle.getAttribute("aria-checked") !== "true";
  const reply = readReply(await ask(wanted));
  note.hidden = reply !== null;
  note.textContent = c.lost;
  if (reply) show(describePopup(reply));
});
byId("find").addEventListener("click", () => void open(c.findVideoUrl));

for (const link of document.querySelectorAll<HTMLButtonElement>("[data-week]")) {
  link.textContent = c.openWeek;
  // The service worker brings an open home page forward instead of opening a second one.
  link.addEventListener("click", () => void api.runtime.sendMessage({ type: weekMessages.open }).finally(() => window.close()));
}
const addBtn = byId<HTMLButtonElement>("add-week");
addBtn.textContent = c.addToWeek;
addBtn.addEventListener("click", async () => {
  if (tabId === undefined) return;
  addBtn.disabled = true;
  const answer = (await api.tabs.sendMessage(tabId, { type: weekMessages.addCurrent }).catch(() => null)) as { ok?: boolean; added?: boolean } | null;
  addBtn.disabled = false;
  note.hidden = false;
  note.textContent = !answer?.ok ? c.addFailed : answer.added ? c.added : c.already;
});
for (const link of document.querySelectorAll<HTMLButtonElement>("[data-settings]")) {
  link.addEventListener("click", () => void api.runtime.openOptionsPage().then(() => window.close()));
}

// Words come from content.ts, so the HTML holds no copy of its own.
byId("switch-label").textContent = c.switchLabel;
byId("elsewhere-text").textContent = c.elsewhere;
byId("find").textContent = c.findVideo;
for (const link of document.querySelectorAll("[data-settings]")) link.textContent = c.settings;
note.textContent = c.lost;

void (async () => {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  tabId = tab?.id;
  show(describePopup(await ask()));
})();
