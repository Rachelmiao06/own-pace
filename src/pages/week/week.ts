// The My Week panel (public/week.html), shown in Chrome's side panel beside YouTube. Step 1: the Unscheduled tray
// and Import from YouTube. The week strip and the session editor are marked empty places for later steps.
// Videos and playlists are read by the content script on a YouTube tab (src/features/week/reader.ts): the panel
// asks the active tab first, then any other tab, and the first YouTube tab answers. No permission beyond sidePanel.
import { loadCut } from "../../features/moves/cache";
import { cacheSettings } from "../../features/moves/content";
import {
  isWeekChange,
  loadWeek,
  parseImportInput,
  saveCutStatuses,
  saveRemoveFromTray,
  saveToTray,
  traySources,
  watchUrl,
  weekMessages,
  weekText,
  type CutStatus,
  type ReadAnswer,
  type ReadRequest,
  type Source,
  type VideoFacts,
  type WeekData,
} from "../../features/week";
import { POPUP_MESSAGE } from "../../shared/ids";
import { weekPageText as t } from "./content";
import { addedLine, describePicker, formatLength, toggleAll } from "./view";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface WeekChrome {
  tabs: {
    query(q: { active?: boolean; currentWindow?: boolean }): Promise<{ id?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    update(tabId: number, props: { url: string }): Promise<unknown>;
    create(props: { url: string }): Promise<unknown>;
  };
  storage: { onChanged: { addListener(l: (changes: Record<string, unknown>, area: string) => void): void } };
}
const api = chrome as unknown as WeekChrome;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  // textContent, never innerHTML: titles come from YouTube and stay plain text.
  if (text !== undefined) node.textContent = text;
  return node;
}

const importBtn = byId<HTMLButtonElement>("import-open");
const importPanel = byId("import");
const importForm = byId<HTMLFormElement>("import-form");
const input = byId<HTMLInputElement>("import-input");
const readBtn = byId<HTMLButtonElement>("import-read");
const importMsg = byId("import-msg");
const picker = byId("picker");
const pickerTitle = byId("picker-title");
const pickerCount = byId("picker-count");
const selectAll = byId<HTMLInputElement>("select-all");
const pickerList = byId("picker-list");
const addBtn = byId<HTMLButtonElement>("picker-add");
const trayList = byId("tray-list");
const trayEmpty = byId("tray-empty");
const trayCount = byId("tray-count");

let week: WeekData | null = null;
let busy = false;
/** The playlist being picked from, and the picked ids. */
let playlist: { videos: VideoFacts[] } | null = null;
let checked = new Set<string>();
/** Tray rows to light up briefly after they were added. */
let fresh = new Set<string>();

// --- Asking a YouTube tab ---------------------------------------------------------------

function isAnswer(a: unknown): a is ReadAnswer {
  return typeof a === "object" && a !== null && typeof (a as { ok?: unknown }).ok === "boolean";
}

/** Asks the active tab, then every other tab, until a YouTube tab answers. null when none does. */
async function askYouTube(request: ReadRequest): Promise<ReadAnswer | null> {
  const [active] = await api.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  const all = await api.tabs.query({}).catch(() => []);
  const ids = [...new Set([active?.id, ...all.map((tab) => tab.id)])].filter((id): id is number => typeof id === "number");
  for (const id of ids) {
    const answer = await api.tabs.sendMessage(id, request).catch(() => undefined);
    if (isAnswer(answer)) return answer;
  }
  return null;
}

// --- Import ---------------------------------------------------------------------------

function say(text: string, tone: "info" | "problem" | "done" = "info"): void {
  importMsg.textContent = text;
  importMsg.dataset.tone = tone;
  importMsg.hidden = text === "";
}

function setBusy(on: boolean, label: string = t.reading): void {
  busy = on;
  readBtn.disabled = on;
  input.disabled = on;
  readBtn.textContent = on ? label : t.importRead;
  importPanel.setAttribute("aria-busy", String(on));
}

function openImport(open: boolean): void {
  importPanel.hidden = !open;
  importBtn.setAttribute("aria-expanded", String(open));
  if (open) input.focus();
  else {
    closePicker();
    say("");
  }
}

function closePicker(): void {
  playlist = null;
  checked = new Set();
  picker.hidden = true;
  pickerList.replaceChildren();
}

const inWeekIds = (): Set<string> => new Set(Object.keys(week?.sources ?? {}));

