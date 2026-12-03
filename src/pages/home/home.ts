// The Unrush home page (public/home.html): this week's count and recent practice, read from the practice log.
// Everything is built with textContent, never innerHTML, so a video title cannot inject anything.

import {
  deleteClass,
  listClasses,
  runUrl,
  saveAddVideo,
  saveMoveVideo,
  saveNewClass,
  saveRemoveVideo,
  saveRename,
  saveRun,
  startRun,
  classText,
  type WorkoutClass,
} from "../../features/classes";
import { readPractice } from "../../features/log";
import { readMyVersions } from "../../features/panel/my-versions";
import { homeSettings, homeText, librarySettings, libraryText } from "./content";
import { classRow, recentRows, versionRows, weekSummary, type ClassRow, type PracticeRow, type VersionRow } from "./view";

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, label?: string): HTMLButtonElement {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  return b;
}

/** A video cover; if it cannot load, the quiet block behind it stays. */
function coverElement(src: string, className = "cover"): HTMLDivElement {
  const cover = el("div", className);
  const img = el("img", "cover-img");
  img.src = src;
  img.alt = "";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.addEventListener("error", () => img.remove());
  cover.append(img);
  return cover;
}

function rowElement(row: PracticeRow): HTMLLIElement {
  const item = el("li", "practice");
  const link = el("a", "practice-link");
  link.href = row.link;
  link.target = "_blank";
  link.rel = "noopener";

  const cover = coverElement(row.cover);

  const text = el("div", "practice-text");
  text.append(el("p", "practice-title", row.title), el("p", "practice-meta", `${row.author} · ${row.day}`));

  const counts = el("div", "practice-counts");
  counts.append(el("p", "practice-minutes", row.minutes), el("p", "practice-moves", row.moves));

  link.append(cover, text, counts);
  item.append(link);
  return item;
}

async function render(): Promise<void> {
  const now = Date.now();
  const entries = await readPractice();

  const week = weekSummary(entries, now);
  byId("week-count").textContent = week.practices > 0 ? homeText.practices(week.practices) : "";
  byId("week-minutes").textContent = week.practices > 0 ? homeText.minutesTotal(week.minutes) : homeText.noneThisWeek;

  const rows = recentRows(entries, now);
  byId("recent-list").replaceChildren(...rows.map(rowElement));
  byId("recent").hidden = rows.length === 0;
  byId("empty").hidden = rows.length > 0;
}

// --- My versions -----------------------------------------------------------------------------

function versionElement(row: VersionRow): HTMLLIElement {
  const item = el("li", "practice");
  const link = el("a", "practice-link");
  link.href = row.link;
  link.target = "_blank";
  link.rel = "noopener";
  const text = el("div", "practice-text");
  text.append(el("p", "practice-title", row.title), el("p", "practice-meta", row.author));
  const counts = el("div", "practice-counts");
  counts.append(el("p", "practice-moves", row.changed), el("p", "open-word", libraryText.open));
  link.append(coverElement(row.cover), text, counts);
  item.append(link);
  return item;
}

/** Seconds each saved version plays, by video id, for class lengths. */
let versionSeconds: Record<string, number> = {};

async function renderVersions(): Promise<void> {
  const entries = await readMyVersions();
  versionSeconds = Object.fromEntries(entries.map((e) => [e.videoId, e.seconds]));
  const rows = versionRows(entries);
  byId("versions-list").replaceChildren(...rows.map(versionElement));
  byId("versions-empty").hidden = rows.length > 0;
}

// --- Classes ---------------------------------------------------------------------------------

/** Classes that are open (showing their videos), kept across redraws. */
const openClasses = new Set<string>();
/** A problem from the last "Add" in a class, shown under its link box. */
const addProblems = new Map<string, string>();
let classes: WorkoutClass[] = [];

/** Runs a change, then draws the classes again. A failed change shows the class's problem line. */
async function change(classId: string, work: () => Promise<{ ok: boolean; problem?: string } | void>): Promise<void> {
  try {
    const result = await work();
    if (result && !result.ok && result.problem) addProblems.set(classId, result.problem);
    else addProblems.delete(classId);
  } catch {
    addProblems.set(classId, libraryText.classesFailed);
  }
  await renderClasses();
}

async function startClass(cls: WorkoutClass): Promise<void> {
  const run = startRun(cls);
  const url = run ? runUrl(cls, run) : null;
  if (!run || !url) return;
  // Saved too, in case YouTube drops the address fragment while it opens the video.
  await saveRun(run).catch(() => {});
  window.open(url, "_blank", "noopener");
}

