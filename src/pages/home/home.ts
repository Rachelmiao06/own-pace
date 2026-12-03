// The Unrush home page (public/home.html): this week's count and recent practice, read from the practice log.
// Everything is built with textContent, never innerHTML, so a video title cannot inject anything.

import { listClasses, runUrl, saveRun, startRun, type WorkoutClass } from "../../features/classes";
import { readPractice } from "../../features/log";
import { readMyVersions } from "../../features/panel/my-versions";
import { homeSettings, homeText, libraryText } from "./content";
import { classRow, recentRows, versionRows, weekSummary, type PracticeRow, type VersionRow } from "./view";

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
// A plain placeholder list (name, length, Start class). The editor-style class page comes in a later PR; classes
// are made and filled with "Add to class" under "⋯" on the YouTube card.

async function startClass(cls: WorkoutClass): Promise<void> {
  const run = startRun(cls);
  const url = run ? runUrl(cls, run) : null;
  if (!run || !url) return;
  // Saved too, in case YouTube drops the address fragment while it opens the video.
  await saveRun(run).catch(() => {});
  window.open(url, "_blank", "noopener");
}

function classElement(cls: WorkoutClass): HTMLLIElement {
  const row = classRow(cls, versionSeconds);
  const li = el("li", "class");
  const head = el("div", "class-head");
  const titleBox = el("div", "practice-text");
  titleBox.append(el("p", "class-name", row.name), el("p", "practice-meta", row.meta));
  const start = button("button small", libraryText.start, libraryText.startLabel(row.name));
  start.disabled = !row.canStart;
  start.addEventListener("click", () => void startClass(cls));
  head.append(titleBox, start);
  li.append(head);
  return li;
}

async function renderClasses(): Promise<void> {
  const classes = await listClasses();
  byId("class-list").replaceChildren(...classes.map(classElement));
  byId("classes-empty").hidden = classes.length > 0;
}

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
// Coming back to this tab (after practising on YouTube) shows what changed there.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  render().catch(() => {});
  void renderLibrary();
});
