// The toolbar popup (public/popup.html). On a YouTube video: one big switch that shows and flips the same state as
// the switch on the player. Anywhere else: Unrush, a line, "Find a workout" and Open My Week. Both
// have a Settings link (the options page, where a Gemini key is added).
// Whether the tab is a YouTube video is decided by whether its content script answers. activeTab (granted only on a
// click on the icon, for that tab) lets it also read the address: a YouTube video that does not answer was open before
// Unrush was installed or reloaded, and the popup offers "Refresh page" instead of "Find a workout".
// "Open My Week" asks the service worker to bring the home page forward (or open it) at My Week; on a video,
// "Save to Library" asks the page to add itself; "Schedule" opens a small day picker and asks the page to put itself on
// that day (the card's Schedule, with no need to switch Unrush on or cut the video first).
import { POPUP_MESSAGE } from "../../shared/ids";
import { weekMessages } from "../../features/week/content";
import { popupContent as c } from "./content";
import { isoDay } from "../../features/week/dates";
import { describePopup, popupPicker, readReply, scheduledAt, scheduleNote, type PopupView } from "./view";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface PopupChrome {
  tabs: {
    query(q: { active: boolean; currentWindow: boolean }): Promise<{ id?: number; url?: string }[]>;
    reload(tabId: number): Promise<void>;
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
/** True while the popup offers "Refresh page" (a YouTube video that has no Unrush yet). */
let refreshing = false;

/** Asks the active tab (switching first when `set` is given). Rejects into undefined when nobody listens. */
async function ask(set?: boolean): Promise<unknown> {
  if (tabId === undefined) return undefined;
  const message = set === undefined ? { type: POPUP_MESSAGE } : { type: POPUP_MESSAGE, set };
  return api.tabs.sendMessage(tabId, message).catch(() => undefined);
}

function show(view: PopupView): void {
  videoPart.hidden = view.mode !== "video";
  elsewherePart.hidden = view.mode !== "elsewhere" && view.mode !== "refresh";
  // The refresh state uses the same layout: its line, and the black button refreshes the page.
  refreshing = view.mode === "refresh";
  byId("elsewhere-text").textContent = view.mode === "refresh" ? view.text : c.elsewhere;
  byId("find").textContent = view.mode === "refresh" ? view.button : c.findVideo;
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
byId("find").addEventListener("click", () => {
  if (refreshing && tabId !== undefined) return void api.tabs.reload(tabId).then(() => window.close());
  void open(c.findVideoUrl);
});

/** Where "View My Week" goes after a Schedule: that day, with the new entry ringed (else My Week as it is). */
let viewAt: { date?: string; entry?: string } = {};
const weekLinks = [...document.querySelectorAll<HTMLButtonElement>("[data-week]")];
for (const link of weekLinks) {
  link.textContent = c.openWeek;
  // The service worker brings an open home page forward instead of opening a second one.
  link.addEventListener("click", () => void api.runtime.sendMessage({ type: weekMessages.open, ...viewAt }).finally(() => window.close()));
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
// Schedule: a week of day buttons under the two actions; a day puts the open video on it.
const scheduleBtn = byId<HTMLButtonElement>("schedule");
const picker = byId("picker");
const pickerRange = byId("picker-range");
const pickerPrev = byId<HTMLButtonElement>("picker-prev");
const pickerNext = byId<HTMLButtonElement>("picker-next");
const pickerDays = byId("picker-days");
let pickerOffset = 0;
function drawPicker(): void {
  const week = popupPicker(isoDay(new Date()), pickerOffset);
  pickerRange.textContent = week.label;
  pickerPrev.disabled = !week.canGoBack;
  pickerDays.replaceChildren(
    ...week.days.map((d) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = d.isToday ? "picker-day is-today" : "picker-day";
      b.dataset.day = d.day;
      b.disabled = d.past;
      b.setAttribute("aria-label", d.label);
      const weekday = document.createElement("span");
      weekday.className = "picker-weekday";
      weekday.textContent = d.weekday;
      const date = document.createElement("span");
      date.className = "picker-date";
      date.textContent = d.date;
      b.append(weekday, date);
      return b;
    }),
  );
}
function openPicker(open: boolean): void {
  picker.hidden = !open;
  scheduleBtn.setAttribute("aria-expanded", String(open));
  if (!open) return;
  note.hidden = true;
  drawPicker();
  (pickerDays.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? pickerNext).focus();
}
scheduleBtn.append(c.schedule);
scheduleBtn.setAttribute("aria-label", c.scheduleLabel);
picker.setAttribute("aria-label", c.pickerLabel);
pickerPrev.setAttribute("aria-label", c.prevWeek);
pickerNext.setAttribute("aria-label", c.nextWeek);
scheduleBtn.addEventListener("click", () => openPicker(picker.hidden !== false));
pickerPrev.addEventListener("click", () => {
  pickerOffset = Math.max(0, pickerOffset - 1);
  drawPicker();
});
pickerNext.addEventListener("click", () => {
  pickerOffset += 1;
  drawPicker();
});
pickerDays.addEventListener("click", async (event) => {
  const b = (event.target as Element).closest<HTMLButtonElement>("button.picker-day");
  const day = b?.dataset.day;
  if (!b || !day || b.disabled || tabId === undefined) return;
  for (const x of pickerDays.querySelectorAll<HTMLButtonElement>("button")) x.disabled = true;
  const answer = await api.tabs.sendMessage(tabId, { type: weekMessages.addCurrent, date: day }).catch(() => null);
  openPicker(false);
  note.hidden = false;
  note.textContent = scheduleNote(answer, day);
  // One line says what happened and where to see it: "Scheduled for Sat, Dec 5 · View in My Week →".
  const placed = scheduledAt(answer, day);
  if (placed) {
    viewAt = placed;
    const view = document.createElement("button");
    view.type = "button";
    view.className = "note-link";
    view.textContent = c.viewInWeek;
    view.addEventListener("click", () => void api.runtime.sendMessage({ type: weekMessages.open, ...placed }).finally(() => window.close()));
    note.replaceChildren(document.createTextNode(`${scheduleNote(answer, day)} · `), view);
  }
});

for (const link of document.querySelectorAll<HTMLButtonElement>("[data-settings]")) {
  link.addEventListener("click", () => void api.runtime.openOptionsPage().then(() => window.close()));
}

// Words come from content.ts, so the HTML holds no copy of its own.
byId("switch-label").textContent = c.switchLabel;
byId("brand").textContent = c.brand;
byId("elsewhere-text").textContent = c.elsewhere;
byId("find").textContent = c.findVideo;
for (const link of document.querySelectorAll("[data-settings]")) link.textContent = c.settings;
note.textContent = c.lost;

void (async () => {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  tabId = tab?.id;
  // On a YouTube video the icon opens Unrush beside it (or unfolds the card) and the popup gets out of the way:
  // Schedule, Save to Library, My Week and Settings are all on the card. Anywhere else: Unrush, one line,
  // Find a workout and Open My Week.
  const opened = tabId === undefined ? undefined : await api.tabs.sendMessage(tabId, { type: POPUP_MESSAGE, open: true }).catch(() => undefined);
  if (readReply(opened)) return window.close();
  show(describePopup(opened, tab?.url));
})();
