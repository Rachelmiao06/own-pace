// My Week on the home page (public/home.html, section "my-week"): the planning place. Step 1 (issue #70):
// Import from YouTube, sessions of whole videos, and the Unscheduled tray. The week strip's days and the session
// editor are marked places for later steps. The YouTube card stays the place to edit moves and to practise.
// Videos and playlists are read by the content script on a YouTube tab (src/features/week/reader.ts): this page
// asks every tab, and the first YouTube tab answers. No permission needed.
import { loadCut } from "../../features/moves/cache";
import { cacheSettings } from "../../features/moves/content";
import { wiringSettings } from "../../features/panel/content";
import { readMyVersions } from "../../features/panel/my-versions";
import {
  isWeekChange,
  listSessions,
  loadWeek,
  parseImportInput,
  saveCutStatuses,
  saveDeleteSession,
  saveNewSession,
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
import { weekPageText as t } from "./my-week-content";
import { addedLine, describePicker, describeSession, formatLength, pickedInOrder, toggleAll } from "./my-week-view";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface WeekChrome {
  tabs: {
    query(q: Record<string, never>): Promise<{ id?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    create(props: { url: string }): Promise<unknown>;
  };
  storage: { onChanged: { addListener(l: (changes: Record<string, unknown>, area: string) => void): void } };
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  // textContent, never innerHTML: titles come from YouTube and stay plain text.
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The days of this week, Monday first, for the (empty) week strip: "Mon", "1 Dec". */
function thisWeek(now: Date): { day: string; date: string; today: boolean }[] {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      day: d.toLocaleDateString("en-GB", { weekday: "short" }),
      date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      today: d.toDateString() === now.toDateString(),
    };
  });
}