function classItemElement(cls: WorkoutClass, row: ClassRow, index: number): HTMLLIElement {
  const item = row.items[index];
  const li = el("li", "class-item");
  const text = el("div", "practice-text");
  text.append(el("p", "class-item-title", item.title), el("p", "practice-meta", [item.creator, item.length].filter(Boolean).join(" · ")));
  const tools = el("div", "class-item-tools");
  const up = button("icon-btn", libraryText.moveUp, libraryText.moveUpLabel(item.title));
  up.disabled = index === 0;
  up.addEventListener("click", () => void change(cls.id, () => saveMoveVideo(cls.id, index, index - 1)));
  const down = button("icon-btn", libraryText.moveDown, libraryText.moveDownLabel(item.title));
  down.disabled = index === row.items.length - 1;
  down.addEventListener("click", () => void change(cls.id, () => saveMoveVideo(cls.id, index, index + 1)));
  const remove = button("text-btn", libraryText.remove, libraryText.removeLabel(item.title));
  remove.addEventListener("click", () => void change(cls.id, () => saveRemoveVideo(cls.id, index)));
  tools.append(up, down, remove);
  li.append(coverElement(item.cover, "cover small"), text, tools);
  return li;
}

function classElement(cls: WorkoutClass): HTMLLIElement {
  const row = classRow(cls, versionSeconds);
  const open = openClasses.has(cls.id);
  const li = el("li", "class");

  const head = el("div", "class-head");
  const toggle = button("class-open", row.name);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.addEventListener("click", () => {
    if (openClasses.has(cls.id)) openClasses.delete(cls.id);
    else openClasses.add(cls.id);
    void renderClasses();
  });
  const meta = el("p", "practice-meta", row.meta);
  const titleBox = el("div", "practice-text");
  titleBox.append(toggle, meta);
  const start = button("button small", libraryText.start, libraryText.startLabel(row.name));
  start.disabled = !row.canStart;
  start.addEventListener("click", () => void startClass(cls));
  head.append(titleBox, start);
  li.append(head);
  if (!open) return li;

  const body = el("div", "class-body");
  const nameLabel = el("label", "field");
  nameLabel.append(el("span", "field-label", libraryText.rename));
  const name = el("input", "field-input");
  name.value = cls.name;
  name.maxLength = 80;
  name.addEventListener("change", () => void change(cls.id, () => saveRename(cls.id, name.value)));
  nameLabel.append(name);

  const list = el("ol", "class-items");
  list.replaceChildren(...row.items.map((_, i) => classItemElement(cls, row, i)));
  const none = el("p", "practice-meta", libraryText.noVideos);
  none.hidden = row.items.length > 0;

  const form = el("form", "add-video");
  const input = el("input", "field-input");
  input.placeholder = libraryText.addPlaceholder;
  input.setAttribute("aria-label", libraryText.addPlaceholder);
  const add = el("button", "button small", libraryText.add);
  add.type = "submit";
  form.append(input, add);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      addProblems.set(cls.id, classText.empty);
      void renderClasses();
      return;
    }
    void change(cls.id, () => saveAddVideo(cls.id, text));
  });
  const problem = el("p", "problem", addProblems.get(cls.id) ?? "");
  problem.setAttribute("role", "status");

  const foot = el("div", "class-foot");
  const del = button("text-btn", libraryText.deleteClass);
  let armed: ReturnType<typeof setTimeout> | undefined;
  del.addEventListener("click", () => {
    if (armed === undefined) {
      del.textContent = libraryText.deleteConfirm;
      armed = setTimeout(() => {
        armed = undefined;
        del.textContent = libraryText.deleteClass;
      }, librarySettings.deleteConfirmMs);
      return;
    }
    clearTimeout(armed);
    openClasses.delete(cls.id);
    void change(cls.id, () => deleteClass(cls.id));
  });
  foot.append(el("p", "practice-meta", row.rest), del);

  body.append(nameLabel, list, none, form, problem, foot);
  li.append(body);
  return li;
}

async function renderClasses(): Promise<void> {
  classes = await listClasses();
  byId("class-list").replaceChildren(...classes.map(classElement));
  byId("classes-empty").hidden = classes.length > 0;
}

byId("new-class").addEventListener("click", () => {
  void saveNewClass(classText.defaultName)
    .then((cls) => {
      openClasses.add(cls.id);
      return renderClasses();
    })
    .catch(() => {
      byId("classes-empty").textContent = libraryText.classesFailed;
    });
});

async function renderLibrary(): Promise<void> {
  await renderVersions().catch(() => {
    byId("versions-empty").textContent = libraryText.versionsFailed;
    byId("versions-empty").hidden = false;
  });
  await renderClasses().catch(() => {
    byId("classes-empty").textContent = libraryText.classesFailed;
    byId("classes-empty").hidden = false;
  });
}

byId<HTMLAnchorElement>("find-video").href = homeSettings.findVideoUrl;
render().catch(() => {
  byId("week-minutes").textContent = homeText.failed;
});
void renderLibrary();
// Coming back to this tab (after practising on YouTube) shows what changed there. A rename being typed is left alone.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || document.activeElement instanceof HTMLInputElement) return;
  render().catch(() => {});
  void renderLibrary();
});
