// The Unrush home page (public/home.html): My Week (the planning place), what Unrush does, "Find a follow-along
// video", "My versions" and the link to settings. The practice log (this week, recent practice) and the class builder are hidden behind `featureFlags`.
// Everything is built with textContent, never innerHTML, so a video title cannot inject anything.

import { featureFlags } from "../../shared/flags";
import { readPractice } from "../../features/log";
import { readMyVersions } from "../../features/panel/my-versions";
import { homeSettings, homeText, libraryText } from "./content";
import { mountClassBuilder } from "./builder";
import { mountMyWeek } from "./my-week";
import { recentRows, versionRows, weekSummary, type PracticeRow, type VersionRow } from "./view";

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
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
  // With the practice log hidden its sections stay hidden and the log is not read.
  byId("week").hidden = !featureFlags.practiceLog;
  if (!featureFlags.practiceLog) return;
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

async function renderVersions(): Promise<void> {
  const entries = await readMyVersions();
  const rows = versionRows(entries);
  byId("versions-list").replaceChildren(...rows.map(versionElement));
  byId("versions-empty").hidden = rows.length > 0;
}

async function renderLibrary(): Promise<void> {
  await renderVersions().catch(() => {
    byId("versions-empty").textContent = libraryText.versionsFailed;
    byId("versions-empty").hidden = false;
  });
  await builder?.refresh().catch(() => {
    byId("classes-empty").textContent = libraryText.classesFailed;
    byId("classes-empty").hidden = false;
  });
}

// The class builder (issue #31): classes, a strip of videos, the selected video's moves.
// Hidden with classes (`featureFlags.classes`): the section stays hidden and nothing is mounted.
const builder = featureFlags.classes ? mountClassBuilder() : null;
byId("classes").hidden = !featureFlags.classes;

byId<HTMLAnchorElement>("find-video").href = homeSettings.findVideoUrl;
// My Week (issue #70): import, sessions of whole videos, the Unscheduled tray.
mountMyWeek();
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