async function readInput(): Promise<void> {
  if (busy) return;
  const target = parseImportInput(input.value);
  closePicker();
  if (target.kind === "refused") return say(target.problem, "problem");
  setBusy(true, target.kind === "playlist" ? t.readingPlaylist : t.reading);
  say("");
  try {
    const request: ReadRequest =
      target.kind === "video"
        ? { type: weekMessages.read, kind: "video", videoId: target.videoId }
        : { type: weekMessages.read, kind: "playlist", listId: target.listId };
    let answer = await askYouTube(request);
    if (!answer) return say(weekText.noYouTubeTab, "problem");
    // A playlist we cannot read, pasted from inside one of its videos: that video is still worth adding.
    let onlyThisVideo = target.kind === "video" && target.fromMix === true;
    if (!answer.ok && target.kind === "playlist" && target.videoId) {
      const video = await askYouTube({ type: weekMessages.read, kind: "video", videoId: target.videoId });
      if (video?.ok) {
        answer = video;
        onlyThisVideo = true;
      }
    }
    if (!answer.ok) return say(answer.problem, "problem");
    if (answer.kind === "video") {
      // One video goes straight into the tray: pasting its link already said "this one".
      const result = await saveToTray([answer.video]);
      week = await loadWeek();
      if (result.added.length) {
        fresh = new Set(result.added);
        say(onlyThisVideo ? t.addedOnlyThis(answer.video.title) : t.addedOne(answer.video.title), "done");
        input.value = "";
      } else say(t.alreadyOne(answer.video.title), "info");
      renderTray();
      return;
    }
    playlist = { videos: answer.videos };
    pickerTitle.textContent = answer.title || t.importHeading;
    pickerCount.textContent = t.playlistCount(answer.videos.length, answer.truncated);
    renderPicker();
  } finally {
    setBusy(false);
  }
}

function renderPicker(): void {
  if (!playlist) return;
  const view = describePicker(playlist.videos, inWeekIds(), checked);
  picker.hidden = false;
  selectAll.checked = view.selectAll === "on";
  selectAll.indeterminate = view.selectAll === "mixed";
  selectAll.disabled = !view.anyPickable;
  addBtn.textContent = view.addLabel;
  addBtn.disabled = view.picked === 0;
  if (!view.anyPickable) say(t.allInMyWeek, "info");
  // Rows are built once per playlist and then only updated, so a long list scrolls and clicks smoothly.
  if (pickerList.childElementCount !== view.rows.length) {
    pickerList.replaceChildren(
      ...view.rows.map((row) => {
        const li = el("li", "pick");
        li.dataset.id = row.video.videoId;
        const label = el("label", "pick-label");
        const box = el("input");
        box.type = "checkbox";
        box.value = row.video.videoId;
        const text = words(row.video.title, row.video.channel);
        text.append(el("span", "pick-mark"));
        label.append(box, thumb(row.video.thumbnailUrl, row.length), text);
        li.append(label);
        return li;
      }),
    );
  }
  view.rows.forEach((row, i) => {
    const li = pickerList.children[i] as HTMLElement;
    const box = li.querySelector("input") as HTMLInputElement;
    box.checked = row.checked || row.inWeek;
    box.disabled = row.locked;
    li.classList.toggle("is-in", row.locked);
    li.classList.toggle("is-checked", row.checked);
    const mark = li.querySelector(".pick-mark") as HTMLElement;
    mark.textContent = row.inWeek ? t.inMyWeek : row.tooShort ? t.tooShort : "";
    mark.hidden = !row.locked;
  });
}

async function addPicked(): Promise<void> {
  if (!playlist || busy || checked.size === 0) return;
  const videos = playlist.videos.filter((v) => checked.has(v.videoId));
  busy = true;
  addBtn.disabled = true;
  try {
    const result = await saveToTray(videos);
    week = await loadWeek();
    fresh = new Set(result.added);
    // Done with this playlist: the picker closes and the new rows light up in the tray just below.
    closePicker();
    input.value = "";
    say(addedLine(result.added.length, result.already.length), "done");
    renderTray();
  } finally {
    busy = false;
  }
}

// --- The tray -------------------------------------------------------------------------

function thumb(url: string, length: string): HTMLElement {
  const box = el("span", "thumb");
  const img = el("img");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.src = url;
  img.addEventListener("error", () => img.classList.add("is-broken"), { once: true });
  box.append(img);
  if (length) box.append(el("span", "badge", length));
  return box;
}

function words(title: string, channel: string): HTMLElement {
  const box = el("span", "words");
  const titleEl = el("span", "title", title);
  titleEl.title = title;
  box.append(titleEl);
  if (channel) box.append(el("span", "channel", channel));
  return box;
}

