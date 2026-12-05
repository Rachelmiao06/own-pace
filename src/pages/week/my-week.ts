// My Week on the home page (public/home.html, section "my-week"): the planning place. Step 1 (issue #70): Import
// from YouTube, sessions of whole videos, the Unscheduled tray. Step 2 (issue #74): the week strip, the selected
// day (goal, its sessions with start times), scheduling by drag or "Schedule…", rename, estimated lengths.
// The YouTube card stays the place to edit moves and to practise.
// Videos and playlists are read by the content script on a YouTube tab (src/features/week/reader.ts): this page
// asks every tab, and the first YouTube tab answers. No permission needed.
import { versionSeconds } from "../../features/classes";
import { saveRun } from "../../features/classes";
import { editSettings, loadSaved, type VideoVersion } from "../../features/edit";
import { loadCut } from "../../features/moves/cache";
import { calendarApps, deleteFeed, feedIdOf, feedSettings, feedStatus, feedUrls, loadFeed, newFeedKey, saveFeed, type CalendarApp, type FeedState } from "../../lib/feed";
import { nextPlanned, phoneLinkFor, phoneWorkout, syncFeed } from "./plan-feed";
import { qrSvg } from "../../lib/qr";
import { cacheSettings } from "../../features/moves/content";
import { wiringSettings } from "../../features/panel/content";
import { readMyVersions, type MyVersionEntry } from "../../features/panel/my-versions";
import {
  addSessionVideo,
  addPlaylist,
  addWorkoutOnDay,
  canRemove,
  libraryCount,
  libraryItems,
  removeFromLibrary,
  removePlaylist,
  useAll,
  workoutName,
  type LibraryItem,
  scheduleVideoFacts,
  daysOf,
  moveSessionVideo,
  removeSessionVideo,
  startSessionUrl,
  isWeekChange,
  isoDay,
  listSessions,
  moveOccurrence,
  newWeekId,
  occurrencesOn,
  removeOccurrence,
  renameSession,
  restoreOccurrence,
  saveWeekChange,
  scheduleSession,
  setGoal,
  setStartTime,
  weekOf,
  addWeeks,
  fromIsoDay,
  pickerWeek,
  readWeekPageHash,
  shortDayLabel,
  sessionEventTitle,
  sessionDetails,
  weekIcs,
  weekIcsName,
  type IcsEvent,
  setupUrl,
  type Occurrence,
  type SavedSession,
  loadWeek,
  parseImportInput,
  saveCutStatuses,
  saveDeleteSession,
  saveNewSession,
  saveToTray,
  watchUrl,
  weekMessages,
  weekSettings,
  weekText,
  type CutStatus,
  type ReadAnswer,
  type ReadRequest,
  type Source,
  type VideoFacts,
  type WeekData,
} from "../../features/week";
import { weekPageSettings, weekPageText as t } from "./my-week-content";
import { gripDots } from "../../features/panel/edit-list";
import { dragInProgress, dragToDay, setDragFeel } from "./drag-to-day";
import { reorderInProgress, reorderList } from "./reorder-list";
import {
  addedLine,
  asksBeforeScheduling,
  cardTitle,
  listedInWorkouts,
  describePicker,
  describeSession,
  formatLength,
  hoursMinutes,
  longDay,
  clampLibraryWidth,
  myVersionRows,
  pickedInListOrder,
  dualToggle,
  fitPanes,
  readPanes,
  scheduledLine,
  splitDrop,
  shortDay,
  toggleAll,
  weekdayName,
  clockLabel,
  clockRange,
  type Panes,
  type SessionCard,
} from "./my-week-view";

