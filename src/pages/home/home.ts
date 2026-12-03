// The Unrush home page (public/home.html): this week's count and recent practice, read from the practice log.
// Everything is built with textContent, never innerHTML, so a video title cannot inject anything.

import { readPractice } from "../../features/log";
import { homeSettings, homeText } from "./content";
import { recentRows, weekSummary, type PracticeRow } from "./view";

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function rowElement(row: PracticeRow): HTMLLIElement {
  const item = el("li", "practice");
  const link = el("a", "practice-link");
  link.href = row.link;
  link.target = "_blank";
  link.rel = "noopener";

  const cover = el("div", "cover");
  const img = el("img", "cover-img");
  img.src = row.cover;
  img.alt = "";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  // If the cover cannot load, the quiet block behind it stays.
  img.addEventListener("error", () => img.remove());
  cover.append(img);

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

byId<HTMLAnchorElement>("find-video").href = homeSettings.findVideoUrl;
render().catch(() => {
  byId("week-minutes").textContent = homeText.failed;
});