function trayRow(source: Source): HTMLElement {
  const li = el("li", "source");
  li.dataset.id = source.videoId;
  if (fresh.has(source.videoId)) li.classList.add("is-fresh");
  const open = el("button", "source-open");
  open.type = "button";
  open.setAttribute("aria-label", t.openVideo(source.title));
  const text = words(source.title, source.channel);
  // The cut status sits under the title, so the title keeps the width in a narrow panel.
  text.append(el("span", `cut-status is-${source.cutStatus}`, source.cutStatus === "cut" ? t.cut : t.notCut));
  open.append(thumb(source.thumbnailUrl, formatLength(source.durationSeconds)), text);
  open.addEventListener("click", () => void openVideo(source.videoId));
  const remove = el("button", "source-remove", "×");
  remove.type = "button";
  remove.title = t.remove;
  remove.setAttribute("aria-label", t.removeLabel(source.title));
  remove.addEventListener("click", () => void saveRemoveFromTray(source.videoId).then(refresh));
  li.append(open, remove);
  return li;
}

function renderTray(): void {
  const sources = week ? traySources(week) : [];
  trayCount.textContent = sources.length ? String(sources.length) : "";
  trayEmpty.hidden = sources.length > 0;
  trayList.replaceChildren(...sources.map(trayRow));
  if (fresh.size) {
    trayList.querySelector(".is-fresh")?.scrollIntoView({ block: "nearest" });
    // The light fades on its own (CSS); the set is cleared so a redraw does not light them again.
    fresh = new Set();
  }
}

/**
 * Opens a tray video beside the panel: in the active tab when it is a YouTube tab (our content script answers
 * there), else in a new tab, so a page the user was reading is never replaced.
 */
async function openVideo(videoId: string): Promise<void> {
  const [active] = await api.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  const isYouTube =
    active?.id !== undefined && (await api.tabs.sendMessage(active.id, { type: POPUP_MESSAGE }).then(() => true, () => false));
  if (isYouTube) await api.tabs.update(active.id!, { url: watchUrl(videoId) }).catch(() => undefined);
  else await api.tabs.create({ url: watchUrl(videoId) });
}

/** Marks tray videos cut once their moves have been cut on YouTube (the moves feature remembers each cut). */
async function updateCutStatuses(): Promise<void> {
  if (!week) return;
  const statuses: Record<string, CutStatus> = {};
  await Promise.all(
    week.unscheduled.map(async (id) => {
      const cut = await loadCut(id).catch(() => null);
      statuses[id] = cut && cut.list.moves.length > 0 ? "cut" : "not-cut";
    }),
  );
  const next = await saveCutStatuses(statuses);
  if (next !== week) {
    week = next;
    renderTray();
  }
}

async function refresh(): Promise<void> {
  week = await loadWeek();
  renderTray();
  renderPicker();
  void updateCutStatuses();
}

// --- Wiring -----------------------------------------------------------------------------

// Words come from content.ts, so the HTML holds no copy of its own.
byId("week-title").textContent = t.title;
importBtn.querySelector(".label")!.textContent = t.importButton;
byId("import-heading").textContent = t.importHeading;
byId("import-hint").textContent = t.importHint;
byId("import-close").textContent = t.importClose;
input.placeholder = t.importPlaceholder;
readBtn.textContent = t.importRead;
byId("select-all-label").textContent = t.selectAll;
byId("tray-title").textContent = t.unscheduled;
trayEmpty.textContent = t.trayEmpty;
byId("week-placeholder").textContent = t.weekPlaceholder;
byId("editor-placeholder").textContent = t.editorPlaceholder;
byId("week-slot").setAttribute("aria-label", t.weekLabel);
byId("editor-slot").setAttribute("aria-label", t.editorLabel);

importBtn.addEventListener("click", () => openImport(importBtn.getAttribute("aria-expanded") !== "true"));
byId("import-close").addEventListener("click", () => openImport(false));
importForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void readInput();
});
// A pasted link is read at once: no need to press Read.
input.addEventListener("paste", () => setTimeout(() => void readInput(), 0));
input.addEventListener("input", () => {
  if (!busy && importMsg.dataset.tone === "problem") say("");
});
pickerList.addEventListener("change", (event) => {
  const box = event.target as HTMLInputElement;
  if (box.type !== "checkbox") return;
  if (box.checked) checked.add(box.value);
  else checked.delete(box.value);
  renderPicker();
});
selectAll.addEventListener("change", () => {
  if (!playlist) return;
  checked = toggleAll(playlist.videos, inWeekIds(), checked);
  renderPicker();
});
addBtn.addEventListener("click", () => void addPicked());
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !importPanel.hidden) openImport(false);
});

// The card's "Add to My Week" and other pages change the same storage: the panel follows.
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (isWeekChange(changes)) {
    void loadWeek().then((w) => {
      week = w;
      renderTray();
      renderPicker();
    });
  } else if (Object.keys(changes).some((key) => key.startsWith(cacheSettings.keyPrefix))) void updateCutStatuses();
});

void refresh().then(() => document.body.setAttribute("data-ready", "true"));