/** The chrome.* calls used here, typed locally so the shared src/lib/chrome.d.ts stays as it is. */
interface WeekChrome {
  tabs: {
    query(q: Record<string, never>): Promise<{ id?: number }[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    create(props: { url: string; active?: boolean }): Promise<{ id?: number }>;
    remove(tabId: number): Promise<void>;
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

export function mountMyWeek(): void {
  const api = chrome as unknown as WeekChrome;
  const importBtn = byId<HTMLButtonElement>("mw-import-open");
  const importPanel = byId("mw-import");
  const importForm = byId<HTMLFormElement>("mw-import-form");
  const input = byId<HTMLTextAreaElement>("mw-import-input");
  const readBtn = byId<HTMLButtonElement>("mw-import-read");
  const importMsg = byId("mw-import-msg");
  const picker = byId("mw-picker");
  const pickerTitle = byId("mw-picker-title");
  const pickerCount = byId("mw-picker-count");
  const selectAll = byId<HTMLInputElement>("mw-select-all");
  const pickerList = byId("mw-picker-list");
  const trayBtn = byId<HTMLButtonElement>("mw-add-tray");
  const pickerCancel = byId<HTMLButtonElement>("mw-picker-cancel");
  const retryBtn = byId<HTMLButtonElement>("mw-import-retry");
  const filtersEl = byId("mw-filters");
  const libraryAll = byId("mw-library-all");
  const versionsBox = byId("mw-versions");
  const versionsStatus = byId("mw-versions-status");
  const versionList = byId("mw-version-list");
  const split = byId("wk-split");
  const trayList = byId("mw-tray-list");
  const trayEmpty = byId("mw-tray-empty");
  const trayCount = byId("mw-tray-count");
  const trayBar = byId("mw-tray-bar");
  const trayHint = byId("mw-tray-hint");
  const trayPicked = byId("mw-tray-picked");
  const traySessionBtn = byId<HTMLButtonElement>("mw-tray-session");
  const sessionList = byId("mw-session-list");
  const sessionsEmpty = byId("mw-sessions-empty");
  const section = byId("my-week");
  const range = byId("mw-range");
  const todayBtn = byId<HTMLButtonElement>("mw-this-week");
  const weekIcsBtn = byId<HTMLButtonElement>("mw-week-ics");
  const board = byId("mw-days");
  const drawerToggle = byId<HTMLButtonElement>("wk-drawer-toggle");
  const calendarToggle = byId<HTMLButtonElement>("wk-calendar-toggle");
  const foldHint = byId("wk-fold-hint");
  const toastBox = byId("mw-toast");
  const toastText = byId("mw-toast-text");
  const toastUndo = byId<HTMLButtonElement>("mw-toast-undo");
  const menu = byId("mw-menu");
  /** A day of the week on show (today at first): the board shows its Monday-to-Sunday week. */
  let shownDay = isoDay(new Date());
  /** How long each video's saved version plays (seconds), for session lengths. */
  let versionSecs: Record<string, number> = {};
  /** Each video's saved version (null when none), for the read-only moves list. */
  let savedById: Record<string, VideoVersion | null> = {};
  // "View in My Week"'s Library row to reveal (see revealInLibrary). Declared up here: the first render reads it,
  // and a `let` further down is not yet initialised then ("Cannot access 'locate' before initialization").
  let locate = "";
  let located = { id: "", at: 0 };
  const editor = byId("mw-editor");
  const addingBox = el("div");
  const addingTitle = el("h3");
  const addingField = el("input");
  const addingGo = el("button");
  const addingNote = el("p");
  const addingTabs = el("div", "mw-tabs wk-adding-tabs");
  const addingForm = el("form", "mw-menu-form wk-adding-form");
  /** "Select videos": the switch above the Library's rows that shows ticks to combine videos into a workout. */
  const selectToggle = el("button", "mw-select-toggle");
  /**
   * The full-page Library (calendar folded): a quiet "Create workout" beside Import opens the same select mode as
   * "Select videos" (which stays in the panel beside the calendar); there Cancel sits where the buttons were, and a
   * hint line sits over the rows.
   */
  const createBtn = el("button", "mw-quiet wk-create", t.createWorkout);
  const headCancel = el("button", "mw-text-btn wk-head-cancel", t.addingCancel);
  const selectHint = el("p", "mw-select-hint", t.selectHint);

  let week: WeekData | null = null;
  /** Videos with a saved "my version" (edited moves). */
  let versions = new Set<string>();
  /** The card's list of saved versions (titles), newest first; and whether it has been read yet. */
  let myEntries: MyVersionEntry[] = [];
  let versionsLoaded = false;
  /** What the Library shows: everything, only imported playlists, or one row per saved version. */
  let filter: "all" | "playlists" | "workouts" | "versions" = "all";
  let busy = false;
  /** What is being picked from (a playlist or several links), its suggested session name, and the picked ids. */
  let list: { videos: VideoFacts[]; name: string; listId?: string } | null = null;
  let checked = new Set<string>();
  /** Rows and sessions to light up briefly after they were added. */
  let fresh = new Set<string>();
  /** When the current light began (0: none showing). */
  let freshAt = 0;

  // --- Asking a YouTube tab -------------------------------------------------------------

  const isAnswer = (a: unknown): a is ReadAnswer =>
    typeof a === "object" && a !== null && typeof (a as { ok?: unknown }).ok === "boolean";

  /** Asks each open tab until a YouTube tab answers (this page is a tab too, and never answers). null when none. */
  async function askOpenTabs(request: ReadRequest): Promise<ReadAnswer | null> {
    const tabs = await api.tabs.query({}).catch(() => []);
    for (const id of tabs.map((tab) => tab.id).filter((id): id is number => typeof id === "number")) {
      const answer = await api.tabs.sendMessage(id, request).catch(() => undefined);
      if (isAnswer(answer)) return answer;
    }
    return null;
  }

  /** A YouTube tab this page opened in the background to read through, closed again once nothing is reading. */
  let helperTab: Promise<number | null> | null = null;
  let helperUsers = 0;

  async function helperTabId(): Promise<number | null> {
    helperTab ??= api.tabs
      .create({ url: weekSettings.helperTabUrl, active: false })
      .then((tab) => tab.id ?? null, () => null);
    return helperTab;
  }

  /**
   * Asks each open tab until a YouTube tab answers (this page is a tab too, and never answers). With no YouTube tab
   * open, it opens youtube.com in a background tab, waits for FitQ to be ready there, asks it, and closes it after:
   * importing works from the home page alone (QA W01). null when even that fails.
   */
  async function askYouTube(request: ReadRequest): Promise<ReadAnswer | null> {
    const direct = await askOpenTabs(request);
    if (direct) return direct;
    helperUsers += 1;
    try {
      const id = await helperTabId();
      if (id === null) return null;
      const deadline = Date.now() + weekSettings.helperTabWaitMs;
      while (Date.now() < deadline) {
        const answer = await api.tabs.sendMessage(id, request).catch(() => undefined);
        if (isAnswer(answer)) return answer;
        await new Promise((r) => setTimeout(r, 300));
      }
      return null;
    } finally {
      helperUsers -= 1;
      if (helperUsers === 0 && helperTab) {
        const closing = helperTab;
        helperTab = null;
        void closing.then((id) => {
          if (id !== null) void api.tabs.remove(id).catch(() => undefined);
        });
      }
    }
  }

  // --- Import (issue #97): inside the Library; a pasted video or playlist link, previewed --------------

  /** What Retry does after a failed load: the last read, again. The pasted link stays in its box. */
  let retryAction: (() => void) | null = null;

  function say(text: string, tone: "info" | "problem" | "done" = "info", retry?: () => void): void {
    importMsg.textContent = text;
    importMsg.dataset.tone = tone;
    importMsg.hidden = text === "";
    retryAction = tone === "problem" && retry ? retry : null;
    retryBtn.hidden = retryAction === null;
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
    if (open) {
      // Import lives in the Library: it opens there (the calendar stays where it is).
      if (detailsOpen()) closeDetails();
      setPanes({ ...panes, library: true }, "library");
      input.focus({ preventScroll: true });
    } else {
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

  function showPicker(videos: VideoFacts[], title: string, count: string, name: string, tickAll: boolean, listId?: string): void {
    list = { videos, name, ...(listId ? { listId } : {}) };
    checked = tickAll ? toggleAll(videos, new Set()) : new Set();
    pickerTitle.textContent = title;
    pickerCount.textContent = count;
    pickerList.replaceChildren();
    renderPicker();
  }

  /** Paste a link: read it and show a preview (one video, several, or a playlist with every video ticked). */
  async function readInput(): Promise<void> {
    if (busy) return;
    const target = parseImportInput(input.value);
    closePicker();
    if (target.kind === "refused") return say(target.problem, "problem");
    const label = target.kind === "playlist" ? t.readingPlaylist : target.kind === "videos" ? t.readingLinks(target.videoIds.length) : t.reading;
    const again = (): void => void readInput();
    setBusy(true, label);
    say("");
    try {
      if (target.kind === "videos") {
        const answers = await Promise.all(
          target.videoIds.map((videoId) => askYouTube({ type: weekMessages.read, kind: "video", videoId })),
        );
        if (answers.every((a) => a === null)) return say(weekText.noYouTubeTab, "problem", again);
        const videos = answers.flatMap((a) => (a?.ok && a.kind === "video" ? [a.video] : []));
        const skipped = target.skipped + (answers.length - videos.length);
        if (videos.length === 0) return say(weekText.videoUnreadable, "problem", again);
        showPicker(videos, t.linksTitle(videos.length), skipped ? t.skipped(skipped).replace(/^ · /, "") : "", "", true);
        return;
      }
      const request: ReadRequest =
        target.kind === "video"
          ? { type: weekMessages.read, kind: "video", videoId: target.videoId }
          : { type: weekMessages.read, kind: "playlist", listId: target.listId };
      let answer = await askYouTube(request);
      if (!answer) return say(weekText.noYouTubeTab, "problem", again);
      // A playlist we cannot read, pasted from inside one of its videos: that video is still worth adding.
      let onlyThisVideo = target.kind === "video" && target.fromMix === true;
      if (!answer.ok && target.kind === "playlist" && target.videoId) {
        const video = await askYouTube({ type: weekMessages.read, kind: "video", videoId: target.videoId });
        if (video?.ok) {
          answer = video;
          onlyThisVideo = true;
        }
      }
      if (!answer.ok) return say(answer.problem, "problem", again);
      if (answer.kind === "video") {
        // One video: a preview of it, ticked, ready for "Add 1 video to Library".
        showPicker([answer.video], t.oneVideoTitle, "", "", true);
        if (onlyThisVideo) say(t.onlyThisVideo, "info");
        return;
      }
      if (answer.kind !== "playlist") return say(weekText.videoUnreadable, "problem", again);
      showPicker(
        answer.videos,
        answer.title || t.importHeading,
        t.playlistCount(answer.videos.length, answer.truncated),
        answer.title,
        true,
        target.kind === "playlist" ? target.listId : undefined,
      );
    } finally {
      setBusy(false);
    }
  }

  function renderPicker(): void {
    if (!list) return;
    const known = Object.fromEntries(Object.values(week?.sources ?? {}).map((s) => [s.videoId, s.durationSeconds]));
    const view = describePicker(list.videos, inWeekIds(), checked, versions, known);
    picker.hidden = false;
    (selectAll.closest("label") as HTMLElement).hidden = !view.showSelectAll;
    selectAll.checked = view.selectAll === "on";
    selectAll.indeterminate = view.selectAll === "mixed";
    selectAll.disabled = !view.anyPickable;
    trayBtn.textContent = view.addLabel;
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
          label.append(box, thumb(row.video.thumbnailUrl, row.length, row.hasVersion), text);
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
      const mark = li.querySelector(".pick-mark") as HTMLElement;
      mark.textContent = row.tooShort ? t.tooShort : row.inWeek ? t.inMyWeek : "";
      mark.hidden = mark.textContent === "";
    });
  }

  /** "Add N videos to Library": a playlist's picks become one group under its name, in YouTube's order. */
  async function addPicked(): Promise<void> {
    if (!list || busy) return;
    const videos = pickedInListOrder(list.videos, checked);
    if (videos.length === 0) return;
    busy = true;
    trayBtn.disabled = true;
    try {
      const listId = list.listId;
      const order = list.videos.map((v) => v.videoId);
      let result: ReturnType<typeof addPlaylist> | null = null;
      if (listId) await saveWeekChange((w) => (result = addPlaylist(w, listId, list?.name ?? "", videos, new Date(), order)).week);
      const done = (result as ReturnType<typeof addPlaylist> | null) ?? (await saveToTray(videos));
      week = await loadWeek();
      const line = addedLine(done.added.length, done.already.length);
      input.value = "";
      // Done: Import closes, the Library shows what came in (lit, also a video it already had), and a short line
      // says so. Nothing else opens and the calendar is untouched (issue 118). Closing Import redraws, so the light
      // is set after it, or that redraw would use it up.
      if (filter === "versions") setFilter("all");
      openImport(false);
      fresh = new Set(listId ? [`pl:${listId}`] : videos.map((v) => v.videoId));
      freshAt = 0;
      renderWeek();
      toast(line);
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

  /** "My version": this video has a saved preference. */
  function badge(): HTMLElement {
    const b = el("span", "mw-badge", t.myVersion);
    b.title = t.myVersionLabel;
    return b;
  }

  function openVideo(videoId: string): void {
    void api.tabs.create({ url: watchUrl(videoId) });
  }

  /** A saved video in the Library (on its own, or inside its playlist): tick, open, Set up, Schedule…, remove. */
  function trayRow(source: Source): HTMLElement {
    const li = el("li", "mw-source mw-draggable");
    li.dataset.id = source.videoId;
    li.title = t.dragHint;
    if (fresh.has(source.videoId)) li.classList.add("is-fresh");
    const open = el("button", "mw-source-open");
    open.type = "button";
    // The row's main button opens the video on a click, and is also where a drag starts.
    open.dataset.dragOk = "";
    open.setAttribute("aria-label", t.openVideo(source.title));
    const text = words(source.title, source.channel);
    const length = formatLength(versionSecs[source.videoId] || source.durationSeconds);
    // The full-page Library shows the length under the title (with the channel), not on the cover (CSS picks).
    text.append(el("span", "mw-meta", [length, source.channel].filter(Boolean).join(" · ")));
    if (versions.has(source.videoId)) text.append(badge());
    open.append(thumb(source.thumbnailUrl, length, versions.has(source.videoId)), text);
    open.addEventListener("click", () => openVideo(source.videoId));
    const schedule = scheduleButton(source.title, (day) => void scheduleIdsOn([source.videoId], source.title, day));
    // Ticks pick videos for a new workout (or for the day being added to), in the order ticked: the number shows it.
    const pick = el("input", "mw-tray-pick");
    pick.type = "checkbox";
    pick.checked = picks.includes(source.videoId);
    pick.value = source.videoId;
    pick.setAttribute("aria-label", t.pickForSession(source.title));
    pick.addEventListener("change", () => {
      picks = pick.checked ? [...picks, source.videoId] : picks.filter((id) => id !== source.videoId);
      if (pick.checked) pickedWorkout = null;
      renderTrayPick();
    });
    const order = el("span", "pick-order");
    order.setAttribute("aria-hidden", "true");
    li.classList.toggle("is-checked", pick.checked);
    // "Edit moves on YouTube" lives in a card's ⋯ and in the details, not on the row (issue 118).
    // Picking for a day (+ Add workout): the tick is the only step, so the row's Schedule and × step aside.
    li.append(pick, order, grip(), open);
    const picking = addDay !== null || selecting;
    if (!picking) li.append(schedule);
    // A video a workout uses stays in the Library until it leaves the workout.
    if (!picking && week && canRemove(week, source.videoId)) {
      const remove = el("button", "mw-remove", "×");
      remove.type = "button";
      remove.title = t.remove;
      remove.setAttribute("aria-label", t.removeLabel(source.title));
      remove.addEventListener("click", () =>
        void undoable(() => saveWeekChange((w) => removeFromLibrary(w, source.videoId)), t.removedVideo(source.title)),
      );
      li.append(remove);
    }
    dragToDay(li, { onDrop: (day) => void scheduleIdsOn([source.videoId], source.title, day) });
    return li;
  }

  /** Playlists opened in the Library to show their videos (by list id). */
  const openLists = new Set<string>();

  /**
   * An imported playlist in the Library: one item (cover, title, "3 videos · 45:10") that opens to its videos. Use all
   * picks every video in playlist order; Schedule… or a drag onto a day makes the whole playlist one workout there.
   */
  function playlistRow(item: Extract<LibraryItem, { kind: "playlist" }>): HTMLElement {
    const { playlist, sources } = item;
    const li = el("li", "mw-playlist");
    li.dataset.id = `pl:${playlist.id}`;
    if (fresh.has(`pl:${playlist.id}`)) li.classList.add("is-fresh");
    const isOpen = openLists.has(playlist.id);
    li.classList.toggle("is-open", isOpen);
    const head = el("div", "mw-playlist-head mw-draggable");
    head.title = t.dragHint;
    const toggle = el("button", "mw-source-open mw-playlist-open");
    toggle.type = "button";
    toggle.dataset.dragOk = "";
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute("aria-label", t.showVideosLabel(playlist.title));
    const seconds = sources.reduce((sum, src) => sum + (versionSecs[src.videoId] || src.durationSeconds), 0);
    const text = words(playlist.title, t.playlistMeta(sources.length, formatLength(seconds)));
    text.append(el("span", "mw-playlist-more", isOpen ? t.hideVideos : t.showVideos));
    const cover = thumb(sources[0]?.thumbnailUrl ?? "", "", false);
    cover.classList.add("is-stack");
    toggle.append(cover, text);
    toggle.addEventListener("click", () => {
      if (openLists.has(playlist.id)) openLists.delete(playlist.id);
      else openLists.add(playlist.id);
      renderWeek();
    });
    const all = el("button", "mw-secondary mw-use-all");
    all.type = "button";
    all.dataset.list = playlist.id;
    all.setAttribute("aria-label", t.useAllLabel(playlist.title));
    all.addEventListener("click", () => {
      picks = useAll(picks, playlist);
      renderTrayPick();
    });
    const onDay = (day: string): void => void scheduleIdsOn(playlist.videoIds, playlist.title, day);
    // A long playlist asks first: all of it on one day, or open it to pick some (QA L03). A short one: one click.
    const long = asksBeforeScheduling(seconds);
    const ask = (go: () => void): void =>
      askFirst(schedule, t.longPlaylistAsk(sources.length, hoursMinutes(seconds)), t.scheduleAll, go, t.pickVideos, t.pickVideosLabel(playlist.title), () => {
        openLists.add(playlist.id);
        renderWeek();
        trayList.querySelector(`[data-id="pl:${CSS.escape(playlist.id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    const schedule = scheduleButton(playlist.title, onDay, t.schedule, t.scheduleLabel(playlist.title), long ? ask : undefined);
    const remove = el("button", "mw-remove", "×");
    remove.type = "button";
    remove.title = t.remove;
    remove.setAttribute("aria-label", t.removePlaylistLabel(playlist.title));
    remove.addEventListener("click", () => void undoable(() => saveWeekChange((w) => removePlaylist(w, playlist.id)), t.removedPlaylist(playlist.title)));
    // One tick picks the whole playlist, in its order (as Use all does): "tick Morning Yoga, Add to Saturday".
    const pickAll = el("input", "mw-tray-pick mw-playlist-pick");
    pickAll.type = "checkbox";
    pickAll.dataset.list = playlist.id;
    pickAll.setAttribute("aria-label", t.pickPlaylist(playlist.title));
    pickAll.addEventListener("change", () => {
      const all = playlist.videoIds.every((id) => picks.includes(id));
      if (pickAll.checked !== all) picks = useAll(picks, playlist);
      if (pickAll.checked) pickedWorkout = null;
      renderTrayPick();
    });
    head.append(pickAll, grip(), toggle);
    if (!addDay && !selecting) head.append(schedule, remove);
    dragToDay(head, { onDrop: (day) => (long ? ask(() => onDay(day)) : onDay(day)) });
    li.append(head);
    if (isOpen) {
      // Open: its videos in YouTube's order, and "Use all" to pick every one of them for a workout.
      const inner = el("ul", "mw-tray mw-playlist-videos");
      const useRow = el("li", "mw-use-row");
      useRow.append(all);
      inner.replaceChildren(useRow, ...sources.map(trayRow));
      li.append(inner);
    }
    return li;
  }

  /**
   * A workout she put together, as one Library row (round 2): cover, name, "Workout · 3 videos · 25:00", Schedule.
   * The row opens its details (Start, order, Delete workout). While adding to a day it can be picked whole.
   */
  function workoutRow(id: string): HTMLElement | null {
    const session = week?.sessions[id];
    if (!week || !session) return null;
    const card = describeSession(session, week.sources, versions, versionSecs, daysOf(week, id));
    const name = cardTitle(session, week.sources);
    const li = el("li", "mw-source mw-workout-row mw-draggable");
    li.dataset.id = `wk:${id}`;
    li.title = t.dragHint;
    if (fresh.has(id)) li.classList.add("is-fresh");
    const pick = el("input", "mw-tray-pick mw-workout-pick");
    pick.type = "checkbox";
    pick.value = id;
    pick.checked = pickedWorkout === id;
    pick.setAttribute("aria-label", t.pickWorkout(name));
    pick.addEventListener("change", () => {
      pickedWorkout = pick.checked ? id : null;
      if (pick.checked) picks = [];
      renderTrayPick();
    });
    const open = el("button", "mw-source-open");
    open.type = "button";
    open.dataset.dragOk = "";
    open.setAttribute("aria-label", t.openDetailsLabel(name));
    const first = card.videos[0]?.source;
    const text = words(name, t.workoutMeta(card.videos.length, formatLength(card.seconds)));
    const kind = el("span", "mw-badge mw-kind", t.workoutTag);
    text.append(kind);
    const cover = thumb(first?.thumbnailUrl ?? "", formatLength(card.seconds), false);
    cover.classList.add("is-stack");
    open.append(cover, text);
    open.addEventListener("click", (e) => {
      if (e.detail === 0) openEditor(id);
    });
    li.append(pick, el("span", "pick-order"), grip(), open);
    if (!addDay && !selecting) li.append(scheduleButton(name, (day) => void scheduleSessionOn(id, name, day)));
    dragToDay(li, { onDrop: (day) => void scheduleSessionOn(id, name, day), onClick: () => openEditor(id) });
    return li;
  }

  /** Videos ticked in the Library, in the order ticked (Use all adds a playlist's videos in playlist order). */
  let picks: string[] = [];
  /** "+ Add workout" on a day: the day being added to, or null. */
  let addDay: string | null = null;
  /** Select videos (to combine into a workout): the Library shows ticks and "N selected · Create workout". */
  let selecting = false;
  /** The day card whose details are open (it shows selected, pale pink). */
  let openOcc = "";
  /** While adding to a day: a whole workout picked instead of videos (one or the other). */
  let pickedWorkout: string | null = null;
  /** While adding to a day: picking From Library, or pasting a YouTube link. */
  let addTab: "library" | "link" = "library";

  /** The ticks: their numbers, Use all's word, and the bar ("Create workout (2)", or "Add to Sat, Dec 5 (2)"). */
  function renderTrayPick(): void {
    picks = picks.filter((id) => id in (week?.sources ?? {}));
    /** Select mode on the full-page Library (the calendar folded away). */
    const fullSelect = selecting && addDay === null && !panes.calendar;
    for (const li of trayList.querySelectorAll<HTMLElement>(".mw-source")) {
      const at = picks.indexOf(li.dataset.id ?? "");
      // The play order shows once there is an order to show (two or more ticked). On the full page the number
      // replaces the tick from the first one, so the column always says where a video plays.
      (li.querySelector(".pick-order") as HTMLElement).textContent = at >= 0 && (picks.length > 1 || fullSelect) ? String(at + 1) : "";
      (li.querySelector(".mw-tray-pick") as HTMLInputElement).checked = at >= 0;
      li.classList.toggle("is-checked", at >= 0);
    }
    for (const box of trayList.querySelectorAll<HTMLInputElement>(".mw-playlist-pick")) {
      const ids = week?.playlists[box.dataset.list ?? ""]?.videoIds ?? [];
      const n = ids.filter((id) => picks.includes(id)).length;
      box.checked = ids.length > 0 && n === ids.length;
      box.indeterminate = n > 0 && n < ids.length;
    }
    for (const b of trayList.querySelectorAll<HTMLElement>(".mw-use-all")) {
      const ids = week?.playlists[b.dataset.list ?? ""]?.videoIds ?? [];
      const allPicked = ids.length > 0 && ids.every((id) => picks.includes(id));
      b.textContent = allPicked ? t.unpickAll : t.useAll;
      b.closest(".mw-playlist")?.classList.toggle("is-checked", ids.some((id) => picks.includes(id)));
    }
    for (const box of trayList.querySelectorAll<HTMLInputElement>(".mw-workout-pick")) box.checked = pickedWorkout === box.value;
    // Ticks exist only while picking (round 2): Add to <day>, or Select videos. Otherwise each row has Schedule.
    const picking = addDay !== null || selecting;
    section.classList.toggle("is-adding", addDay !== null);
    section.classList.toggle("is-selecting", selecting && addDay === null);
    section.classList.toggle("is-link-tab", addDay !== null && addTab === "link");
    trayBar.hidden = !picking;
    trayHint.hidden = picking || trayList.childElementCount === 0;
    trayPicked.textContent = fullSelect ? t.videosSelected(picks.length) : t.trayPicked(picks.length);
    const n = picks.length + (pickedWorkout ? 1 : 0);
    traySessionBtn.textContent = addDay ? t.addToDayName(weekdayName(addDay), n) : fullSelect ? t.continueToWorkout : t.makeSession;
    // Create workout shows once there is something to put together (two or more videos); CSS keeps it to the full page.
    createBtn.hidden = picking || !week || libraryCount(week) < 2;
    selectHint.hidden = !(selecting && addDay === null);
    // While choosing, the tabs stay in view (nothing shifts) but rest: select mode lists every video.
    filtersEl.inert = selecting && addDay === null;
    // "Drag onto a day" only says something while the calendar is on screen.
    for (const row of trayList.querySelectorAll<HTMLElement>(".mw-draggable")) row.title = panes.calendar ? t.dragHint : "";
    traySessionBtn.disabled = addDay ? n === 0 : picks.length < 2;
  }

  async function makeSessionFromTray(): Promise<void> {
    if (!week || (picks.length === 0 && !pickedWorkout)) return;
    if (addDay) return addPicksToDay(addDay);
    // Nothing is saved yet: a short preview in the right pane to confirm the order and the name (issue 118).
    if (picks.length >= 2) {
      selecting = false;
      openDraft(picks);
    }
  }

  /** "+ Add workout": the ticked videos, in order, become one workout on the day (one video: its own workout). */
  async function addPicksToDay(day: string): Promise<void> {
    if (pickedWorkout && week?.sessions[pickedWorkout]) {
      const id = pickedWorkout;
      const name = cardTitle(week.sessions[id], week.sources);
      pickedWorkout = null;
      picks = [];
      addDay = null;
      if (onePane) setPanes({ calendar: true, library: false });
      return scheduleSessionOn(id, name, day);
    }
    const ids = picks;
    const occId = newWeekId("o");
    let name = "";
    const w = await saveWeekChange((x) => {
      const out = addWorkoutOnDay(x, ids, day, { session: newWeekId("s"), occurrence: occId }, new Date());
      name = out.session?.name ?? "";
      return out.week;
    });
    const placed = w.occurrences.find((o) => o.id === occId) ?? w.occurrences.find((o) => o.date === day && w.sessions[o.sessionId]?.name === name);
    picks = [];
    addDay = null;
    // One pane at a time: back to the calendar, where the new card is lit.
    if (onePane) setPanes({ calendar: true, library: false });
    const already = placed !== undefined && placed.id !== occId;
    showOn(day, placed?.id ?? occId, chipFor(day, already));
    after(w);
    notify(scheduledLine(name, weekdayName(day), already));
  }

  /** Opens "+ Add workout" for a day: the Library drawer shows, ready to tick videos for that day. */
  function startAdding(day: string): void {
    if (detailsOpen()) closeDetails();
    addDay = day;
    picks = [];
    pickedWorkout = null;
    selecting = false;
    addTab = "library";
    if (filter !== "all") filter = "all";
    if (!importPanel.hidden) openImport(false);
    setPanes({ ...panes, library: true }, "library");
    renderWeek();
    addingBox.scrollIntoView({ block: "nearest", behavior: "smooth" });
    addingBox.querySelector<HTMLElement>("[aria-selected=\"true\"]")?.focus({ preventScroll: true });
  }

  function stopAdding(): void {
    addDay = null;
    picks = [];
    pickedWorkout = null;
    addTab = "library";
    addingNote.hidden = true;
    if (onePane) setPanes({ calendar: true, library: false });
    renderWeek();
  }

  /** The pane's header while picking: "Add to Sunday" (From Library / Paste a YouTube link) or "Select videos". */
  function renderAdding(): void {
    addingBox.hidden = addDay === null && !selecting;
    addingTitle.textContent = addDay ? t.addToDayTitle(weekdayName(addDay)) : t.selectVideosTitle;
    addingTabs.hidden = addDay === null;
    for (const b of addingTabs.querySelectorAll<HTMLButtonElement>("button")) {
      const on = b.dataset.tab === addTab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    addingForm.hidden = !(addDay && addTab === "link");
    if (addingForm.hidden) addingNote.hidden = true;
    for (const col of board.querySelectorAll<HTMLElement>(".wk-col")) col.classList.toggle("is-adding", col.dataset.day === addDay);
  }

  /**
   * A link pasted while adding to a day: a video (or several) or a whole playlist is saved to the Library (a playlist
   * as one item) and ticked, in order, ready for "Add to …".
   */
  async function addLinkToPicks(value: string): Promise<void> {
    const target = parseImportInput(value);
    const problem = (text: string): void => {
      addingNote.textContent = text;
      addingNote.hidden = false;
    };
    addingNote.hidden = true;
    if (target.kind === "refused") return problem(target.problem);
    addingGo.disabled = true;
    addingGo.textContent = t.reading;
    try {
      let ids: string[] = [];
      if (target.kind === "playlist") {
        const answer = await askYouTube({ type: weekMessages.read, kind: "playlist", listId: target.listId });
        if (!answer) return problem(weekText.noYouTubeTab);
        if (!answer.ok || answer.kind !== "playlist") return problem(answer.ok ? weekText.videoUnreadable : answer.problem);
        const usable = answer.videos.filter((v) => !(v.durationSeconds > 0 && v.durationSeconds < weekSettings.minVideoSeconds));
        await saveWeekChange((w) => addPlaylist(w, target.listId, answer.title, usable, new Date()).week);
        ids = usable.map((v) => v.videoId);
        openLists.add(target.listId);
      } else {
        const videoIds = target.kind === "videos" ? target.videoIds : [target.videoId];
        const answers = await Promise.all(videoIds.map((videoId) => askYouTube({ type: weekMessages.read, kind: "video", videoId })));
        if (answers.every((a) => a === null)) return problem(weekText.noYouTubeTab);
        const videos = answers.flatMap((a) => (a?.ok && a.kind === "video" ? [a.video] : []));
        if (videos.length === 0) return problem(weekText.videoUnreadable);
        await saveToTray(videos);
        ids = videos.map((v) => v.videoId);
      }
      picks = [...picks, ...ids.filter((id) => !picks.includes(id))];
      pickedWorkout = null;
      addTab = "library";
      fresh = new Set(ids);
      freshAt = 0;
      addingField.value = "";
      after(await loadWeek());
    } finally {
      addingGo.disabled = false;
      addingGo.textContent = t.findLink;
    }
  }

  /** True when a video has no saved preference yet ("Not set up yet"). */
  const notSetUp = (videoId: string): boolean => !savedById[videoId];

  /**
   * "Set up": opens the video on YouTube with FitQ on and its move list open, ready to edit and "Save as
   * preference" (the `#unrush-setup` address marker). Shown only on a video that is not set up yet.
   */
  function setupButton(videoId: string, title: string, small = false): HTMLElement {
    const b = el("button", small ? "mw-setup-link" : "mw-secondary mw-setup", t.setUp);
    b.type = "button";
    b.setAttribute("aria-label", t.setUpLabel(title));
    b.title = t.setUpHint;
    b.addEventListener("click", () => void api.tabs.create({ url: setupUrl(videoId) }));
    return b;
  }

  /** The six dots of the card's move list: "this can be dragged" (onto a day). Decorative; the whole item drags. */
  function grip(): HTMLElement {
    const g = el("span", "mw-grip");
    g.setAttribute("aria-hidden", "true");
    g.append(gripDots());
    return g;
  }


  /**
   * The session's name. It reads as a title, and pressing it and moving drags the card like the rest of it; a plain
   * click turns it into a text field (Enter or leaving it saves, Escape puts the old name back).
   */
  function nameField(id: string, name: string): HTMLElement {
    const title = el("button", "mw-session-name", name);
    title.type = "button";
    title.dataset.dragOk = "";
    title.title = t.renameLabel;
    title.setAttribute("aria-label", `${name}. ${t.renameLabel}`);
    title.addEventListener("click", () => {
      const field = el("input", "mw-session-name is-editing");
      field.type = "text";
      field.value = name;
      field.maxLength = 80;
      field.spellcheck = false;
      field.setAttribute("aria-label", t.renameLabel);
      let done = false;
      const finish = (save: boolean): void => {
        if (done) return;
        done = true;
        const wanted = field.value.trim();
        if (!save || !wanted || wanted === name) {
          field.replaceWith(title);
          title.focus({ preventScroll: true });
          return;
        }
        void saveWeekChange((w) => renameSession(w, id, wanted, new Date())).then(after);
      };
      field.addEventListener("keydown", (e) => {
        if (e.key === "Enter") finish(true);
        else if (e.key === "Escape") {
          e.stopPropagation();
          finish(false);
        }
      });
      field.addEventListener("blur", () => finish(true));
      title.replaceWith(field);
      field.focus();
      field.select();
    });
    return title;
  }

  // --- The week: seven columns, Monday to Sunday (issue #88) -------------------------------------------

  /** One column: the day and date (today in pale pink), its goal (or "+ Add a goal"), its workouts. A drop place. */
  function dayColumn(day: string, today: string): HTMLElement {
    const col = el("section", "wk-col");
    col.dataset.day = day;
    col.classList.toggle("is-today", day === today);
    const occs = week ? occurrencesOn(week, day) : [];
    col.setAttribute("aria-label", t.dayLabel(longDay(day), occs.length, day === today));
    // The day's header opens the day's details (its goal): the goal lives there, not as a line in every column.
    const head = el("button", "wk-col-head");
    head.type = "button";
    head.setAttribute("aria-label", t.dayDetailsLabel(longDay(day)));
    head.setAttribute("aria-haspopup", "dialog");
    head.title = t.dayDetailsHint;
    head.append(el("span", "wk-weekday", shortDay(day)), el("span", "wk-date", monthDay(day)));
    // The goal is pinned in the header, under the date ("◎ Mobility"); without one, "+ Goal" shows on hover.
    const goal = week?.goals[day] ?? "";
    if (goal) {
      const line = el("span", "wk-day-goal", goal);
      line.title = goal;
      head.append(line);
      head.setAttribute("aria-label", t.goalEditLabel(goal, longDay(day)));
    } else head.append(el("span", "wk-day-hint", t.dayGoalHint));
    head.addEventListener("click", () => openDayPanel(head, day));
    if (day === today) {
      const dot = el("span", "wk-today-dot");
      dot.title = t.today;
      head.append(dot);
    }
    const cards = el("ul", "wk-cards");
    cards.replaceChildren(...occs.map(occurrenceCard).filter((x): x is HTMLElement => x !== null));
    // "✓ Scheduled for Sunday" over the day that just got a card (it fades with the card's ring). No ×: it would
    // read as "take it off Sunday".
    const sinceTarget = Date.now() - target.at;
    if (target.chip && sinceTarget < weekPageSettings.viewedToastMs + 1000 && occs.some((o) => o.id === target.id)) {
      // Short in the column (the column is the day); the whole sentence for screen readers.
      const chip = el("li", "wk-just", target.chip.replace(/ (for|to) \S+$/, ""));
      chip.setAttribute("role", "status");
      chip.setAttribute("aria-label", target.chip);
      chip.style.animationDelay = `${-sinceTarget}ms`;
      // Gone once faded: a see-through chip would still hold its place and leave a gap above the card.
      window.setTimeout(() => chip.remove(), Math.max(0, weekPageSettings.viewedToastMs + 1000 - sinceTarget));
      // Right above the new card, not at the top of the day: on a day with several cards it labels the right one.
      const card = cards.querySelector<HTMLElement>(`[data-id="${CSS.escape(target.id)}"]`);
      if (card) card.before(chip);
      else cards.prepend(chip);
    }
    // "+ Add workout": the Library opens with this day chosen (issue #93).
    const add = el("button", "wk-add-workout", t.addWorkout);
    add.type = "button";
    add.setAttribute("aria-label", t.addWorkoutLabel(longDay(day)));
    add.addEventListener("click", () => (addDay === day ? stopAdding() : startAdding(day)));
    // A day already gone: its cards stay (and can still be dragged), but it offers nothing new to add.
    const past = day < today;
    col.classList.toggle("is-past", past);
    col.append(head, cards);
    if (!past) col.append(add);
    return col;
  }

  /** "Dec 5" (the column's big date). */
  const monthDay = (day: string): string => fromIsoDay(day).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  /** A day's details, from its header: the day's goal, with the suggestions; Enter or Save keeps it. */
  function openDayPanel(anchor: HTMLElement, day: string): void {
    if (menu.dataset.open === "true" && menuAnchor === anchor) return closeMenu();
    closeMenu();
    menuAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    const goal = week?.goals[day] ?? "";
    const field = el("input", "wk-goal-input");
    field.type = "text";
    field.maxLength = 120;
    field.value = goal;
    field.placeholder = t.goalPlaceholder;
    field.setAttribute("aria-label", t.goalLabel(longDay(day)));
    const save = (text: string): void => {
      closeMenu();
      if (text.trim() === goal) return;
      void saveWeekChange((w) => setGoal(w, day, text)).then(after);
    };
    field.addEventListener("keydown", (e) => {
      if (e.key === "Enter") save(field.value);
    });
    const chips = el("div", "wk-goal-chips");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", t.goalChipsLabel);
    for (const word of t.goalChips) {
      const chip = el("button", "wk-goal-chip", word);
      chip.type = "button";
      chip.addEventListener("click", () => {
        field.value = word;
        field.focus();
      });
      chips.append(chip);
    }
    const row = el("div", "mw-menu-when");
    const ok = el("button", "mw-primary", t.saveGoal);
    ok.type = "button";
    ok.addEventListener("click", () => save(field.value));
    row.append(ok);
    if (goal) {
      const clear = el("button", "mw-secondary", t.clearGoal);
      clear.type = "button";
      clear.addEventListener("click", () => save(""));
      row.append(clear);
    }
    menu.replaceChildren(el("p", "mw-menu-title", longDay(day)), el("p", "mw-menu-label", t.goal), field, chips, row);
    menu.classList.add("is-list", "is-day");
    menu.hidden = false;
    menu.dataset.open = "true";
    const box = anchor.getBoundingClientRect();
    const host = section.getBoundingClientRect();
    menu.style.top = `${box.bottom - host.top + 4}px`;
    menu.style.left = `${Math.max(0, Math.min(box.left - host.left, host.width - menu.offsetWidth))}px`;
    field.focus();
  }

  /** The card "View in My Week" pointed at, and when: its ring carries on through redraws until it has faded. */
  let target = { id: "", at: 0, chip: "" };
  function markTarget(li: HTMLElement): void {
    const elapsed = Date.now() - target.at;
    if (elapsed > weekPageSettings.viewedToastMs + 1000) return;
    li.style.animationDelay = `${-elapsed}ms`;
    li.classList.add("is-target");
  }

  /** The card a schedule just put on a day: brought into view once drawn (only as far as needed). */
  let revealCard = "";

  /**
   * A workout on its day, built for scanning the week (issue 118): a small cover, the title (a one-video card: the
   * video's title), the follow-along length (its saved version when there is one), the time if set, "My version",
   * "3 videos". Start (a play icon) and ⋯ appear on hover or keyboard focus, over the cover, so nothing moves. The
   * card itself opens the details in the right pane (also the touch path), where Start on YouTube is always shown.
   */
  function occurrenceCard(occ: Occurrence): HTMLElement | null {
    const session = week?.sessions[occ.sessionId];
    if (!week || !session) return null;
    const card = describeSession(session, week.sources, versions, versionSecs, []);
    const title = cardTitle(session, week.sources);
    const li = el("li", "wk-card mw-draggable");
    li.dataset.id = occ.id;
    li.title = t.dragHint;
    if (fresh.has(occ.id)) li.classList.add("is-fresh");
    if (target.id === occ.id) markTarget(li);
    const cover = el("span", "wk-card-cover");
    const first = card.videos[0]?.source;
    cover.append(thumb(first?.thumbnailUrl ?? "", "", false));
    // The card body: a button for the keyboard; a mouse press on it can still start a drag.
    const open = el("button", "wk-card-open");
    open.type = "button";
    open.dataset.dragOk = "";
    open.setAttribute("aria-label", t.openDetailsLabel(title));
    // A pointer click is the drag's onClick below; this is Enter or Space (a click with no pointer: detail 0).
    open.addEventListener("click", (e) => {
      if (e.detail === 0) openCard();
    });
    const openCard = (): void => {
      openOcc = occ.id;
      openEditor(occ.sessionId, occ.id);
      renderBoard();
    };
    li.classList.toggle("is-open", openOcc === occ.id && openSession === occ.sessionId);
    const name = el("span", "wk-card-name", title);
    // One quiet line, as the reference: "30 min · My version", "70 min · 3 videos" (a start time first when set).
    const minutes = card.seconds > 0 ? t.minutes(Math.max(1, Math.round(card.seconds / 60))) : "";
    const meta = el("span", "wk-card-meta");
    meta.textContent = [
      occ.startTime ? clockLabel(occ.startTime) : t.allDay,
      minutes,
      card.videos.length > 1 ? t.videoCount(card.videos.length) : "",
      card.videos.some((v) => v.hasVersion) ? t.myVersion : "",
    ]
      .filter(Boolean)
      .join(" · ");
    open.append(name, meta);
    const play = el("button", "wk-play");
    play.type = "button";
    play.title = t.startOnYouTube;
    play.setAttribute("aria-label", t.startSessionLabel(title));
    play.disabled = session.sourceIds.length === 0;
    play.append(icon("play"));
    play.addEventListener("click", () => void startSession(occ.sessionId));
    const more = el("button", "wk-more", "⋯");
    more.type = "button";
    more.title = t.moreActions;
    more.setAttribute("aria-label", t.cardMenuLabel(title));
    more.setAttribute("aria-haspopup", "menu");
    more.setAttribute("aria-expanded", "false");
    more.addEventListener("click", () => openCardMenu(more, occ, session, { ...card, name: title }));
    const actions = el("div", "wk-card-actions");
    actions.append(play, more);
    li.append(cover, open, actions);
    dragToDay(li, { onDrop: (day) => void moveOccurrenceTo(occ, title, day), onClick: openCard });
    return li;
  }

  /**
   * Copies the workout's phone link, the same one each calendar event carries (Rachel, 2026-12-05: "Copy calendar
   * link" read as a link to play, so the playable link lives on the card). Says why when no video is cut yet.
   */
  async function copyWorkoutLink(session: SavedSession, name: string): Promise<void> {
    const link = await phoneLink(session, name);
    // No link yet: the panel says why and offers the set-up step, instead of copying something that can't play.
    if (!link) return openPhonePanel(session, name);
    await navigator.clipboard.writeText(link).then(
      () => toast(t.workoutLinkCopied, undefined, weekPageSettings.weekIcsToastMs),
      () => void openPhonePanel(session, name, true),
    );
  }

  // --- Open on phone (2026-12-05) ---------------------------------------------------------------------
  // A small panel with the workout's name and a QR code of its phone link: the same link as Copy workout link and
  // the calendar events, so all three open the same workout on the phone play page.

  const phonePanel = el("dialog", "mw-phone");
  phonePanel.setAttribute("aria-labelledby", "mw-phone-title");
  section.append(phonePanel);
  // A click on the dimmed page closes it, but not the 2nd or 3rd click of the double-click that opened it: that one
  // lands on the backdrop and closed the panel at once (messy eval M01, 2026-12-05).
  phonePanel.addEventListener("click", (e) => {
    if (e.target === phonePanel && e.detail <= 1) phonePanel.close();
  });

  async function openPhonePanel(session: SavedSession, name: string, copyFailed = false): Promise<void> {
    const made = await phoneWorkout(session, week?.sources ?? {}, savedById, name);
    const sources = week?.sources ?? {};
    const close = el("button", "mw-close", "×");
    close.type = "button";
    close.title = t.closePanel;
    close.setAttribute("aria-label", t.closePanel);
    close.addEventListener("click", () => phonePanel.close());
    const title = el("h2", "mw-phone-title", t.openOnPhone);
    title.id = "mw-phone-title";
    const parts: HTMLElement[] = [close, title, el("p", "mw-phone-name", name)];
    const setUp = (id: string): HTMLElement => {
      const b = el("button", made.link ? "mw-text-btn mw-phone-setup" : "mw-primary mw-phone-setup", t.phoneSetUp);
      b.type = "button";
      // It leaves for YouTube: the panel closes, so she doesn't come back to a dimmed page (messy eval M12).
      b.addEventListener("click", () => {
        phonePanel.close();
        void api.tabs.create({ url: setupUrl(id) });
      });
      return b;
    };
    if (!made.link) {
      parts.push(el("p", "mw-phone-note", t.phoneNone));
      if (made.notSetUp[0]) parts.push(setUp(made.notSetUp[0]));
    } else {
      const code = el("div", "mw-phone-qr");
      code.append(qrSvg(made.link, t.phoneQrLabel(name)));
      parts.push(code, el("p", "mw-phone-scan", t.phoneScan));
      const titles = (ids: string[]): string => ids.map((id) => sources[id]?.title || id).join(", ");
      if (made.notSetUp.length) parts.push(el("p", "mw-phone-note", t.phoneSomeMissing(titles(made.notSetUp))), setUp(made.notSetUp[0]));
      if (made.leftOut.length) parts.push(el("p", "mw-phone-note", t.phoneLeftOut(made.leftOut.join(", "))));
      const copy = el("button", "mw-secondary mw-phone-copy", t.copyWorkoutLink);
      copy.type = "button";
      const field = el("input", "mw-phone-link");
      field.readOnly = true;
      field.value = made.link;
      field.setAttribute("aria-label", t.phoneLinkLabel);
      const failed = el("p", "mw-phone-note", t.phoneCopyFailed);
      field.hidden = failed.hidden = !copyFailed;
      copy.addEventListener("click", () =>
        void navigator.clipboard.writeText(made.link).then(
          () => toast(t.workoutLinkCopied, undefined, weekPageSettings.weekIcsToastMs),
          () => {
            field.hidden = failed.hidden = false;
            field.select();
          },
        ),
      );
      parts.push(copy, failed, field);
    }
    phonePanel.replaceChildren(...parts);
    if (!phonePanel.open) phonePanel.showModal();
  }

  /** A card's "⋯": Reschedule, start time, Edit moves, remove from the day. Google Calendar lives in the details only. */
  function openCardMenu(anchor: HTMLElement, occ: Occurrence, session: SavedSession, card: SessionCard): void {
    if (menu.dataset.open === "true" && menuAnchor === anchor) return closeMenu();
    closeMenu();
    menuAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    const item = (label: string, action: () => void): HTMLElement => {
      const b = el("button", "mw-menu-item", label);
      b.type = "button";
      b.setAttribute("role", "menuitem");
      b.addEventListener("click", () => {
        closeMenu();
        action();
      });
      return b;
    };
    const timeRow = el("label", "mw-menu-time");
    const time = el("input", "mw-time");
    time.type = "time";
    time.value = occ.startTime ?? "";
    time.setAttribute("aria-label", t.startTimeLabel(card.name));
    time.addEventListener("change", () => void saveWeekChange((w) => setStartTime(w, occ.id, time.value)).then(after));
    timeRow.append(el("span", "", t.startTime), time);
    // Reschedule opens the day picker in the same place; Remove from calendar takes off only this day's entry.
    const only = session.sourceIds.length === 1 ? session.sourceIds[0] : "";
    menu.replaceChildren(
      item(t.reschedule, () => openMenu(anchor, (day) => void moveOccurrenceTo(occ, card.name, day))),
      timeRow,
      ...(only ? [item(t.setUp, () => void api.tabs.create({ url: setupUrl(only) }))] : []),
      item(t.copyWorkoutLink, () => void copyWorkoutLink(session, card.name)),
      item(t.removeFromCalendar, () => void removeFromDay(occ, card.name)),
      // A signpost, not a second entry: Google Calendar has one place (eval C06).
      el("p", "mw-menu-note", t.calendarWhere),
    );
    menu.classList.add("is-list");
    menu.hidden = false;
    menu.dataset.open = "true";
    const box = anchor.getBoundingClientRect();
    const host = section.getBoundingClientRect();
    menu.style.top = `${box.bottom - host.top + 4}px`;
    menu.style.left = `${Math.max(0, Math.min(box.right - host.left - menu.offsetWidth, host.width - menu.offsetWidth))}px`;
    menu.querySelector<HTMLElement>("button")?.focus();
  }

  /**
   * The phone play page's link for a workout (2026-12-05): each video that has a cut, as its saved version (or the
   * plain cut), in order. A video never cut has no moves to play and is left out; "" when none has one. The play
   * feature keeps the link within its budget and names the videos it had no room for.
   */
  async function phoneLink(session: SavedSession, name: string): Promise<string> {
    return phoneLinkFor(session, week?.sources ?? {}, savedById, name);
  }

  // --- The subscribed FitQ calendar (2026-12-05) ---------------------------------------------------

  let feed: FeedState | null = null;
  /** The calendar app picked before sync was turned on. */
  let feedAppDraft: CalendarApp = "google";
  /** Which screen of the Add to calendar panel is showing. */
  type FeedView = "choose" | "week" | "import" | "connect" | "app" | "check" | "manage";
  let feedView: FeedView = "choose";
  let feedManualOpen = false;
  let feedImportApp: CalendarApp | null = null;
  /** The subscription link, when Copy subscription link couldn't reach the clipboard: shown in a field instead. */
  let feedCopyFailed: string | null = null;

  /** The week bar's one calendar entry; a quiet "on" look while sync is on. */
  function renderFeedButton(): void {
    weekIcsBtn.querySelector(".label")!.textContent = t.weekIcs;
    weekIcsBtn.classList.toggle("is-on", feed?.on === true);
  }

  /** Turns the calendar on (a key the first time) and sends the plan. The feed's addresses, or null when it failed. */
  async function turnFeedOn(app: CalendarApp): Promise<ReturnType<typeof feedUrls> | null> {
    // The key in storage, not this page's copy: another My Week tab may have turned sync on (or off) meanwhile, and a
    // second key would leave the calendar already subscribed with no more updates (messy eval M06).
    const stored = await loadFeed();
    const state: FeedState = { ...(stored ?? {}), key: stored?.key ?? newFeedKey(), on: true, app };
    delete state.time;
    await saveFeed(state);
    feed = state;
    renderFeedButton();
    if (!(await syncFeed(true))) {
      toast(t.feedFailed);
      return null;
    }
    feed = await loadFeed();
    return feedUrls(await feedIdOf(state.key));
  }

  /** "Look for Gentle Yoga on Sunday": the next workout's name and weekday, or null when nothing is coming. */
  function nextWorkout(): { name: string; weekday: string } | null {
    if (!week) return null;
    const next = nextPlanned(week, isoDay(new Date()));
    return next ? { name: next.name, weekday: weekdayName(next.date) } : null;
  }

  function openFeedMenu(anchor: HTMLElement): void {
    if (menu.dataset.open === "true" && menuAnchor === anchor) return closeMenu();
    closeMenu();
    menuAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    feedView = "choose";
    feedManualOpen = false;
    feedImportApp = null;
    feedCopyFailed = null;
    renderFeedPanel();
    menu.classList.remove("is-list");
    menu.classList.add("is-panel");
    menu.hidden = false;
    menu.dataset.open = "true";
    const box = anchor.getBoundingClientRect();
    const host = section.getBoundingClientRect();
    menu.style.top = `${box.bottom - host.top + 4}px`;
    menu.style.left = `${Math.max(0, Math.min(box.left - host.left, host.width - menu.offsetWidth))}px`;
    menu.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }

  /** Shows another screen of the panel and puts focus on its first control. */
  function feedGo(view: FeedView): void {
    feedView = view;
    feedManualOpen = false;
    feedCopyFailed = null;
    renderFeedPanel();
    // The first control that can take focus: on an empty week the first choice is off, and focus fell to the page.
    menu.querySelector<HTMLElement>(".mw-feed-body button:not(:disabled), .mw-feed-body a")?.focus();
  }

  /**
   * The Add to calendar panel (2026-12-05, Rachel's reference). Choose: "This week only" (a file of the shown week) or
   * "Keep my calendar in sync" (subscribe once); with sync on, "Manage calendar sync" at the bottom. Then one screen
   * per step. The subscription address shows only under "Set up manually", labelled as for the calendar app.
   */
  function renderFeedPanel(): void {
    const on = feed?.on === true;
    const app: CalendarApp = feed?.app ?? feedAppDraft;
    const button = (cls: string, label: string, action: () => void): HTMLButtonElement => {
      const b = el("button", cls, label);
      b.type = "button";
      b.addEventListener("click", action);
      return b;
    };
    const option = (title: string, note: string, action: () => void, disabled = false): HTMLButtonElement => {
      const b = button("mw-feed-option", "", action);
      b.append(el("span", "mw-feed-option-title", title), el("span", "mw-feed-option-note", note));
      b.disabled = disabled;
      return b;
    };
    const appRow = (a: CalendarApp, action: () => void, current = false): HTMLButtonElement => {
      const b = button(`mw-feed-app-row${current ? " is-on" : ""}`, "", action);
      b.append(el("span", "", t.feedApps[a]), el("span", "mw-feed-chev", "›"));
      return b;
    };
    const head = (title: string, back?: FeedView): HTMLElement => {
      const h = el("div", "mw-feed-head");
      if (back) {
        const b = button("mw-feed-back", "‹", () => feedGo(back));
        b.setAttribute("aria-label", t.feedBack);
        h.append(b);
      }
      h.append(el("h3", "mw-feed-title", title));
      return h;
    };
    const body = el("div", "mw-feed-body");
    // "Calendar sync is on." with Manage calendar sync, wherever sync may just have been turned on.
    const syncOnLine = (): HTMLElement[] => (on ? [el("p", "mw-feed-small mw-feed-on", t.feedSyncOn), button("mw-text-btn mw-feed-on-manage", t.feedManage, () => feedGo("manage"))] : []);
    const days = weekOf(shownDay);
    const coming = comingInWeek(days, isoDay(new Date()));
    let top: HTMLElement;

    if (feedView === "choose") {
      top = head(t.feedChooseTitle);
      body.append(
        option(t.feedWeekOption, coming.length ? t.feedWeekOptionNote(range.textContent ?? "") : t.feedWeekOptionNone, () => feedGo("week"), coming.length === 0),
        option(t.feedSyncOption, t.feedSyncOptionNote, () => feedGo(on ? "manage" : "connect")),
      );
      if (on) body.append(button("mw-text-btn mw-feed-manage", t.feedManage, () => feedGo("manage")));
    } else if (feedView === "week") {
      top = head(t.feedWeekTitle, "choose");
      const chips = el("div", "mw-feed-chips");
      chips.append(el("span", "mw-feed-chip", range.textContent ?? ""), el("span", "mw-feed-chip is-soft", t.feedWorkouts(coming.length)));
      const list = el("ul", "mw-feed-list");
      for (const occ of coming) {
        const session = week!.sessions[occ.sessionId];
        const short = fromIsoDay(occ.date).toLocaleDateString("en-US", { weekday: "short" });
        list.append(el("li", "", t.feedWeekRow(short, occ.startTime ? clockLabel(occ.startTime) : t.allDay, cardTitle(session, week!.sources))));
      }
      body.append(
        chips,
        list,
        button("mw-primary mw-feed-direct", t.feedWeekFile, () => void downloadWeek()),
        button("mw-text-btn mw-feed-howto", t.feedHowImport, () => feedGo("import")),
      );
    } else if (feedView === "import") {
      top = head(t.feedImportTitle, "week");
      body.append(el("p", "mw-feed-small", t.feedImportNote));
      for (const a of calendarApps) {
        body.append(appRow(a, () => {
          feedImportApp = feedImportApp === a ? null : a;
          renderFeedPanel();
        }, feedImportApp === a));
        if (feedImportApp === a) {
          const ol = el("ol", "mw-feed-steps");
          for (const line of t.feedImportSteps[a]) ol.append(el("li", "", line));
          body.append(ol);
        }
      }
    } else if (feedView === "connect") {
      top = head(t.feedConnectTitle, "choose");
      body.append(el("p", "mw-feed-small", t.feedConnectNote));
      for (const a of calendarApps) {
        body.append(appRow(a, () => {
          feedAppDraft = a;
          if (feed) feed = { ...feed, app: a };
          feedGo("app");
        }, a === app));
      }
    } else if (feedView === "app") {
      const c = t.feedConnect[app];
      top = head(c.title, on ? "manage" : "connect");
      // Disabled while it works: a second click opened a second tab (messy eval M05).
      const open = button("mw-primary mw-feed-direct", c.open, () => {
        open.disabled = true;
        void turnFeedOn(app).then((urls) => {
          open.disabled = false;
          if (!urls) return;
          void api.tabs.create({ url: app === "google" ? urls.google : app === "outlook" ? urls.outlook : urls.webcal });
          feedGo("check");
        });
      });
      body.append(open, el("p", "mw-feed-small mw-feed-finish", c.finish));
      const manual = button("mw-text-btn mw-feed-manual", t.feedManual, () => {
        feedManualOpen = !feedManualOpen;
        renderFeedPanel();
      });
      manual.setAttribute("aria-expanded", String(feedManualOpen));
      body.append(manual);
      if (feedManualOpen) {
        const ol = el("ol", "mw-feed-steps");
        for (const line of c.manual) ol.append(el("li", "", line));
        const copy = button("mw-secondary mw-feed-copy", t.feedCopy, () => {
          copy.disabled = true;
          void turnFeedOn(app).then(async (urls) => {
            copy.disabled = false;
            if (!urls) return;
            const copied = await navigator.clipboard.writeText(urls.https).then(
              () => true,
              () => false,
            );
            // Not a toast that vanishes: the link stays in the panel, selected, the way Open on phone does it.
            feedCopyFailed = copied ? null : urls.https;
            renderFeedPanel();
            menu.querySelector<HTMLElement>(copied ? ".mw-feed-copy" : ".mw-feed-link")?.focus();
            menu.querySelector<HTMLInputElement>(".mw-feed-link")?.select();
            if (copied) toast(t.feedCopied, undefined, weekPageSettings.weekIcsToastMs);
          });
        });
        body.append(ol, copy);
        if (feedCopyFailed) {
          const field = el("input", "mw-feed-link");
          field.readOnly = true;
          field.value = feedCopyFailed;
          field.setAttribute("aria-label", t.feedLinkLabel);
          body.append(el("p", "mw-feed-small mw-feed-copy-failed", t.feedCopyFailed), field);
        }
        body.append(el("p", "mw-feed-small", t.feedCopyNote));
      }
      body.append(...syncOnLine());
    } else if (feedView === "check") {
      top = head(t.feedCheckTitle);
      const next = nextWorkout();
      body.append(
        el("p", "mw-feed-check", next ? t.feedCheck(next.name, next.weekday) : t.feedCheckNone),
        el("p", "mw-feed-small", t.feedDelay),
        ...syncOnLine(),
        button("mw-primary mw-feed-direct mw-feed-done", t.feedDone, () => closeMenu()),
      );
    } else {
      top = head(t.feedManageTitle, "choose");
      body.append(appRow(app, () => feedGo("connect"), true), button("mw-text-btn mw-feed-setup", t.feedSetupAgain, () => feedGo("app")));
      const fetched = el("p", "mw-feed-small mw-feed-fetched");
      fetched.hidden = true;
      body.append(fetched);
      if (feed) {
        void feedIdOf(feed.key)
          .then(feedStatus)
          .then((seen) => {
            if (!seen) return;
            const by = seen.by === "google" ? t.feedApps.google : seen.by === "apple" ? t.feedApps.apple : seen.by === "calendar" ? "A calendar app" : t.feedApps.outlook;
            const when = new Date(seen.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
            fetched.textContent = t.feedFetched(by, when);
            fetched.hidden = false;
          });
      }
      body.append(
        button("mw-text-btn mw-feed-stop", t.feedStop, () => {
          if (!window.confirm(t.feedStopConfirm)) return;
          feedAppDraft = app;
          const key = feed?.key;
          closeMenu();
          void (async () => {
            if (key) await deleteFeed(key);
            await saveFeed(null);
            feed = null;
            renderFeedButton();
            toast(t.feedStopped, undefined, weekPageSettings.weekIcsToastMs);
          })();
        }),
      );
    }
    menu.replaceChildren(top, body);
  }

  /**
   * One scheduled day in a workout's details: "Sun, Dec 6 · All day" (or "· 8:00 AM") and Change date or time, the
   * one place to set them (2026-12-05, Rachel's reference). Calendars get the day through Add to calendar in the week
   * bar, not per day.
   */
  function calendarRow(occ: Occurrence, _session: SavedSession, name: string, seconds: number): HTMLElement {
    const row = el("li", "mw-sched-row");
    row.dataset.occ = occ.id;
    if (occ.id === openFromOcc) row.classList.add("is-current");
    const when = el("span", "mw-sched-when", `${shortDayLabel(occ.date)} · ${occ.startTime ? clockLabel(occ.startTime) : t.allDay}`);
    const change = el("button", "mw-text-btn mw-sched-change", t.changeDateTime);
    change.type = "button";
    change.setAttribute("aria-label", `${t.changeDateTime}: ${name}, ${shortDayLabel(occ.date)}`);
    change.addEventListener("click", () => openScheduleDialog(occ, name, seconds));
    // Remove sits beside Change date or time: the same Undo toast as the card's ⋯ Remove. Focus then goes to the next
    // day's Change date or time, or to Start when no day is left.
    const remove = el("button", "mw-text-btn mw-sched-remove", t.removeFromWeek);
    remove.type = "button";
    remove.setAttribute("aria-label", `${t.removeFromWeek}: ${name}, ${shortDayLabel(occ.date)}`);
    remove.addEventListener("click", () =>
      void removeFromDay(occ, name).then(() =>
        editor.querySelector<HTMLElement>(".mw-sched-change, .mw-detail-start")?.focus({ preventScroll: true }),
      ),
    );
    row.append(when, change, remove);
    return row;
  }

  // --- Schedule workout: date and an optional time (2026-12-05) -------------------------------------------
  const scheduleDialog = el("dialog", "mw-phone mw-sched-dialog");
  scheduleDialog.setAttribute("aria-labelledby", "mw-schedule-title");
  section.append(scheduleDialog);
  scheduleDialog.addEventListener("click", (e) => {
    if (e.target === scheduleDialog && e.detail <= 1) scheduleDialog.close();
  });

  /** Times offered: All day, then every half hour from 5:00 AM to 10:00 PM (plus the current one if it is between). */
  function timeChoices(current: string): string[] {
    const list: string[] = [];
    for (let m = 5 * 60; m <= 22 * 60; m += 30) list.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    if (current && !list.includes(current)) list.push(current);
    return list.sort();
  }

  function openScheduleDialog(occ: Occurrence, name: string, seconds: number): void {
    const close = el("button", "mw-close", "×");
    close.type = "button";
    close.title = t.closePanel;
    close.setAttribute("aria-label", t.closePanel);
    close.addEventListener("click", () => scheduleDialog.close());
    const title = el("h2", "mw-phone-title", t.scheduleDialogTitle);
    title.id = "mw-schedule-title";
    const dateLabel = el("label", "mw-schedule-field");
    const date = el("input", "mw-schedule-input");
    date.type = "date";
    date.value = occ.date;
    date.min = isoDay(new Date());
    dateLabel.append(el("span", "", t.scheduleDate), date);
    const timeLabel = el("label", "mw-schedule-field");
    const time = el("select", "mw-schedule-input");
    const allDay = el("option", "", t.allDay);
    allDay.value = "";
    time.append(allDay);
    for (const v of timeChoices(occ.startTime ?? "")) {
      const o = el("option", "", clockLabel(v));
      o.value = v;
      time.append(o);
    }
    time.value = occ.startTime ?? "";
    const span = el("p", "mw-phone-note mw-schedule-range");
    const showRange = (): void => {
      span.textContent = time.value ? clockRange(time.value, seconds / 60) : "";
      span.hidden = !time.value;
    };
    time.addEventListener("change", showRange);
    showRange();
    timeLabel.append(el("span", "", t.scheduleTime), time, span);
    const save = el("button", "mw-primary mw-schedule-save", t.scheduleSave);
    save.type = "button";
    save.addEventListener("click", () => {
      // A typed date before today (the picker greys those out, typing doesn't): the browser says so, nothing moves
      // into the past (messy eval M09). A cleared date keeps the day.
      if (date.value && !date.checkValidity()) {
        date.reportValidity();
        return;
      }
      const day = date.value || occ.date;
      const at = time.value;
      scheduleDialog.close();
      void saveWeekChange((w) => setStartTime(moveOccurrence(w, occ.id, day), occ.id, at)).then((w) => {
        if (day !== occ.date) showOn(day, occ.id, t.movedChip(weekdayName(day)));
        after(w);
        notify(day !== occ.date ? t.moved(name, weekdayName(day)) : t.savedTime(name, at ? clockLabel(at) : t.allDay));
        // The details were redrawn and the button focus would return to is gone: focus its new copy, not the page.
        editor.querySelector<HTMLElement>(`.mw-sched-row[data-occ="${CSS.escape(occ.id)}"] .mw-sched-change`)?.focus({ preventScroll: true });
      });
    });
    scheduleDialog.replaceChildren(close, title, dateLabel, timeLabel, save);
    if (!scheduleDialog.open) scheduleDialog.showModal();
    time.focus();
  }

  /** "Scheduled": the workout's days from today on, each with Add to Google Calendar. Null when none are coming. */
  function scheduledBlock(session: SavedSession, name: string, seconds: number): HTMLElement | null {
    if (!week) return null;
    const today = isoDay(new Date());
    const coming = week.occurrences
      .filter((o) => o.sessionId === session.id && o.date >= today)
      .sort((a, b) => (a.date + (a.startTime ?? "")).localeCompare(b.date + (b.startTime ?? "")));
    if (coming.length === 0) return null;
    const max = weekPageSettings.maxScheduledRows;
    // The day the details were opened from is always listed, in its place: the rows stay in time order and "+ N more"
    // stands where days were left out (eval C08).
    const fromAt = coming.findIndex((o) => o.id === openFromOcc);
    const head = fromAt >= max ? coming.slice(0, max - 1) : coming.slice(0, max);
    const between = fromAt >= max ? fromAt - (max - 1) : 0;
    const after = coming.length - head.length - between - (fromAt >= max ? 1 : 0);
    const box = el("section", "mw-sched");
    box.setAttribute("aria-label", t.scheduledHeading);
    const list = el("ul", "mw-sched-list");
    list.append(...head.map((o) => calendarRow(o, session, name, seconds)));
    if (between > 0) list.append(el("li", "mw-sched-more", t.moreBetween(between)), calendarRow(coming[fromAt], session, name, seconds));
    box.append(el("h4", "mw-sched-title", t.scheduledHeading), list);
    if (after > 0) box.append(el("p", "mw-sched-more", t.moreLater(after)));
    return box;
  }

  /** The shown week's workouts from today on, in day order (the ones "Add week to calendar" puts in the file). */
  function comingInWeek(days: string[], today: string): Occurrence[] {
    if (!week) return [];
    return days
      .filter((day) => day >= today)
      .flatMap((day) => occurrencesOn(week!, day))
      .filter((occ) => (week!.sessions[occ.sessionId]?.sourceIds.length ?? 0) > 0);
  }

  /**
   * "Add week to calendar" (2026-12-05): the shown week's coming workouts as one .ics file, each event with the same
   * title and text as a single Add (phone link first). Google's add link makes one event per click; a file makes a
   * whole week in one go. Downloaded through a link: no permission.
   */
  async function downloadWeek(): Promise<void> {
    if (!week) return;
    const days = weekOf(shownDay);
    const occs = comingInWeek(days, isoDay(new Date()));
    if (occs.length === 0) return toast(t.weekIcsNone);
    const events: IcsEvent[] = [];
    for (const occ of occs) {
      const session = week.sessions[occ.sessionId];
      const name = cardTitle(session, week.sources);
      const card = describeSession(session, week.sources, versions, versionSecs, []);
      const phone = await phoneLink(session, name);
      if (!week) return;
      events.push({
        id: occ.id,
        title: sessionEventTitle(name),
        date: occ.date,
        startTime: occ.startTime,
        minutes: card.seconds / 60,
        details: sessionDetails(session, week.sources, versionSecs, phone),
      });
    }
    const url = URL.createObjectURL(new Blob([weekIcs(events)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = weekIcsName(days[0], days[6]);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast(t.weekIcsDone(events.length), undefined, weekPageSettings.weekIcsToastMs);
  }

  function renderBoard(): void {
    const days = weekOf(shownDay);
    const today = isoDay(new Date());
    range.textContent = t.weekRange(monthDay(days[0]), monthDay(days[6]));
    todayBtn.hidden = days.includes(today);
    // The button always opens the menu (the calendar link does not depend on this week); only the file needs a workout.
    weekIcsBtn.dataset.empty = String(!week || comingInWeek(days, today).length === 0);
    board.replaceChildren(...days.map((day) => dayColumn(day, today)));
    if (revealCard && panes.calendar) {
      board.querySelector(`[data-id="${CSS.escape(revealCard)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
    revealCard = "";
  }

  function selectDay(day: string): void {
    shownDay = day;
    renderBoard();
  }

  /** Small line icons, drawn in the text colour. Decorative. */
  function icon(name: "clock" | "play" | "calendar"): SVGSVGElement {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("wk-icon");
    const paths = { clock: ["M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17z", "M12 7.5v5l3 2"], play: ["M8 5.5v13l10.5-6.5z"],
      calendar: ["M5.5 6.5h13a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z", "M4.5 10.5h15", "M8.5 4.5v4", "M15.5 4.5v4"],
    }[name];
    if (name === "play") svg.classList.add("is-filled");
    for (const d of paths) {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      svg.append(p);
    }
    return svg;
  }

  function renderWeek(): void {
    // A redraw mid-drag would replace the lifted item; the drop redraws anyway.
    if (dragInProgress) return;
    // First visit (nothing in My Week yet): the three steps and Import's paste box above the empty week.
    const first = !week || (Object.keys(week.sources).length === 0 && Object.keys(week.sessions).length === 0);
    const wasFirst = section.classList.contains("is-first");
    section.classList.toggle("is-first", first);
    if (first && !wasFirst && importPanel.hidden) openImport(true);
    // Keyboard users keep their place: the control that had focus is focused again on the redrawn item.
    const active = document.activeElement instanceof HTMLElement && section.contains(document.activeElement) ? document.activeElement : null;
    const holder = active?.closest<HTMLElement>("[data-id]");
    const keep = active && holder ? { id: holder.dataset.id ?? "", cls: active.classList[active.classList.length - 1] } : null;
    // The Library: every saved video, imported playlists kept together (issue #93).
    const count = week ? libraryCount(week) : 0;
    trayCount.textContent = count ? String(count) : "";
    // All · Playlists · My versions: what the Library shows (issue #97).
    const items = week && filter !== "workouts" ? libraryItems(week).filter((item) => filter !== "playlists" || item.kind === "playlist") : [];
    // Workouts she put together are rows of the same list (round 2), newest first, above the videos; the Workouts tab
    // shows only them. One-video workouts are that video: listed only once renamed. Not offered in Select videos.
    const sessions =
      week && (filter === "all" || filter === "workouts") && !(selecting && !addDay)
        ? listSessions(week).filter((s) => s.sourceIds.length > 0 && listedInWorkouts(s, week!.sources, week!.playlists))
        : [];
    const rows = [
      ...sessions.map((s) => workoutRow(s.id)),
      ...items.map((item) => (item.kind === "playlist" ? playlistRow(item) : trayRow(item.source))),
    ].filter((x): x is HTMLElement => x !== null);
    trayEmpty.textContent = filter === "playlists" && count > 0 ? t.playlistsEmpty : filter === "workouts" ? t.workoutsEmpty : t.trayEmpty;
    trayEmpty.hidden = rows.length > 0;
    trayList.replaceChildren(...rows);
    sessionsEmpty.hidden = true;
    byId("mw-sessions-bar").hidden = true;
    sessionList.replaceChildren();
    libraryAll.hidden = filter === "versions";
    versionsBox.hidden = filter !== "versions";
    renderFilters();
    renderVersions();
    // "View in My Week"'s Library row keeps its light light through the redraws of its few seconds.
    if (located.id && Date.now() - located.at < weekPageSettings.freshMs) {
      const row = trayList.querySelector<HTMLElement>(`[data-id="${CSS.escape(located.id)}"]`);
      row?.classList.add("is-located");
      row?.style.setProperty("animation-delay", `${located.at - Date.now()}ms`);
    }
    renderBoard();
    renderAdding();
    renderTrayPick();
    renderEditor();
    if (keep && !focusAfter) {
      section.querySelector<HTMLElement>(`[data-id="${CSS.escape(keep.id)}"] .${CSS.escape(keep.cls)}`)?.focus({ preventScroll: true });
    }
    if (focusAfter) {
      board.querySelector<HTMLElement>(`[data-id="${CSS.escape(focusAfter)}"] .wk-more`)?.focus({ preventScroll: true });
      focusAfter = "";
    }
    if (fresh.size) {
      // The light lasts its whole fade, also through the redraws that follow a save (the storage echo redraws
      // within milliseconds and used to wipe it: issue 118). A redraw picks the fade up where it was, never anew.
      const lit = fresh;
      if (!freshAt) {
        freshAt = Date.now();
        document.querySelector("#my-week .is-fresh")?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
        window.setTimeout(() => {
          if (fresh !== lit) return;
          fresh = new Set();
          freshAt = 0;
        }, weekPageSettings.freshMs);
      }
      for (const item of section.querySelectorAll<HTMLElement>(".is-fresh")) item.style.animationDelay = `${freshAt - Date.now()}ms`;
    }
  }

  // --- Library filters and My versions (issue #97) ------------------------------------------------------

  const filterNames = { all: t.filterAll, playlists: t.filterPlaylists, workouts: t.filterWorkouts, versions: t.filterVersions } as const;

  function renderFilters(): void {
    if (filtersEl.childElementCount === 0) {
      filtersEl.setAttribute("aria-label", t.filtersLabel);
      filtersEl.replaceChildren(
        ...(Object.keys(filterNames) as (keyof typeof filterNames)[]).map((key) => {
          const b = el("button", "mw-tab", filterNames[key]);
          b.type = "button";
          b.setAttribute("role", "tab");
          b.dataset.filter = key;
          b.addEventListener("click", () => setFilter(key));
          return b;
        }),
      );
    }
    for (const b of filtersEl.querySelectorAll<HTMLButtonElement>(".mw-tab")) {
      const on = b.dataset.filter === filter;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
  }

  function setFilter(next: typeof filter): void {
    filter = next;
    // Picking for a day or a workout happens in All.
    if (next === "versions" && addDay) stopAdding();
    if (next !== "all" && selecting) selecting = false;
    renderWeek();
  }

  /** My versions: one compact row per saved preference. The loading line shows only while it is loading. */
  function renderVersions(): void {
    if (filter !== "versions") return;
    if (!versionsLoaded) {
      versionsStatus.textContent = t.versionsLoading;
      versionsStatus.hidden = false;
      versionList.replaceChildren();
      return;
    }
    const rows = myVersionRows(myEntries, versions, week?.sources ?? {}, versionSecs);
    versionsStatus.textContent = rows.length ? "" : t.versionsEmpty;
    versionsStatus.hidden = rows.length > 0;
    versionList.replaceChildren(...rows.map(versionRow));
  }

  function versionRow(row: ReturnType<typeof myVersionRows>[number]): HTMLElement {
    const { video } = row;
    const li = el("li", "mw-version-row");
    li.dataset.id = `v:${video.videoId}`;
    const text = words(video.title, video.channel);
    text.append(badge());
    const start = el("button", "mw-primary mw-start-yt", t.startOnYouTube);
    start.type = "button";
    start.setAttribute("aria-label", t.startOnYouTubeLabel(video.title));
    // The plain watch page: the card switches on there by itself with the saved preference.
    start.addEventListener("click", () => openVideo(video.videoId));
    const schedule = scheduleButton(video.title, (day) => void scheduleFactsOn(video, day));
    const actions = el("div", "mw-row-actions");
    actions.append(start, schedule);
    li.append(thumb(video.thumbnailUrl, row.length, false), text, actions);
    return li;
  }

  /** A saved version onto a day: its one-video workout (reused when it exists), also when it is not in the Library. */
  async function scheduleFactsOn(video: VideoFacts, day: string): Promise<void> {
    const occId = newWeekId("o");
    let placed: Occurrence | null = null;
    const w = await saveWeekChange((x) => {
      const out = scheduleVideoFacts(x, video, day, { session: newWeekId("s"), occurrence: occId }, new Date());
      placed = out.occurrence;
      return out.week;
    });
    const at = (placed as Occurrence | null)?.id ?? occId;
    showOn(day, at, chipFor(day, at !== occId));
    after(w);
    notify(scheduledLine(video.title, weekdayName(day), at !== occId));
  }

  // --- The two panes (issue 116) and the divider between them ------------------------------------------------

  let panes: Panes = { calendar: true, library: true };
  /** Too narrow for both panes side by side: one shows at a time, and the header buttons switch between them. */
  const onePaneQuery = window.matchMedia(`(max-width: ${weekPageSettings.onePaneBelow - 1}px)`);
  let onePane = onePaneQuery.matches;

  /**
   * Shows the panes as asked (on a narrow window only `prefer`, the pane just asked for, when both would be open),
   * sets both header toggles, and remembers it in this browser (not a choice the narrow window forced).
   */
  function setPanes(asked: Panes, prefer: keyof Panes = "calendar"): void {
    const next = fitPanes(asked, onePane, prefer);
    panes = next;
    section.classList.toggle("is-one-pane", onePane);
    section.classList.toggle("drawer-closed", !next.library);
    section.classList.toggle("calendar-closed", !next.calendar);
    // The full page and the panel word select mode a little differently (numbers, "Continue"): redraw the ticks.
    if (week) renderTrayPick();
    // My Week | Library: two switches, each pink while its view is on screen (both = side by side).
    for (const [b, on, label, aria] of [
      [calendarToggle, next.calendar, t.navWeek, t.calendarToggleLabel(next.calendar)],
      [drawerToggle, next.library, t.navLibrary, t.libraryToggleLabel(next.library)],
    ] as const) {
      b.querySelector(".label")!.textContent = label;
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", aria);
    }
    // Back to both open: the remembered width, fitted to the room there is now.
    if (next.calendar && next.library) setLibraryWidth(libraryWidth, false);
    // A narrow window that switched to the Library after "View in My Week": the video is there, lit.
    if (next.library && locate) queueMicrotask(revealInLibrary);
    if (onePane) return;
    try {
      localStorage.setItem(weekPageSettings.openKey, next.library ? "1" : "0");
      localStorage.setItem(weekPageSettings.calendarOpenKey, next.calendar ? "1" : "0");
    } catch {
      // Not remembered: fine.
    }
  }

  // --- The divider between the calendar and the Library -------------------------------------------------

  const widthLimits = { min: weekPageSettings.minLibraryWidth, minCalendar: weekPageSettings.minCalendarWidth };
  let libraryWidth: number = weekPageSettings.libraryWidth;

  /** The room beside the calendar: the row's width less the divider itself. Measured once per drag (see wireSplit). */
  const roomBeside = (): number =>
    (byId("mw-drawer").parentElement?.getBoundingClientRect().width || window.innerWidth) - split.getBoundingClientRect().width;

  function setLibraryWidth(wanted: number, remember: boolean, room?: number): void {
    const total = room ?? roomBeside();
    libraryWidth = clampLibraryWidth(wanted, total, widthLimits);
    section.style.setProperty("--library-width", `${libraryWidth}px`);
    split.setAttribute("aria-valuenow", String(libraryWidth));
    split.setAttribute("aria-valuemin", String(widthLimits.min));
    split.setAttribute("aria-valuemax", String(Math.max(widthLimits.min, Math.round(total - widthLimits.minCalendar))));
    if (!remember) return;
    try {
      // Remembered as a share of the row, so a wider or narrower window keeps the same split.
      localStorage.setItem(weekPageSettings.widthKey, (libraryWidth / Math.max(1, total)).toFixed(4));
    } catch {
      // Not remembered: fine.
    }
  }

  function wireSplit(): void {
    split.setAttribute("aria-label", t.splitLabel);
    split.title = t.splitLabel;
    let saved = Number.NaN;
    try {
      saved = Number(localStorage.getItem(weekPageSettings.widthKey) ?? Number.NaN);
    } catch {
      // Not remembered: the default width.
    }
    // A share of the row (0..1), or an older save in px.
    const start = Number.isFinite(saved) && saved > 0 ? (saved <= 1 ? saved * roomBeside() : saved) : weekPageSettings.libraryWidth;
    setLibraryWidth(start, false);
    split.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      split.setPointerCapture(e.pointerId);
      split.classList.add("is-dragging");
      document.body.classList.add("is-resizing");
      // The Library's right edge stays put: its width is that edge minus the pointer.
      const right = byId("mw-drawer").getBoundingClientRect().right;
      const half = split.getBoundingClientRect().width / 2;
      // Dropped at the row's far left the calendar folds, at its far right the Library (issue 116); the pane that would
      // fold is dimmed while the pointer is there.
      const row = byId("mw-drawer").parentElement!.getBoundingClientRect();
      const startWidth = libraryWidth;
      const fold = (ev: PointerEvent) => splitDrop(ev.clientX - row.left, row.width, weekPageSettings.splitSnap);
      // Smooth (Rachel 2026-12-04): everything is measured once here; while the pointer moves, the width is written
      // at most once per frame and nothing is read back from the page.
      const room = roomBeside();
      let pending: PointerEvent | null = null;
      let frame = 0;
      const paint = (): void => {
        frame = 0;
        if (!pending) return;
        const ev = pending;
        pending = null;
        setLibraryWidth(right - ev.clientX - half, false, room);
        const f = fold(ev);
        if (f) section.dataset.fold = f;
        else delete section.dataset.fold;
        // Says what letting go will do, next to the pointer; gone again once the pointer leaves the edge.
        foldHint.hidden = !f;
        if (f) {
          foldHint.textContent = t.releaseToHide(f);
          foldHint.style.top = `${ev.clientY}px`;
          foldHint.style.left = `${f === "calendar" ? ev.clientX + 16 : ev.clientX - 16 - foldHint.offsetWidth}px`;
        }
      };
      const move = (ev: PointerEvent): void => {
        pending = ev;
        if (!frame) frame = requestAnimationFrame(paint);
      };
      const end = (ev: PointerEvent, dropped: boolean): void => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        if (pending) {
          pending = null;
          setLibraryWidth(right - ev.clientX - half, false, room);
        }
        split.classList.remove("is-dragging");
        document.body.classList.remove("is-resizing");
        delete section.dataset.fold;
        foldHint.hidden = true;
        split.removeEventListener("pointermove", move);
        split.removeEventListener("pointerup", up);
        split.removeEventListener("pointercancel", cancel);
        const f = dropped ? fold(ev) : null;
        if (!f) return setLibraryWidth(libraryWidth, true);
        // The width before the drag stays the Library's width for when both panes are open again.
        setLibraryWidth(startWidth, false);
        setPanes({ calendar: f !== "calendar", library: f !== "library" });
      };
      const up = (ev: PointerEvent): void => end(ev, true);
      const cancel = (ev: PointerEvent): void => end(ev, false);
      split.addEventListener("pointermove", move);
      split.addEventListener("pointerup", up);
      split.addEventListener("pointercancel", cancel);
    });
    split.addEventListener("keydown", (e) => {
      // Left widens the Library (the divider moves left), right narrows it; Home and End go to the limits.
      const step = weekPageSettings.splitStep;
      const to = { ArrowLeft: libraryWidth + step, ArrowRight: libraryWidth - step, Home: 1e6, End: 0 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      setLibraryWidth(to, true);
    });
    // A window made narrower keeps the calendar usable: the Library gives way (not remembered).
    window.addEventListener("resize", () => setLibraryWidth(libraryWidth, false));
  }

  // --- The open session (step 3): its videos in order ---------------------------------------------------

  /** The session open in the editor, and which of its videos show their moves (by place). */
  let openSession: string | null = null;
  /** The calendar card the details were opened from: its day is marked in "Scheduled". */
  let openFromOcc = "";
  let openMoves = new Set<number>();

  /** A new workout not saved yet (Create workout's preview): its videos in order and its name. */
  let draft: { ids: string[]; name: string; named: boolean } | null = null;
  /** Where she was before the details opened (panes and the Library's scroll): Close goes back there. */
  let detailsReturn: { panes: Panes; drawerTop: number; pageTop: number } | null = null;
  const drawer = byId("mw-drawer");
  const detailsOpen = (): boolean => detailsReturn !== null;

  /** The details take the right pane (issue 118): the Library gives way to them until Close. */
  function showDetails(): void {
    if (!detailsReturn) detailsReturn = { panes, drawerTop: drawer.scrollTop, pageTop: window.scrollY };
    if (!panes.library) setPanes({ ...panes, library: true }, "library");
    section.classList.add("is-details");
    drawer.scrollTop = 0;
    closeMenu();
  }

  function closeDetails(): void {
    const back = detailsReturn;
    openSession = null;
    draft = null;
    detailsReturn = null;
    section.classList.remove("is-details");
    openOcc = "";
    renderEditor();
    renderBoard();
    if (!back) return;
    if (back.panes.library !== panes.library || back.panes.calendar !== panes.calendar) setPanes(back.panes);
    drawer.scrollTop = back.drawerTop;
    window.scrollTo({ top: back.pageTop });
  }

  /**
   * × or Esc on the details: closes them and puts focus back on what opened them, the calendar card or the Library's
   * Workouts row, so a keyboard user keeps their place (messy eval M02).
   */
  function closeDetailsToOpener(): void {
    const fromOcc = openFromOcc;
    const session = openSession;
    closeDetails();
    const card = fromOcc ? board.querySelector<HTMLElement>(`[data-id="${CSS.escape(fromOcc)}"] .wk-card-open`) : null;
    const row = session ? trayList.querySelector<HTMLElement>(`[data-id="${CSS.escape(`wk:${session}`)}"] .mw-source-open`) : null;
    (card ?? row)?.focus({ preventScroll: true });
  }

  /** A workout's details, opened on purpose (a calendar card, a Workouts entry). */
  function openEditor(id: string, fromOcc = ""): void {
    if (openSession !== id) openMoves = new Set();
    openFromOcc = fromOcc;
    openSession = id;
    draft = null;
    showDetails();
    renderEditor();
    editor.scrollIntoView({ block: "nearest", behavior: "smooth" });
    editor.querySelector<HTMLElement>(".mw-editor-start")?.focus({ preventScroll: true });
  }

  /** Create workout (two or more ticked): the preview, nothing saved until Save workout or Schedule workout. */
  function openDraft(ids: string[]): void {
    if (!week) return;
    openSession = null;
    draft = { ids: [...ids], name: workoutName(week, ids), named: false };
    showDetails();
    renderEditor();
    editor.scrollIntoView({ block: "nearest", behavior: "smooth" });
    editor.querySelector<HTMLInputElement>(".mw-draft-name")?.focus({ preventScroll: true });
  }

  /** Saves the preview as a workout; then back to the Library, ticks cleared. Gives the new workout. */
  async function saveDraft(): Promise<SavedSession | null> {
    if (!week || !draft) return null;
    const videos = draft.ids.map((id) => week!.sources[id]).filter((v): v is Source => v !== undefined);
    if (videos.length === 0) return null;
    const { session } = await saveNewSession(videos, draft.name);
    picks = [];
    closeDetails();
    fresh = new Set([session.id]);
    freshAt = 0;
    after(await loadWeek());
    return session;
  }

  function renderDraft(): void {
    if (!week || !draft) return;
    const d = draft;
    // "← Back", "Create workout", the name, "3 videos · 25:00", the numbered order, Save workout (the reference).
    const back = el("button", "mw-text-btn mw-back", `← ${t.back}`);
    back.type = "button";
    back.addEventListener("click", closeDetails);
    const head = el("div", "mw-draft-head");
    head.append(back, el("h3", "mw-draft-title", t.createWorkoutTitle));
    const label = el("label", "mw-draft-label");
    const field = el("input", "mw-draft-name");
    field.type = "text";
    field.maxLength = 80;
    field.value = d.name;
    field.spellcheck = false;
    field.addEventListener("input", () => {
      d.name = field.value;
      d.named = true;
    });
    // Until she types a name, the suggested one follows the order ("first title + 1 more").
    const reorder = (from: number, to: number): void => {
      d.ids.splice(to, 0, ...d.ids.splice(from, 1));
      if (!d.named && week) d.name = workoutName(week, d.ids);
      renderEditor();
    };
    label.append(el("span", "", t.workoutNameLabel), field);
    const total = d.ids.reduce((sum, id) => sum + (versionSecs[id] || week!.sources[id]?.durationSeconds || 0), 0);
    const meta = el("p", "mw-draft-meta", t.workoutMeta(d.ids.length, formatLength(total)));
    const list = el("ol", "mw-order-list");
    list.setAttribute("aria-label", t.orderLabel(d.name || t.draftTitle));
    d.ids.forEach((videoId, place) => {
      const source = week!.sources[videoId];
      if (!source) return;
      const li = el("li", "mw-order");
      li.dataset.place = String(place);
      const top = el("div", "mw-order-top");
      const len = formatLength(versionSecs[videoId] || source.durationSeconds);
      const handle = el("button", "mw-secondary mw-moves-btn mw-draft-move", "↕");
      handle.type = "button";
      handle.title = t.reorderHint;
      handle.setAttribute("aria-label", t.draftMoveLabel(source.title));
      handle.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const to = e.key === "ArrowUp" ? place - 1 : place + 1;
        if (to < 0 || to >= d.ids.length) return;
        reorder(place, to);
        editor.querySelector<HTMLElement>(`[data-place="${to}"] .mw-draft-move`)?.focus({ preventScroll: true });
      });
      const name = el("span", "mw-draft-video");
      name.append(el("span", "mw-title", `${place + 1}. ${source.title}`));
      top.append(grip(), thumb(source.thumbnailUrl, "", versions.has(videoId)), name, el("span", "mw-draft-len", len), handle);
      li.append(top);
      list.append(li);
    });
    reorderList(list, {
      rows: () => [...list.querySelectorAll<HTMLElement>(":scope > .mw-order")],
      onMove: reorder,
    });
    const save = el("button", "mw-primary", t.saveWorkout);
    save.type = "button";
    save.addEventListener("click", () => void saveDraft().then((s) => s && toast(t.sessionMade(s.name, s.sourceIds.length))));
    const schedule = scheduleButton(d.name, (day) => {
      void saveDraft().then((s) => s && scheduleSessionOn(s.id, s.name, day));
    }, t.scheduleWorkout, t.scheduleWorkoutLabel);
    const row = el("div", "mw-draft-actions");
    row.append(save, schedule);
    editor.replaceChildren(head, label, meta, list, el("p", "mw-hint", t.draftLine), row);
    editor.dataset.session = "";
  }

  /** "Practise 18:20" from the saved version, else the video's whole length. */
  function practiseLine(videoId: string): string {
    const saved = versionSecs[videoId];
    const full = week?.sources[videoId]?.durationSeconds ?? 0;
    if (saved) return t.practiseVersion(formatLength(saved));
    return full ? t.practiseFull(formatLength(full)) : "";
  }

  /** The saved version's moves as they play: kept moves in order, each with its length at its speed. */
  function movesList(videoId: string): HTMLElement {
    const box = el("div", "mw-moves");
    const version = savedById[videoId];
    const kept = version?.steps.filter((s) => !s.removed) ?? [];
    if (!version || kept.length === 0) {
      box.append(el("p", "mw-empty", t.notSetUp));
    } else {
      const ol = el("ol", "mw-move-list");
      for (const step of kept) {
        const li = el("li", "mw-move");
        li.append(el("span", "mw-move-name", step.move.name));
        if (step.copyOf) li.append(el("span", "mw-tag", t.copyTag));
        if (step.speed !== 1) li.append(el("span", "mw-tag", t.speedTag(step.speed)));
        li.append(el("span", "mw-move-len", formatLength(Math.max(0, step.move.end - step.move.start) / step.speed)));
        ol.append(li);
      }
      box.append(ol);
    }
    if (notSetUp(videoId)) {
      box.append(setupButton(videoId, week?.sources[videoId]?.title ?? ""));
      return box;
    }
    const open = el("button", "mw-secondary mw-open-yt", t.openOnYouTube);
    open.type = "button";
    open.setAttribute("aria-label", t.openOnYouTubeLabel(week?.sources[videoId]?.title ?? ""));
    open.addEventListener("click", () => openVideo(videoId));
    box.append(open);
    return box;
  }

  function orderCard(sessionId: string, videoId: string, place: number, total: number): HTMLElement {
    const source = week!.sources[videoId];
    // Not "mw-draggable": that is the drag onto a day (which shrinks the item); this one reorders in place.
    const li = el("li", "mw-order");
    li.dataset.place = String(place);
    li.dataset.id = `${sessionId}:${place}`;
    if (fresh.has(`${sessionId}:${place}`)) li.classList.add("is-fresh");
    const top = el("div", "mw-order-top");
    const num = el("span", "mw-place", String(place + 1));
    const text = words(source.title, source.channel);
    const line = practiseLine(videoId);
    if (line) text.append(el("span", "mw-channel", line));
    const moves = el("button", "mw-secondary mw-moves-btn", t.moves);
    moves.type = "button";
    moves.setAttribute("aria-expanded", String(openMoves.has(place)));
    moves.setAttribute("aria-label", t.movesLabel(source.title));
    moves.title = t.reorderHint;
    moves.addEventListener("click", () => {
      if (openMoves.has(place)) openMoves.delete(place);
      else openMoves.add(place);
      renderEditor();
    });
    moves.addEventListener("keydown", (e) => {
      // The keyboard path for reordering: Alt+↑ / Alt+↓ on a video, as on the card's move list.
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const to = e.key === "ArrowUp" ? place - 1 : place + 1;
      if (to < 0 || to >= total) return;
      void moveVideo(sessionId, place, to, true);
    });
    const remove = el("button", "mw-remove", "×");
    remove.type = "button";
    remove.title = t.removeFromSession;
    remove.setAttribute("aria-label", t.removeFromSessionLabel(source.title));
    remove.addEventListener("click", () =>
      void undoable(() => saveWeekChange((w) => removeSessionVideo(w, sessionId, place, new Date())), t.removedFromSession(source.title)),
    );
    top.append(grip(), num, thumb(source.thumbnailUrl, formatLength(source.durationSeconds), versions.has(videoId)), text);
    if (notSetUp(videoId)) text.append(setupButton(videoId, source.title, true));
    top.append(moves, remove);
    li.append(top);
    if (openMoves.has(place)) li.append(movesList(videoId));
    return li;
  }

  async function moveVideo(sessionId: string, from: number, to: number, keyboard = false): Promise<void> {
    // The open moves follow their videos.
    const shown = [...openMoves].map((p) => (p === from ? to : from < to && p > from && p <= to ? p - 1 : from > to && p >= to && p < from ? p + 1 : p));
    openMoves = new Set(shown);
    fresh = new Set([`${sessionId}:${to}`]);
    freshAt = 0;
    const w = await saveWeekChange((x) => moveSessionVideo(x, sessionId, from, to, new Date()));
    after(w);
    if (keyboard) editor.querySelector<HTMLElement>(`[data-place="${to}"] .mw-moves-btn`)?.focus({ preventScroll: true });
  }

  async function addVideoToOpen(video: VideoFacts): Promise<void> {
    const id = openSession;
    if (!id) return;
    const at = week?.sessions[id]?.sourceIds.length ?? 0;
    fresh = new Set([`${id}:${at}`]);
    freshAt = 0;
    after(await saveWeekChange((w) => addSessionVideo(w, id, video, new Date())));
    toast(t.addedToSession(video.title));
  }

  /** "Add a video": the Unscheduled videos to pick from, and a box for a pasted link. */
  function openAddMenu(anchor: HTMLElement): void {
    if (menu.dataset.open === "true" && menuAnchor === anchor) return closeMenu();
    closeMenu();
    menuAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    const loose = week ? Object.values(week.sources).sort((a, b) => b.addedAt.localeCompare(a.addedAt)) : [];
    const items: HTMLElement[] = loose.map((source) => {
      const b = el("button", "mw-menu-video");
      b.type = "button";
      b.setAttribute("role", "menuitem");
      b.append(thumb(source.thumbnailUrl, formatLength(source.durationSeconds), versions.has(source.videoId)), words(source.title, ""));
      b.addEventListener("click", () => {
        closeMenu();
        void addVideoToOpen(source);
      });
      return b;
    });
    const form = el("form", "mw-menu-form");
    const field = el("input");
    field.type = "text";
    field.placeholder = t.addLinkPlaceholder;
    field.setAttribute("aria-label", t.addLinkPlaceholder);
    const go = el("button", "mw-primary", t.add);
    go.type = "submit";
    const note = el("p", "mw-msg");
    note.hidden = true;
    form.append(field, go, note);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const target = parseImportInput(field.value);
      const videoId = target.kind === "video" ? target.videoId : target.kind === "playlist" ? target.videoId : undefined;
      if (!videoId) {
        note.textContent = target.kind === "refused" ? target.problem : t.oneVideoOnly;
        note.hidden = false;
        return;
      }
      go.disabled = true;
      go.textContent = t.reading;
      void askYouTube({ type: weekMessages.read, kind: "video", videoId }).then((answer) => {
        go.disabled = false;
        go.textContent = t.add;
        if (!answer || !answer.ok || answer.kind !== "video") {
          note.textContent = !answer ? weekText.noYouTubeTab : answer.ok ? weekText.videoUnreadable : answer.problem;
          note.hidden = false;
          return;
        }
        closeMenu();
        void addVideoToOpen(answer.video);
      });
    });
    menu.replaceChildren(
      el("p", "mw-menu-title", loose.length ? t.addFromTray : t.addFromTrayNone),
      ...items,
      el("p", "mw-menu-title", t.addFromLink),
      form,
    );
    menu.classList.add("is-list");
    menu.hidden = false;
    menu.dataset.open = "true";
    const box = anchor.getBoundingClientRect();
    const host = section.getBoundingClientRect();
    menu.style.top = `${box.bottom - host.top + 4}px`;
    menu.style.left = `${Math.max(0, Math.min(box.left - host.left, host.width - menu.offsetWidth))}px`;
    (items[0] ?? field).focus();
  }

  function renderEditor(): void {
    if (reorderInProgress) return;
    if (draft) {
      editor.hidden = false;
      return renderDraft();
    }
    const session = openSession ? week?.sessions[openSession] : undefined;
    editor.hidden = !session;
    if (!session || !week) {
      editor.replaceChildren();
      // Its workout is gone (deleted elsewhere): the Library comes back.
      if (detailsOpen()) closeDetails();
      return;
    }
    const id = session.id;
    const card = { ...describeSession(session, week.sources, versions, versionSecs, daysOf(week, id)), name: cardTitle(session, week.sources) };
    // The reference's details (round 2): × at the top right, a big cover, the title, one line of facts, a full-width
    // Start on YouTube. One video: "Customize moves" under it and nothing else. A workout: its videos in order below.
    const onlyId = session.sourceIds.length === 1 ? session.sourceIds[0] : "";
    const single = onlyId !== "" && week.sources[onlyId] !== undefined && !listedInWorkouts(session, week.sources);
    const first = week.sources[session.sourceIds[0] ?? ""];
    const close = el("button", "mw-close", "×");
    close.type = "button";
    close.title = t.closeEditor;
    close.setAttribute("aria-label", t.closeEditor);
    close.addEventListener("click", closeDetailsToOpener);
    const cover = el("div", "mw-detail-cover");
    if (first) {
      const img = el("img");
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      // The large picture: YouTube's bigger still of the same video (the saved one is a small one).
      img.src = `https://i.ytimg.com/vi/${first.videoId}/hqdefault.jpg`;
      img.addEventListener("error", () => (img.src = first.thumbnailUrl), { once: true });
      cover.append(img);
    }
    const facts = single
      ? [week.sources[onlyId].channel, formatLength(versionSecs[onlyId] || week.sources[onlyId].durationSeconds)].filter(Boolean).join(" · ")
      : card.meta;
    const titleEl = single ? el("h3", "mw-detail-title", week.sources[onlyId].title) : nameField(id, card.name);
    if (!single) titleEl.classList.add("mw-detail-title");
    const factsEl = el("p", "mw-detail-facts", facts);
    if (session.sourceIds.some((v) => versions.has(v))) factsEl.append(" ", badge());
    const start = el("button", "mw-primary mw-editor-start mw-detail-start", t.startOnYouTube);
    start.type = "button";
    start.disabled = session.sourceIds.length === 0;
    start.setAttribute("aria-label", t.startSessionLabel(card.name));
    start.addEventListener("click", () => void startSession(id));
    // Open on phone sits right under Start: practise this workout on the phone now (2026-12-05).
    const phone = el("button", "mw-secondary mw-detail-phone", t.openOnPhone);
    phone.type = "button";
    phone.disabled = session.sourceIds.length === 0;
    phone.addEventListener("click", () => void openPhonePanel(session, card.name));
    const head = el("div", "mw-detail-head");
    head.append(close, cover, titleEl, factsEl, start, phone);
    if (single) {
      const customize = el("button", "mw-text-btn mw-detail-link", t.customizeMoves);
      customize.type = "button";
      customize.title = t.setUpHint;
      customize.addEventListener("click", () => void api.tabs.create({ url: setupUrl(onlyId) }));
      head.append(customize);
      // One video is a workout too: its Scheduled days (the one Google Calendar entry) show here as well.
      const scheduled = scheduledBlock(session, card.name, card.seconds) ?? el("p", "mw-sched-none", t.noComingDay);
      editor.replaceChildren(head, scheduled);
      editor.dataset.session = id;
      return;
    }
    const list = el("ol", "mw-order-list");
    list.setAttribute("aria-label", t.orderLabel(card.name));
    session.sourceIds.forEach((videoId, place) => {
      if (week!.sources[videoId]) list.append(orderCard(id, videoId, place, session.sourceIds.length));
    });
    reorderList(list, {
      rows: () => [...list.querySelectorAll<HTMLElement>(":scope > .mw-order")],
      onMove: (from, to) => void moveVideo(id, from, to),
    });
    const add = el("button", "mw-secondary mw-add-video", t.addVideo);
    add.type = "button";
    add.setAttribute("aria-haspopup", "menu");
    add.setAttribute("aria-expanded", "false");
    add.addEventListener("click", () => openAddMenu(add));
    const empty = el("p", "mw-empty", t.sessionEmptyVideos);
    empty.hidden = session.sourceIds.length > 0;
    // Workouts are Library rows now (round 2): deleting one happens here, in its details.
    const del = el("button", "mw-text-btn mw-delete-workout", t.deleteSession);
    del.type = "button";
    del.setAttribute("aria-label", t.deleteSessionLabel(card.name));
    del.addEventListener("click", () => {
      closeDetails();
      void undoable(() => saveDeleteSession(id), t.deletedSession(card.name));
    });
    const foot = el("div", "mw-editor-foot");
    foot.append(add, del);
    const scheduled = scheduledBlock(session, card.name, card.seconds) ?? el("p", "mw-sched-none", t.noComingDay);
    editor.replaceChildren(head, el("p", "mw-ads", t.adsNote), scheduled, el("p", "mw-hint", t.editorHint), list, empty, foot);
    editor.dataset.session = id;
  }

  /**
   * Start session: the first video on YouTube with the session in its address (the classes run state), saved as
   * the playing run too. FitQ switches on there by itself, from the video's first kept move.
   */
  let startedAt = 0;
  async function startSession(id: string): Promise<void> {
    if (Date.now() - startedAt < weekPageSettings.repeatClickGuardMs) return;
    startedAt = Date.now();
    const latest = await loadWeek();
    const start = startSessionUrl(latest, id);
    if (!start) return;
    await saveRun(start.run).catch(() => undefined);
    await api.tabs.create({ url: start.url });
  }

  // --- Scheduling: drops, the Schedule… menu, Undo ------------------------------------------------

  const after = (w: WeekData): void => {
    week = w;
    renderWeek();
  };

  /** After a change to a day: that day is shown, and the change lights up there. */
  /** The chip over a day's new card: "✓ Scheduled for Sunday" (or "Already on Sunday"). */
  const chipFor = (day: string, already = false): string => (already ? t.alreadyChip(weekdayName(day)) : t.scheduledChip(weekdayName(day)));
  /** A line at the bottom only when the calendar is folded away: with it showing, the ring and the chip say it. */
  function notify(text: string): void {
    if (!panes.calendar) toast(text);
  }

  function showOn(day: string, lit: string, chip = ""): void {
    shownDay = day;
    fresh = new Set([lit]);
    freshAt = 0;
    // The new card gets a brief ring (and a chip on its day) and is brought into view after the redraw.
    target = { id: lit, at: Date.now(), chip };
    revealCard = lit;
    // Chosen from the keyboard (the menu had focus): focus follows to the new entry's "Move…", not the page.
    if (menuWasUsed) focusAfter = lit;
    menuWasUsed = false;
  }
  let menuWasUsed = false;
  let focusAfter = "";

  async function scheduleSessionOn(id: string, name: string, day: string): Promise<void> {
    const occId = newWeekId("o");
    let placed = occId;
    const w = await saveWeekChange((x) => {
      const out = scheduleSession(x, id, day, occId);
      placed = out.occurrence?.id ?? occId;
      return out.week;
    });
    showOn(day, placed, chipFor(day, placed !== occId));
    after(w);
    notify(scheduledLine(name, weekdayName(day), placed !== occId));
  }

  /**
   * Videos from the Library onto a day as one workout, in order: one video reuses its own workout (no duplicates),
   * a whole playlist becomes one workout named after it.
   */
  async function scheduleIdsOn(ids: string[], name: string, day: string): Promise<void> {
    const occId = newWeekId("o");
    let placed: Occurrence | null = null;
    const w = await saveWeekChange((x) => {
      const out = addWorkoutOnDay(x, ids, day, { session: newWeekId("s"), occurrence: occId }, new Date());
      placed = out.occurrence;
      return out.week;
    });
    const at = (placed as Occurrence | null)?.id ?? occId;
    showOn(day, at, chipFor(day, at !== occId));
    after(w);
    notify(scheduledLine(name, weekdayName(day), at !== occId));
  }

  async function moveOccurrenceTo(occ: Occurrence, name: string, day: string): Promise<void> {
    if (day === occ.date) return renderWeek();
    const w = await saveWeekChange((x) => moveOccurrence(x, occ.id, day));
    showOn(day, occ.id, t.movedChip(weekdayName(day)));
    after(w);
    notify(t.moved(name, weekdayName(day)));
  }

  async function removeFromDay(occ: Occurrence, name: string): Promise<void> {
    let removed: { occ: Occurrence; index: number } | null = null;
    const w = await saveWeekChange((x) => {
      const r = removeOccurrence(x, occ.id);
      if (r.removed) removed = { occ: r.removed, index: r.index };
      return r.week;
    });
    after(w);
    const back = removed as { occ: Occurrence; index: number } | null;
    if (back) {
      toast(t.removedFrom(name, weekdayName(occ.date)), () => {
        void saveWeekChange((x) => restoreOccurrence(x, back.occ, back.index)).then((v) => {
          showOn(back.occ.date, back.occ.id);
          after(v);
        });
      });
    }
  }

  /**
   * Runs a change that loses something (delete a session, take a video out of My Week) with Undo on the toast: Undo
   * puts the week back as it was, unless something else changed it meanwhile (then Undo does nothing rather than
   * throw that change away). QA W04, W05.
   */
  async function undoable(change: () => Promise<WeekData>, line: string): Promise<void> {
    const before = week;
    const changed = await change();
    after(changed);
    if (!before) return;
    toast(line, () => {
      void saveWeekChange((now) => (JSON.stringify(now) === JSON.stringify(changed) ? before : now)).then(after);
    });
  }

  let toastTimer: number | undefined;
  /** A short line at the bottom of the page, with Undo when there is something to undo. */
  function toast(text: string, undo?: () => void, ms?: number): void {
    // The import line has done its job once something else happens (QA W06).
    if (importPanel.hidden || !busy) say("");
    toastText.textContent = text;
    toastUndo.hidden = !undo;
    toastUndo.onclick = undo
      ? () => {
          toastBox.hidden = true;
          undo();
        }
      : null;
    toastBox.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastBox.hidden = true), ms ?? (undo ? 6000 : 2500));
  }

  /**
   * "Schedule…" (or "Move…"): opens a small menu of the shown week's days under the button. The keyboard path for
   * everything the drag does: Tab to the button, Enter, arrow keys or Tab to a day, Enter. Escape closes it.
   */
  function scheduleButton(
    name: string,
    pick: (day: string) => void,
    label: string = t.schedule,
    aria: string = t.scheduleLabel(name),
    before?: (go: () => void) => void,
  ): HTMLElement {
    const b = el("button", "mw-secondary mw-schedule", label);
    b.type = "button";
    b.setAttribute("aria-label", aria);
    b.setAttribute("aria-haspopup", "menu");
    b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", () => (before ? before(() => openMenu(b, pick)) : openMenu(b, pick)));
    return b;
  }

  /** A small question under a button, with two answers (QA L03): "Schedule all 27 videos (10 h 53 min)?" */
  function askFirst(anchor: HTMLElement, question: string, yes: string, onYes: () => void, no: string, noAria: string, onNo: () => void): void {
    if (menu.dataset.open === "true" && menuAnchor === anchor) return closeMenu();
    closeMenu();
    menuAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    const answer = (label: string, cls: string, then: () => void): HTMLButtonElement => {
      const b = el("button", cls, label);
      b.type = "button";
      b.addEventListener("click", () => {
        closeMenu();
        then();
      });
      return b;
    };
    const all = answer(yes, "mw-primary", onYes);
    const pick = answer(no, "mw-secondary", onNo);
    pick.setAttribute("aria-label", noAria);
    const row = el("div", "mw-menu-when");
    row.append(all, pick);
    menu.replaceChildren(el("p", "mw-menu-title", question), row);
    menu.classList.add("is-list");
    menu.hidden = false;
    menu.dataset.open = "true";
    placeMenu(anchor);
    all.focus();
  }

  /**
   * After a resize the open menu follows its button: placed under it again (the calendar panel by its left edge, the
   * others by their right), or closed when the button was redrawn away or left the window (messy eval M07). Waits a
   * frame so the one-pane switch has redrawn the week first.
   */
  function followAnchor(): void {
    requestAnimationFrame(() => {
      if (menu.dataset.open !== "true") return;
      const anchor = menuAnchor;
      const box = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
      if (!anchor || !box || box.width === 0 || box.bottom < 0 || box.top > window.innerHeight) return closeMenu();
      if (!menu.classList.contains("is-panel")) return placeMenu(anchor);
      const host = section.getBoundingClientRect();
      menu.style.top = `${box.bottom - host.top + 4}px`;
      menu.style.left = `${Math.max(0, Math.min(box.left - host.left, host.width - menu.offsetWidth))}px`;
    });
  }
  window.addEventListener("resize", followAnchor);

  /** Puts the open menu under its button, inside the page. */
  function placeMenu(anchor: HTMLElement): void {
    const box = anchor.getBoundingClientRect();
    const host = section.getBoundingClientRect();
    menu.style.top = `${box.bottom - host.top + 4}px`;
    menu.style.left = `${Math.max(0, Math.min(box.right - host.left - menu.offsetWidth, host.width - menu.offsetWidth))}px`;
  }

  function openMenu(anchor: HTMLElement, pick: (day: string) => void): void {
    if (menu.dataset.open === "true" && menuAnchor === anchor) return closeMenu();
    closeMenu();
    menuAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
    const today = isoDay(new Date());
    // The same picker as the card's Schedule: a week of days (before today greyed), and ‹ › for other weeks.
    // It opens on the week shown in the strip.
    const weekMs = 7 * 24 * 3600 * 1000;
    let offset = Math.max(0, Math.round((fromIsoDay(weekOf(shownDay)[0]).getTime() - fromIsoDay(weekOf(today)[0]).getTime()) / weekMs));
    const draw = (focusDay?: string): void => {
      const { days, label } = pickerWeek(today, offset);
      const prev = el("button", "mw-arrow", "‹");
      prev.type = "button";
      prev.disabled = offset <= 0;
      prev.setAttribute("aria-label", t.prevWeek);
      prev.addEventListener("click", () => {
        offset = Math.max(0, offset - 1);
        draw();
      });
      const next = el("button", "mw-arrow", "›");
      next.type = "button";
      next.setAttribute("aria-label", t.nextWeek);
      next.addEventListener("click", () => {
        offset += 1;
        draw();
      });
      const head = el("div", "mw-menu-head");
      head.append(prev, el("span", "mw-menu-title", label), next);
      const items = days.map((d) => {
        const item = el("button", "mw-menu-day");
        item.type = "button";
        item.setAttribute("role", "menuitem");
        item.disabled = d.past;
        item.dataset.day = d.day;
        item.setAttribute("aria-label", t.scheduleOn(shortDayLabel(d.day)));
        item.append(el("span", "mw-day-name", d.weekday), el("span", "mw-day-date", d.isToday ? t.today : d.date));
        item.addEventListener("click", () => {
          closeMenu();
          menuWasUsed = true;
          pick(d.day);
        });
        // The day under focus or the pointer is the chosen one: it and its column in the week turn pink.
        if (!d.past) {
          item.addEventListener("focus", () => chooseDay(d.day));
          item.addEventListener("mouseenter", () => chooseDay(d.day));
        }
        return item;
      });
      menu.replaceChildren(head, ...items);
      const target = items.find((i) => i.dataset.day === focusDay && !i.disabled) ?? items.find((i) => !i.disabled) ?? next;
      target.focus();
    };
    menu.classList.remove("is-list");
    menu.hidden = false;
    menu.dataset.open = "true";
    draw(shownDay);
    placeMenu(anchor);
  }

  /** Marks one day as chosen in the day picker and in the week's columns (pink, like the day being added to). */
  function chooseDay(day: string | null): void {
    for (const b of menu.querySelectorAll<HTMLElement>(".mw-menu-day")) b.classList.toggle("is-chosen", b.dataset.day === day);
    for (const col of board.querySelectorAll<HTMLElement>(".wk-col")) col.classList.toggle("is-chosen", col.dataset.day === day);
  }

  let menuAnchor: HTMLElement | null = null;
  function closeMenu(): void {
    if (menu.dataset.open !== "true") return;
    chooseDay(null);
    menu.hidden = true;
    menu.dataset.open = "false";
    menu.classList.remove("is-day", "is-panel");
    menuAnchor?.setAttribute("aria-expanded", "false");
    menuAnchor?.focus({ preventScroll: true });
    menuAnchor = null;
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

  /**
   * Saved preferences: every video whose preference was saved on the card ("Save as preference"), in the Library or
   * not. The card's list (`readMyVersions`) gives titles, newest first; the edit feature's own record says it is still
   * saved (a reset one is gone). "My version" marks exactly these.
   */
  async function readVersions(): Promise<void> {
    const entries = await readMyVersions().catch(() => [] as MyVersionEntry[]);
    myEntries = entries;
    // Each video's saved version, as it plays (removed parts out, copies in, each part at its speed).
    const inWeek = Object.keys(week?.sources ?? (await loadWeek()).sources);
    const ids = [...new Set([...inWeek, ...entries.map((e) => e.videoId)])];
    const found = await Promise.all(ids.map((id) => loadSaved(id).catch(() => null)));
    versionSecs = {};
    savedById = {};
    ids.forEach((id, i) => {
      savedById[id] = found[i];
      const seconds = found[i] ? versionSeconds(found[i]!) : null;
      if (seconds) versionSecs[id] = seconds;
    });
    versions = new Set(ids.filter((id) => savedById[id]));
    versionsLoaded = true;
  }

  async function refresh(): Promise<void> {
    week = await loadWeek();
    await readVersions();
    renderWeek();
    renderPicker();
    void updateCutStatuses();
  }

  // --- Wiring -------------------------------------------------------------------------------

  // Words come from my-week-content.ts, so the HTML holds no copy of its own.
  byId("mw-title").textContent = t.title;
  const steps = byId("mw-steps");
  steps.setAttribute("aria-label", t.firstStepsLabel);
  steps.replaceChildren(...t.firstSteps.map((step) => el("li", "", step)));
  byId("mw-lead").textContent = t.lead;
  importBtn.querySelector(".label")!.textContent = t.importButton;
  byId("mw-import-heading").textContent = t.importHeading;
  retryBtn.textContent = t.retry;
  pickerCancel.textContent = t.cancel;
  byId("mw-import-hint").textContent = t.importHint;
  byId("mw-import-close").textContent = t.importClose;
  input.placeholder = t.importPlaceholder;
  readBtn.textContent = t.importRead;
  byId("mw-select-all-label").textContent = t.selectAll;
  trayBtn.textContent = t.addToTray;
  byId("mw-tray-title").textContent = t.unscheduled;
  byId("mw-tray-clear").textContent = t.clearPicks;
  trayHint.textContent = t.trayHint;
  byId("mw-tray-clear").addEventListener("click", () => {
    picks = [];
    renderTrayPick();
  });
  // The pane's header while picking (round 2): "Add to Sunday" with From Library / Paste a YouTube link, or
  // "Select videos"; Cancel either way. The Library's own header, Import and tabs step aside meanwhile (CSS).
  addingBox.className = "wk-adding";
  addingBox.hidden = true;
  addingTitle.className = "wk-adding-title";
  const addingCancel = el("button", "mw-text-btn", t.addingCancel);
  addingCancel.type = "button";
  addingCancel.addEventListener("click", () => {
    if (addDay) return stopAdding();
    selecting = false;
    picks = [];
    renderWeek();
  });
  const addingHead = el("div", "wk-adding-head");
  addingHead.append(addingTitle, addingCancel);
  addingTabs.setAttribute("role", "tablist");
  addingTabs.setAttribute("aria-label", t.addFromLabel);
  for (const [key, label] of [["library", t.fromLibrary], ["link", t.pasteLink]] as const) {
    const b = el("button", "mw-tab", label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.dataset.tab = key;
    b.addEventListener("click", () => {
      addTab = key;
      renderWeek();
      if (key === "link") addingField.focus();
    });
    addingTabs.append(b);
  }
  selectToggle.type = "button";
  selectToggle.setAttribute("aria-pressed", "false");
  selectToggle.append(el("span", "mw-select-box"), el("span", "", t.selectVideos));
  selectToggle.addEventListener("click", () => {
    selecting = true;
    picks = [];
    if (filter !== "all") filter = "all";
    renderWeek();
  });
  byId("mw-library-all").before(selectToggle);
  const startSelecting = (): void => {
    selecting = true;
    picks = [];
    if (filter !== "all") filter = "all";
    if (!importPanel.hidden) openImport(false);
    renderWeek();
  };
  createBtn.type = "button";
  createBtn.hidden = true;
  createBtn.setAttribute("aria-label", t.createWorkoutLabel);
  createBtn.addEventListener("click", startSelecting);
  headCancel.type = "button";
  headCancel.addEventListener("click", () => {
    selecting = false;
    picks = [];
    renderWeek();
    createBtn.focus({ preventScroll: true });
  });
  byId("mw-import-open").before(createBtn, headCancel);
  selectHint.hidden = true;
  byId("mw-library-all").before(selectHint);
  addingField.type = "text";
  addingField.placeholder = t.addingLinkPlaceholder;
  addingField.setAttribute("aria-label", t.addingLinkPlaceholder);
  addingGo.type = "submit";
  addingGo.className = "mw-secondary";
  addingGo.textContent = t.findLink;
  addingNote.className = "mw-msg";
  addingNote.hidden = true;
  addingForm.append(addingField, addingGo);
  addingForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (addingField.value.trim()) void addLinkToPicks(addingField.value);
  });
  addingBox.append(addingHead, addingTabs, addingForm, addingNote);
  byId("mw-drawer").prepend(addingBox);
  // The ticks bar sits at the bottom of the Library (sticky, CSS), after the rows: it never pushes them (QA L05).
  byId("mw-drawer").append(trayBar);
  traySessionBtn.addEventListener("click", () => void makeSessionFromTray());
  trayEmpty.textContent = t.trayEmpty;
  byId("mw-sessions-title").textContent = t.sessions;
  sessionsEmpty.textContent = t.sessionsEmpty;
  byId("mw-prev").setAttribute("aria-label", t.prevWeek);
  byId("mw-prev").title = t.prevWeek;
  byId("mw-next").setAttribute("aria-label", t.nextWeek);
  byId("mw-next").title = t.nextWeek;
  todayBtn.textContent = t.thisWeek;
  weekIcsBtn.prepend(icon("calendar"));
  weekIcsBtn.querySelector(".label")!.textContent = t.weekIcs;
  weekIcsBtn.setAttribute("aria-haspopup", "menu");
  weekIcsBtn.setAttribute("aria-expanded", "false");
  weekIcsBtn.title = t.feedMenuLabel;
  weekIcsBtn.addEventListener("click", () => openFeedMenu(weekIcsBtn));
  void loadFeed().then((state) => {
    feed = state;
    renderFeedButton();
    renderEditor();
  });
  toastUndo.textContent = t.undo;
  setDragFeel(section);
  // The two panes, the calendar and the Library: each open or closed as last left (this browser only), never both
  // closed. The Library opens the first time on a wide window (#97); the calendar can be hidden too (issue 116).
  const readStored = (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  panes = readPanes(readStored(weekPageSettings.calendarOpenKey), readStored(weekPageSettings.openKey), window.innerWidth >= 900);
  setPanes(panes);
  calendarToggle.addEventListener("click", () => setPanes(dualToggle(panes, "calendar"), "calendar"));
  drawerToggle.addEventListener("click", () => {
    // Turning the Library off while a card's details fill the right pane closes the details too.
    if (detailsOpen() && panes.library && panes.calendar) closeDetails();
    setPanes(dualToggle(panes, "library"), "library");
  });
  // Crossing the narrow width: going wide brings back the panes as last left; going narrow keeps the calendar.
  onePaneQuery.addEventListener("change", () => {
    onePane = onePaneQuery.matches;
    const stored = readPanes(readStored(weekPageSettings.calendarOpenKey), readStored(weekPageSettings.openKey), true);
    setPanes(onePane ? panes : detailsOpen() || addDay ? { ...stored, library: true } : stored, panes.library && !panes.calendar ? "library" : "calendar");
  });
  wireSplit();
  const settings = byId<HTMLAnchorElement>("wk-settings");
  settings.textContent = t.settings;
  const homeLink = byId<HTMLAnchorElement>("wk-home");
  homeLink.textContent = t.home;
  byId("mw-prev").addEventListener("click", () => selectDay(addWeeks(shownDay, -1)));
  byId("mw-next").addEventListener("click", () => selectDay(addWeeks(shownDay, 1)));
  todayBtn.addEventListener("click", () => selectDay(isoDay(new Date())));
  menu.addEventListener("keydown", (e) => {
    const items = [...menu.querySelectorAll<HTMLButtonElement>("button")];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      items[(at + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      items[(at - 1 + items.length) % items.length]?.focus();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (menu.dataset.open === "true" && !menu.contains(e.target as Node) && e.target !== menuAnchor) closeMenu();
  });

  importBtn.addEventListener("click", () => openImport(importBtn.getAttribute("aria-expanded") !== "true"));
  retryBtn.addEventListener("click", () => retryAction?.());
  pickerCancel.addEventListener("click", () => {
    closePicker();
    say("");
    input.focus({ preventScroll: true });
  });
  byId("mw-import-close").addEventListener("click", () => openImport(false));
  importForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void readInput();
  });
  // A pasted link is read at once: no need to press Read.
  input.addEventListener("paste", () => setTimeout(() => void readInput(), 0));
  // Enter reads (as in a one-line field); Shift+Enter adds a line for typing several links by hand.
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      void readInput();
    }
  });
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
  trayBtn.addEventListener("click", () => void addPicked());
  document.addEventListener("keydown", (event) => {
    // The menu's own Esc already closed it (and prevented the default): nothing more to close.
    if (event.key !== "Escape" || event.defaultPrevented) return;
    // Esc closes the open menu or panel also when focus has left it (a click on the page, a resize, a disabled
    // choice): it stayed open, and Esc did nothing (messy eval M07, M08, M10).
    if (menu.dataset.open === "true") {
      event.preventDefault();
      closeMenu();
    } else if (!importPanel.hidden) openImport(false);
    else if (addDay) stopAdding();
    // The top-most thing first: a dialog takes its own Esc (and is still open while this runs), a menu is closed
    // above; only then do the workout's details close (messy eval M02).
    // Not a Create workout preview: Esc there would throw away videos picked but not saved.
    else if (detailsOpen() && openSession && !draft && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      closeDetailsToOpener();
    }
  });

  // The card's "Add to My Week", a cut or an edit on YouTube change the same storage: the page follows.
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const keys = Object.keys(changes);
    // Calendar sync turned on or off in another My Week tab: this one follows (messy eval M06).
    if (keys.includes(feedSettings.storageKey)) {
      void loadFeed().then((state) => {
        feed = state;
        renderFeedButton();
        if (menu.dataset.open === "true" && menuAnchor === weekIcsBtn && feedView === "choose") renderFeedPanel();
      });
    }
    // A change this page just made and already drew: redrawing would cut the "just added" light short.
    if (keys.length === 1 && isWeekChange(changes)) {
      const next = (changes[keys[0]] as { newValue?: unknown } | undefined)?.newValue;
      if (JSON.stringify(next) === JSON.stringify(week)) return;
    }
    if (isWeekChange(changes) || keys.includes(wiringSettings.myVersionsKey) || keys.some((k) => k.startsWith(editSettings.storageKeyPrefix))) {
      void refresh();
    }
    else if (keys.some((key) => key.startsWith(cacheSettings.keyPrefix))) void updateCutStatuses();
  });

  /**
   * "View in My Week" (the card) opens `#my-week&date=…&entry=…`: that day's week is shown and the new card is lit
   * briefly and scrolled into view (also sideways on a narrow window). Also when the page is already open (the
   * address changes, no reload).
   */
  function followHash(): void {
    const at = readWeekPageHash(location.hash);
    if (!at.date) return;
    // "View in My Week" is about a day and its video (Rachel 2026-12-04): on a wide window both panes open, even one
    // folded before; on a narrow one the calendar shows first and the Library keeps the video ready for the switch.
    if (!onePane) setPanes({ calendar: true, library: true }, "calendar");
    else if (!panes.calendar) setPanes({ ...panes, calendar: true }, "calendar");
    shownDay = at.date;
    renderWeek();
    const card = at.entry ? board.querySelector<HTMLElement>(`[data-id="${CSS.escape(at.entry)}"]`) : null;
    const inView = card ?? board.querySelector<HTMLElement>(`[data-day="${at.date}"]`);
    // Only as far as needed to bring it into view (on a wide window: no scroll at all, so the calendar stays put).
    inView?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    if (!card || !week) return;
    // The new card is ringed for a few seconds with "✓ Scheduled for Saturday" over it: the one thing she came for.
    target = { id: card.dataset.id ?? "", at: Date.now(), chip: chipFor(at.date) };
    renderBoard();
    // The Library row of the same video (one row, however often it is scheduled), with a lighter light.
    locate = libraryRowFor(card.dataset.id ?? "");
    revealInLibrary();
  }

  /**
   * The Library row an occurrence's workout is listed as: the workout itself when it is listed under Workouts, the
   * playlist it is exactly, else its first video (inside its playlist when it is in one).
   */
  function libraryRowFor(occId: string): string {
    if (!week) return "";
    const occ = week.occurrences.find((o) => o.id === occId);
    const session = occ ? week.sessions[occ.sessionId] : undefined;
    if (!session || session.sourceIds.length === 0) return "";
    if (listedInWorkouts(session, week.sources, week.playlists)) return `wk:${session.id}`;
    const same = Object.values(week.playlists).find((p) => p.videoIds.join() === session.sourceIds.join());
    return same && session.sourceIds.length > 1 ? `pl:${same.id}` : session.sourceIds[0];
  }

  /** "View in My Week"'s Library row: shown (filter to All, its playlist opened), scrolled to, lit lightly once. */
  function revealInLibrary(): void {
    if (!locate || !week || !panes.library) return;
    const id = locate;
    locate = "";
    filter = "all";
    const inList = Object.values(week.playlists).find((p) => p.videoIds.includes(id));
    if (inList && !id.includes(":")) openLists.add(inList.id);
    located = { id, at: Date.now() };
    renderWeek();
    trayList.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  window.addEventListener("hashchange", () => void loadWeek().then((w) => ((week = w), followHash())));

  void refresh().then(followHash);
}