export function mountMyWeek(): void {
  const api = chrome as unknown as WeekChrome;
  const importBtn = byId<HTMLButtonElement>("mw-import-open");
  const importPanel = byId("mw-import");
  const importForm = byId<HTMLFormElement>("mw-import-form");
  const input = byId<HTMLInputElement>("mw-import-input");
  const readBtn = byId<HTMLButtonElement>("mw-import-read");
  const importMsg = byId("mw-import-msg");
  const picker = byId("mw-picker");
  const pickerTitle = byId("mw-picker-title");
  const pickerCount = byId("mw-picker-count");
  const selectAll = byId<HTMLInputElement>("mw-select-all");
  const pickerList = byId("mw-picker-list");
  const sessionBtn = byId<HTMLButtonElement>("mw-add-session");
  const trayBtn = byId<HTMLButtonElement>("mw-add-tray");
  const trayList = byId("mw-tray-list");
  const trayEmpty = byId("mw-tray-empty");
  const trayCount = byId("mw-tray-count");
  const sessionList = byId("mw-session-list");
  const sessionsEmpty = byId("mw-sessions-empty");

  let week: WeekData | null = null;
  /** Videos with a saved "my version" (edited moves). */
  let versions = new Set<string>();
  let busy = false;
  /** What is being picked from (a playlist or several links), its suggested session name, and the picked ids. */
  let list: { videos: VideoFacts[]; name: string } | null = null;
  let checked = new Set<string>();
  /** Rows and sessions to light up briefly after they were added. */
  let fresh = new Set<string>();

  // --- Asking a YouTube tab -------------------------------------------------------------

  const isAnswer = (a: unknown): a is ReadAnswer =>
    typeof a === "object" && a !== null && typeof (a as { ok?: unknown }).ok === "boolean";

  /** Asks each open tab until a YouTube tab answers (this page is a tab too, and never answers). null when none. */
  async function askYouTube(request: ReadRequest): Promise<ReadAnswer | null> {
    const tabs = await api.tabs.query({}).catch(() => []);
    for (const id of tabs.map((tab) => tab.id).filter((id): id is number => typeof id === "number")) {
      const answer = await api.tabs.sendMessage(id, request).catch(() => undefined);
      if (isAnswer(answer)) return answer;
    }
    return null;
  }

  // --- Import -----------------------------------------------------------------------------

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
    list = null;
    checked = new Set();
    picker.hidden = true;
    pickerList.replaceChildren();
  }

  const inWeekIds = (): Set<string> => new Set(Object.keys(week?.sources ?? {}));

  function showPicker(videos: VideoFacts[], title: string, count: string, name: string, tickAll: boolean): void {
    list = { videos, name };
    checked = tickAll ? toggleAll(videos, new Set()) : new Set();
    pickerTitle.textContent = title;
    pickerCount.textContent = count;
    renderPicker();
  }

  async function readInput(): Promise<void> {
    if (busy) return;
    const target = parseImportInput(input.value);
    closePicker();
    if (target.kind === "refused") return say(target.problem, "problem");
    const label = target.kind === "playlist" ? t.readingPlaylist : target.kind === "videos" ? t.readingLinks(target.videoIds.length) : t.reading;
    setBusy(true, label);
    say("");
    try {
      if (target.kind === "videos") {
        // Several links: read them all, then pick (all ticked) and add them together.
        const answers = await Promise.all(
          target.videoIds.map((videoId) => askYouTube({ type: weekMessages.read, kind: "video", videoId })),
        );
        if (answers.every((a) => a === null)) return say(weekText.noYouTubeTab, "problem");
        const videos = answers.flatMap((a) => (a?.ok && a.kind === "video" ? [a.video] : []));
        const skipped = target.skipped + (answers.length - videos.length);
        if (videos.length === 0) return say(weekText.videoUnreadable, "problem");
        showPicker(videos, t.linksTitle(videos.length), skipped ? t.skipped(skipped).replace(/^ · /, "") : "", "", true);
        return;
      }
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
        renderWeek();
        return;
      }
      showPicker(answer.videos, answer.title || t.importHeading, t.playlistCount(answer.videos.length, answer.truncated), answer.title, false);
    } finally {
      setBusy(false);
    }
  }

  function renderPicker(): void {
    if (!list) return;
    const view = describePicker(list.videos, inWeekIds(), checked, versions);
    picker.hidden = false;
    selectAll.checked = view.selectAll === "on";
    selectAll.indeterminate = view.selectAll === "mixed";
    selectAll.disabled = !view.anyPickable;
    sessionBtn.textContent = view.sessionLabel;
    sessionBtn.disabled = view.picked === 0;
    trayBtn.disabled = view.picked === 0;
    trayBtn.setAttribute("aria-label", t.addToTrayLabel(view.picked));
    // Rows are built once per list and then only updated, so a long list scrolls and clicks smoothly.
    if (pickerList.childElementCount !== view.rows.length) {
      pickerList.replaceChildren(
        ...view.rows.map((row) => {
          const li = el("li", "pick");
          const label = el("label", "pick-label");
          const box = el("input");
          box.type = "checkbox";
          box.value = row.video.videoId;
          const text = words(row.video.title, row.video.channel);
          text.append(el("span", "pick-mark"));
          // The ticked video's place in a new session (1, 2, 3…), beside its box.
          const order = el("span", "pick-order");
          order.setAttribute("aria-hidden", "true");
          label.append(box, order, thumb(row.video.thumbnailUrl, row.length, row.hasVersion), text);
          li.append(label);
          return li;
        }),
      );
    }
    view.rows.forEach((row, i) => {
      const li = pickerList.children[i] as HTMLElement;
      const box = li.querySelector("input") as HTMLInputElement;
      box.checked = row.checked;
      box.disabled = row.tooShort;
      li.classList.toggle("is-locked", row.tooShort);
      li.classList.toggle("is-checked", row.checked);
      (li.querySelector(".pick-order") as HTMLElement).textContent = row.order ? String(row.order) : "";
      const mark = li.querySelector(".pick-mark") as HTMLElement;
      mark.textContent = row.tooShort ? t.tooShort : row.inWeek ? t.inMyWeek : "";
      mark.hidden = mark.textContent === "";
    });
  }

  async function addPicked(as: "session" | "tray"): Promise<void> {
    if (!list || busy) return;
    const videos = pickedInOrder(list.videos, checked);
    if (videos.length === 0) return;
    busy = true;
    sessionBtn.disabled = trayBtn.disabled = true;
    try {
      if (as === "session") {
        const { session } = await saveNewSession(videos, list.name);
        fresh = new Set([session.id]);
        say(t.sessionMade(session.name, session.sourceIds.length), "done");
      } else {
        const result = await saveToTray(videos);
        fresh = new Set(result.added);
        say(addedLine(result.added.length, result.already.length), "done");
      }
      week = await loadWeek();
      // Done with this list: the picker closes and what was added lights up below.
      closePicker();
      input.value = "";
      renderWeek();
    } finally {
      busy = false;
    }
  }

  // --- Videos, sessions, the tray --------------------------------------------------------

  function thumb(url: string, length: string, hasVersion: boolean): HTMLElement {
    const box = el("span", "mw-thumb");
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.src = url;
    img.addEventListener("error", () => img.classList.add("is-broken"), { once: true });
    box.append(img);
    if (length) box.append(el("span", "mw-length", length));
    if (hasVersion) {
      const badge = el("span", "mw-version", t.myVersion);
      badge.title = t.myVersionLabel;
      box.append(badge);
    }
    return box;
  }

  function words(title: string, channel: string): HTMLElement {
    const box = el("span", "mw-words");
    const titleEl = el("span", "mw-title", title);
    titleEl.title = title;
    box.append(titleEl);
    if (channel) box.append(el("span", "mw-channel", channel));
    return box;
  }

  function openVideo(videoId: string): void {
    void api.tabs.create({ url: watchUrl(videoId) });
  }

  function trayRow(source: Source): HTMLElement {
    const li = el("li", "mw-source");
    li.dataset.id = source.videoId;
    if (fresh.has(source.videoId)) li.classList.add("is-fresh");
    const open = el("button", "mw-source-open");
    open.type = "button";
    open.setAttribute("aria-label", t.openVideo(source.title));
    const text = words(source.title, source.channel);
    text.append(cutStatus(source));
    open.append(thumb(source.thumbnailUrl, formatLength(source.durationSeconds), versions.has(source.videoId)), text);
    open.addEventListener("click", () => openVideo(source.videoId));
    const remove = el("button", "mw-remove", "×");
    remove.type = "button";
    remove.title = t.remove;
    remove.setAttribute("aria-label", t.removeLabel(source.title));
    remove.addEventListener("click", () => void saveRemoveFromTray(source.videoId).then(refresh));
    li.append(open, remove);
    return li;
  }

  const cutStatus = (source: Source): HTMLElement =>
    el("span", `mw-cut is-${source.cutStatus}`, source.cutStatus === "cut" ? t.cut : t.notCut);

  function sessionCard(id: string): HTMLElement | null {
    const session = week?.sessions[id];
    if (!week || !session) return null;
    const card = describeSession(session, week.sources, versions);
    const li = el("li", "mw-session");
    li.dataset.id = id;
    if (fresh.has(id)) li.classList.add("is-fresh");
    const head = el("div", "mw-session-head");
    const names = el("div", "mw-session-names");
    names.append(el("span", "mw-session-name", card.name), el("span", "mw-session-meta", card.meta));
    const del = el("button", "mw-text-btn", t.deleteSession);
    del.type = "button";
    del.setAttribute("aria-label", t.deleteSessionLabel(card.name));
    del.addEventListener("click", () => void saveDeleteSession(id).then(refresh));
    head.append(names, del);
    const strip = el("ol", "mw-strip");
    for (const v of card.videos) {
      const item = el("li", "mw-strip-item");
      const open = el("button", "mw-strip-open");
      open.type = "button";
      open.setAttribute("aria-label", t.openVideo(v.source.title));
      open.addEventListener("click", () => openVideo(v.source.videoId));
      const place = el("span", "mw-place", String(v.place));
      const text = words(v.source.title, "");
      text.append(cutStatus(v.source));
      open.append(place, thumb(v.source.thumbnailUrl, v.length, v.hasVersion), text);
      item.append(open);
      strip.append(item);
    }
    li.append(head, strip);
    return li;
  }

  function renderWeek(): void {
    const sources = week ? traySources(week) : [];
    trayCount.textContent = sources.length ? String(sources.length) : "";
    trayEmpty.hidden = sources.length > 0;
    trayList.replaceChildren(...sources.map(trayRow));
    const sessions = week ? listSessions(week) : [];
    sessionsEmpty.hidden = sessions.length > 0;
    sessionList.replaceChildren(...sessions.map((s) => sessionCard(s.id)).filter((x): x is HTMLElement => x !== null));
    if (fresh.size) {
      document.querySelector("#my-week .is-fresh")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      // The light fades on its own (CSS); the set is cleared so a redraw does not light them again.
      fresh = new Set();
    }
  }

  /** Marks videos cut once their moves have been cut on YouTube (the moves feature remembers each cut). */
  async function updateCutStatuses(): Promise<void> {
    if (!week) return;
    const statuses: Record<string, CutStatus> = {};
    await Promise.all(
      Object.keys(week.sources).map(async (id) => {
        const cut = await loadCut(id).catch(() => null);
        statuses[id] = cut && cut.list.moves.length > 0 ? "cut" : "not-cut";
      }),
    );
    const next = await saveCutStatuses(statuses);
    if (next !== week) {
      week = next;
      renderWeek();
    }
  }

  /** Videos with saved edits: a version with at least one changed move (the edit feature's own record). */
  async function readVersions(): Promise<void> {
    const entries = await readMyVersions().catch(() => []);
    versions = new Set(entries.filter((e) => e.changed > 0).map((e) => e.videoId));
  }

  async function refresh(): Promise<void> {
    [week] = await Promise.all([loadWeek(), readVersions()]);
    renderWeek();
    renderPicker();
    void updateCutStatuses();
  }

  // --- Wiring -------------------------------------------------------------------------------

  // Words come from my-week-content.ts, so the HTML holds no copy of its own.
  byId("mw-title").textContent = t.title;
  byId("mw-lead").textContent = t.lead;
  importBtn.querySelector(".label")!.textContent = t.importButton;
  byId("mw-import-heading").textContent = t.importHeading;
  byId("mw-import-hint").textContent = t.importHint;
  byId("mw-import-close").textContent = t.importClose;
  input.placeholder = t.importPlaceholder;
  readBtn.textContent = t.importRead;
  byId("mw-select-all-label").textContent = t.selectAll;
  trayBtn.textContent = t.addToTray;
  byId("mw-tray-title").textContent = t.unscheduled;
  trayEmpty.textContent = t.trayEmpty;
  byId("mw-sessions-title").textContent = t.sessions;
  sessionsEmpty.textContent = t.sessionsEmpty;
  byId("mw-week-placeholder").textContent = t.weekPlaceholder;
  byId("mw-editor-placeholder").textContent = t.editorPlaceholder;
  byId("mw-days").replaceChildren(
    ...thisWeek(new Date()).map((d) => {
      const day = el("span", d.today ? "mw-day is-today" : "mw-day");
      day.append(el("span", "mw-day-name", d.day), el("span", "mw-day-date", d.date));
      return day;
    }),
  );

  importBtn.addEventListener("click", () => openImport(importBtn.getAttribute("aria-expanded") !== "true"));
  byId("mw-import-close").addEventListener("click", () => openImport(false));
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
    if (!list) return;
    checked = toggleAll(list.videos, checked);
    renderPicker();
  });
  sessionBtn.addEventListener("click", () => void addPicked("session"));
  trayBtn.addEventListener("click", () => void addPicked("tray"));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !importPanel.hidden) openImport(false);
  });

  // The card's "Add to My Week", a cut or an edit on YouTube change the same storage: the page follows.
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const keys = Object.keys(changes);
    if (isWeekChange(changes) || keys.includes(wiringSettings.myVersionsKey)) void refresh();
    else if (keys.some((key) => key.startsWith(cacheSettings.keyPrefix))) void updateCutStatuses();
  });

  void refresh();
}
