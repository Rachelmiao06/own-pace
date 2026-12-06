// "My version" in My Week (2026-12-06, Rachel's two references): the day card's own "My version ›" pill, the
// one-video details (pill, chevron, summary, change list, Edit on YouTube) and the routine details (Video order cards
// with "Saved edits"). Headless Chrome from start.sh (muted, fresh profile, own CDP port), never Rachel's Chrome.
// Usage: CDP_PORT=<port> node scripts/evals/walk-my-version.mjs [outDir]
// Seeds a scheduled video with a saved version (its real cut from fixtures/), prints what it saw as JSON and saves
// 900 px screenshots. chrome.tabs.create is replaced by a recorder: no YouTube tab opens.
import { mkdir, readFile } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/screenshots/my-version-pill";
await mkdir(OUT, { recursive: true });
const cuts = JSON.parse(await readFile(new URL("./fixtures/cuts-2026-12-06.json", import.meta.url), "utf8"));

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Two coming days in the same Monday-to-Sunday week (the page shows that week).
const base = new Date();
base.setDate(base.getDate() + ((8 - base.getDay()) % 7 || 7) + 4); // next Friday
const day = (n) => { const d = new Date(base); d.setDate(d.getDate() + n); return iso(d); };

const A = "Ef6LwAaB3_E";
const B = "inL-zRXWpkk";
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const src = (id, title, secs) => ({ videoId: id, title, channel: "Teacher", durationSeconds: secs, thumbnailUrl: thumb(id), cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });
const week = {
  format: 1, unscheduled: [], playlists: {}, goals: {},
  sources: { [A]: src(A, "5 Min Daily Stretch", 407), [B]: src(B, "15 Minute Full Body Pilates", 967) },
  sessions: { s1: S("s1", "5 Min Daily Stretch", [A]), s2: S("s2", "Strength Basics", [A, B]) },
  occurrences: [{ id: "o1", sessionId: "s1", date: day(0) }, { id: "o2", sessionId: "s2", date: day(1) }],
};
// The saved version: the intro skipped, the second move twice, the third at 0.75x.
const cutA = cuts[`ownPace.cut.${A}`];
const steps = cutA.moves.map((move, i) => ({ id: `s${i}`, move, removed: i === 0, speed: i === 2 ? 0.75 : 1, copyOf: null }));
steps.splice(2, 0, { id: "s99", move: cutA.moves[1], removed: false, speed: 1, copyOf: "s1" });
const stored = { "unrush.week": week, [`ownPace.cut.${A}`]: cutA, [`ownPace.cut.${B}`]: cuts[`ownPace.cut.${B}`], [`ownPace.version.${A}`]: { format: 2, videoId: A, steps } };

let extId = "";
for (const s of (await targets()).filter((t) => t.type === "service_worker" || t.url.startsWith("chrome-extension://"))) {
  const x = s.url.split("/")[2];
  const r = await newTab(`chrome-extension://${x}/week.html`);
  await sleep(700);
  const p = await attach((t) => t.id === r.id);
  const ok = await p.ev(`!!document.getElementById("my-week")`).catch(() => false);
  p.close(); await closeTab(r.id);
  if (ok) { extId = x; break; }
}
if (!extId) throw new Error("extension not found");

const r = await newTab("about:blank");
const p = await attach((t) => t.id === r.id);
await p.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await p.send("Page.enable");
await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
await sleep(900);
await p.ev(`localStorage.clear(); chrome.storage.local.clear().then(() => chrome.storage.local.set(${JSON.stringify(stored)}))`);
await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html?walk=1#my-week&date=${day(0)}` });
await sleep(1800);
await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);

const rect = (sel) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[0]; if (!e) return null; e.scrollIntoView({block:"nearest"}); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
const press = async (sel) => { const b = await rect(sel); if (!b) throw new Error("nothing at " + sel); await p.click(b.x, b.y); await sleep(600); };
const text = (sel) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length && !e.closest("[hidden]")).map(e => e.textContent.trim().replace(/\\s+/g, " "))`);
const attr = (sel, name) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length).map(e => e.getAttribute(${JSON.stringify(name)}))`);
const shot = (name) => p.shot(`${OUT}/${name}.jpg`, undefined, 900);
const seen = {};

seen.card = { meta: await text('.wk-card[data-id="o1"] .wk-card-meta'), pill: await text('.wk-card[data-id="o1"] .wk-version-pill'), routineMeta: await text('.wk-card[data-id="o2"] .wk-card-meta') };
await shot("1-week-card");

// The card's pill: the details open with the change list open; nothing plays, the card stays on its day.
await press('.wk-card[data-id="o1"] .wk-version-pill');
seen.fromPill = {
  facts: await text(".mw-detail-facts"),
  summary: await text(".mw-version-summary"),
  list: await text(".mw-version-changes li"),
  expanded: await attr(".mw-detail-head .mw-version-pill, .mw-version-chevron", "aria-expanded"),
  edit: await text(".mw-edit-yt"),
  tabsOpened: await p.ev("window.__urls"),
  stillOnDay: await p.ev(`document.querySelector('.wk-card[data-id="o1"]')?.closest("[data-day]")?.dataset.day ?? null`),
  focused: await p.ev(`document.activeElement?.className ?? ""`),
};
await shot("3-details-open");
await press(".mw-version-chevron");
seen.closed = { list: await text(".mw-version-changes li"), expanded: await attr(".mw-version-chevron", "aria-expanded") };
await shot("2-details-closed");
await press(".mw-edit-yt");
seen.editOnYouTube = await p.ev("window.__urls");

// The routine: Video order cards; the pill opens Saved edits inside the first card.
await press('.wk-card[data-id="o2"] .wk-card-open');
seen.routine = {
  facts: await text(".mw-detail-facts"),
  sched: await text(".mw-sched-row"),
  actions: await text(".mw-plan-row"),
  heading: await text(".mw-order-heading"),
  cards: await text(".mw-order .mw-order-top"),
  add: await text(".mw-add-video"),
};
await shot("4-routine-closed");
await press(".mw-order .mw-version-pill");
seen.routineOpen = { edits: await text(".mw-saved-edits"), expanded: await attr(".mw-order .mw-version-pill", "aria-expanded") };
await shot("5-routine-open");
await press(".mw-sched-more-btn");
seen.dayMenu = await text('[role="menuitem"]');
await shot("6-routine-day-menu");

// The routine card's own pill: its details open with that video's Saved edits open.
await p.key("Escape", "Escape", 27);
await press(".mw-detail-back");
await press('.wk-card[data-id="o2"] .wk-version-pill');
seen.routineFromPill = {
  name: await text(".mw-detail-title"),
  edits: await text(".mw-saved-edits"),
  expanded: await attr(".mw-order .mw-version-pill", "aria-expanded"),
  tabsOpened: (await p.ev("window.__urls")).length,
  focused: await p.ev(`document.activeElement?.className ?? ""`),
};

// A wide window (the reference's days are about 220 px): the pill sits beside the cover, under ▶.
await p.send("Emulation.setDeviceMetricsOverride", { width: 2000, height: 1000, deviceScaleFactor: 1, mobile: false });
await sleep(500);
await press('.wk-card[data-id="o1"] .wk-version-pill');
seen.wide = { dayWidth: await p.ev(`Math.round(document.querySelector('.wk-card[data-id="o1"]').closest("[data-day]").getBoundingClientRect().width)`) };
await shot("7-wide-card-and-details");

console.log(JSON.stringify(seen, null, 1));
p.close(); await closeTab(r.id);
