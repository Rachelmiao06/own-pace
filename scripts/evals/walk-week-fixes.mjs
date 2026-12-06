// Checks the four My Week fixes from the overnight eval (2026-12-06: F3, F8, F9, F11) in headless Chrome from start.sh
// (muted, fresh profile). Usage: CDP_PORT=<port> node scripts/evals/walk-week-fixes.mjs <outDir> [label]
// Seeds My Week, acts with real CDP mouse and touch events, prints what it saw as JSON and saves 900 px screenshots
// as <outDir>/<label>-<step>.jpg. Calendars are never opened: chrome.tabs.create is replaced by a recorder.
import { mkdir } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/screenshots/week-eval-fixes";
const LABEL = process.argv[3] ?? "after";
await mkdir(OUT, { recursive: true });

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const src = (id, title, secs) => ({ videoId: id, title, channel: "Teacher", durationSeconds: secs, thumbnailUrl: "", cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const V = [src("aaaaaaaaaa1", "Morning Warm-up for Stiff Hips", 480), src("bbbbbbbbbb2", "Hip Mobility Flow", 1560), src("cccccccccc3", "Gentle Cool-down Stretch", 480), src("dddddddddd4", "Core in 15", 900)];
const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });
const week = {
  format: 1, unscheduled: [], playlists: {}, goals: {},
  sources: Object.fromEntries(V.map((v) => [v.videoId, v])),
  sessions: { s1: S("s1", "Morning Warm-up for Stiff Hips", ["aaaaaaaaaa1"]), s2: S("s2", "Hip Mobility Flow", ["bbbbbbbbbb2"]), s3: S("s3", "Gentle Cool-down Stretch", ["cccccccccc3"]), s4: S("s4", "Core in 15", ["dddddddddd4"]) },
  // Today and three coming days: on a Sunday the week on screen holds only today (F8).
  occurrences: [{ id: "o1", sessionId: "s1", date: day(0) }, { id: "o2", sessionId: "s2", date: day(1) }, { id: "o3", sessionId: "s3", date: day(2) }, { id: "o4", sessionId: "s4", date: day(4) }],
};

let extId = "";
// The service worker sleeps when idle: an open FlowQ page names the extension too.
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

async function open({ touch = false, hash = "", extra = {} } = {}) {
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  await p.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  if (touch) {
    await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await p.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }] });
  }
  await p.send("Page.enable");
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
  await sleep(900);
  await p.ev(`localStorage.clear(); chrome.storage.local.clear().then(() => chrome.storage.local.set({"unrush.week": ${JSON.stringify(week)}, ...${JSON.stringify(extra)}}))`);
  // A new address (not just a new fragment), so the page loads as the card opens it.
  if (hash) await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html?walk=1${hash}` });
  else await p.send("Page.reload");
  await sleep(1300);
  await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);
  const rect = (sel, nth = 0) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[${nth}]; if (!e) return null; e.scrollIntoView({block:"nearest", inline:"nearest"}); const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; })()`);
  const press = async (sel, { double = false, nth = 0 } = {}) => {
    const b = await rect(sel, nth);
    if (!b) return false;
    if (touch) {
      const tap = async () => { await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x, y: b.y }] }); await sleep(50); await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
      await tap(); if (double) { await sleep(120); await tap(); }
    } else if (double) {
      await p.move(b.x, b.y); await sleep(60);
      for (const c of [1, 2]) { await p.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: c }); await sleep(30); await p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: c }); await sleep(60); }
    } else await p.click(b.x, b.y);
    await sleep(600);
    return true;
  };
  const text = (sel) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length && !e.closest("[hidden]")).map(e => e.textContent.trim().replace(/\\s+/g, " "))`);
  const shot = (name) => p.shot(`${OUT}/${LABEL}-${name}.jpg`, undefined, 900);
  return { p, r, press, text, shot, done: async () => { p.close(); await closeTab(r.id); } };
}

const seen = {};

// F8: Add to calendar from the week bar lists the next 7 days from today.
{
  const w = await open();
  await w.press("#mw-week-cal");
  seen.F8 = { range: await w.text("dialog.mw-cal[open] .mw-phone-name"), listed: await w.text("dialog.mw-cal[open] .mw-cal-when") };
  await w.shot("f8-week-bar-calendar");
  await w.done();
}

// F3: a double-click on a day card's ⋯ leaves the menu open; a double-click on Choose calendar stays on the choices.
{
  const w = await open();
  await w.p.ev(`document.querySelector('.wk-card[data-id="o1"]').scrollIntoView({block:"center"}); true`);
  await w.p.move(...Object.values(await w.p.ev(`(() => { const b = document.querySelector('.wk-card[data-id="o1"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + 10]; })()`)));
  await sleep(300);
  await w.press('.wk-card[data-id="o1"] .wk-more', { double: true });
  seen.F3menu = { menuOpen: await w.p.ev(`document.querySelector(".mw-menu, #mw-menu")?.dataset.open ?? null`), items: await w.text('[role="menuitem"]') };
  await w.shot("f3-double-click-more");
  await w.done();
}
{
  const w = await open();
  await w.press("#mw-week-cal", { double: true });
  seen.F3calOpen = { dialogOpen: await w.p.ev(`!!document.querySelector("dialog.mw-cal[open]")`) };
  // Closed by its own second click (before the fix): open it with one click to go on to Choose calendar.
  if (!seen.F3calOpen.dialogOpen) await w.press("#mw-week-cal");
  await w.press("dialog.mw-cal[open] .mw-cal-go", { double: true });
  seen.F3choose = { title: await w.text("dialog.mw-cal[open] .mw-phone-title"), apps: await w.text("dialog.mw-cal[open] .mw-cal-app-name") };
  await w.shot("f3-double-click-choose-calendar");
  await w.done();
}

// F9: on touch, a workout's details offer Remove from My Week for each scheduled day; Undo brings it back.
// Since 2026-12-06 (#176) it sits in the day row's ⋯ (beside Set a time), which shows on touch too.
{
  const w = await open({ touch: true });
  seen.F9moreShown = await w.text(".wk-card .wk-more");
  await w.press('.wk-card[data-id="o1"] .wk-card-open');
  seen.F9rowMore = await w.text(".mw-sched-row .mw-sched-more-btn");
  await w.press(".mw-sched-row .mw-sched-more-btn");
  seen.F9details = { rows: await w.text(".mw-sched-row"), remove: await w.text(".mw-sched-remove") };
  await w.shot("f9-touch-details");
  if (await w.press(".mw-sched-remove")) {
    seen.F9after = { cards: (await w.p.ev(`[...document.querySelectorAll(".wk-card")].map(c => c.dataset.id)`)), toast: await w.text("#mw-toast-text"), detailsRows: await w.text(".mw-sched-row") };
    await w.shot("f9-touch-removed");
    await w.press("#mw-toast-undo", { double: true });
    seen.F9undo = { cards: await w.p.ev(`[...document.querySelectorAll(".wk-card")].map(c => c.dataset.id)`), stored: await w.p.ev(`chrome.storage.local.get("unrush.week").then(s => s["unrush.week"].occurrences.map(o => o.id))`) };
  }
  await w.done();
}

// F11: My Week from the card's link on a video already planned: the card is lit, no "Scheduled for …". Right after
// a schedule from the card (the mark is set): the line shows, once.
{
  const w = await open({ hash: `#my-week&date=${day(0)}&entry=o1` });
  seen.F11plain = { toast: await w.p.ev(`(() => { const b = document.getElementById("mw-toast"); return b.hidden ? null : document.getElementById("mw-toast-text").textContent; })()`), lit: await w.text(".wk-card.is-target .wk-card-name") };
  await w.shot("f11-opened-from-card-link");
  await w.done();
  const j = await open({ hash: `#my-week&date=${day(0)}&entry=o1`, extra: { "unrush.week.justScheduled": { entry: "o1", at: Date.now() } } });
  seen.F11just = { toast: await j.p.ev(`(() => { const b = document.getElementById("mw-toast"); return b.hidden ? null : document.getElementById("mw-toast-text").textContent; })()`) };
  await j.shot("f11-right-after-schedule");
  await j.done();
}

console.log(JSON.stringify(seen, null, 1));
