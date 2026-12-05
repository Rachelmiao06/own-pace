// Screenshots and checks for the full-page Library redesign (2026-12-05). Needs headless Chrome from start.sh with
// dist/ loaded; pick a free port: CDP_PORT=9571 scripts/evals/start.sh <workdir>, then
// CDP_PORT=9571 node scripts/evals/walk-library.mjs [outDir]  (EXT_ID=<id> when its service worker is asleep;
// start.sh copies dist/ at launch, so restart Chrome after a rebuild)
// Never opens YouTube: chrome.tabs.create is replaced by a recorder, so "open the video" is read from what the page
// asked to open. Covers are local SVGs, so nothing is fetched.
import { writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/evals/2026-12-05-library-redesign";
await mkdir(OUT, { recursive: true });

const cover = (a, b) =>
  "data:image/svg+xml," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="16" height="9" fill="url(#g)"/><circle cx="11" cy="3.4" r="1.1" fill="#fff" opacity=".7"/><path d="M8 8.2c1-2.6 2-3.6 3-3.6s2 1 3 3.6z" fill="#fff" opacity=".7"/></svg>`);
const src = (id, title, secs, a, b, channel = "Charlie Follows") => ({ videoId: id, title, channel, durationSeconds: secs, thumbnailUrl: cover(a, b), cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const V = [
  src("aaaaaaaaaa1", "Warm-up Flow", 480, "#f6dce8", "#e9e2f6"),
  src("bbbbbbbbbb2", "Full Body Yoga", 1800, "#e3e9f8", "#f3e4ef"),
  src("cccccccccc3", "Seated Cool-down", 360, "#efe8dd", "#f6e1e8"),
];
const weekOf = (videos) => {
  const sources = {};
  videos.forEach((v, i) => (sources[v.videoId] = { ...v, addedAt: `2026-12-04T10:0${i}:00Z` }));
  return { format: 1, sources, unscheduled: videos.map((v) => v.videoId).reverse(), playlists: {}, goals: {}, sessions: {}, occurrences: [] };
};

// FlowQ's id: EXT_ID, or the first extension whose week.html has My Week (its service worker may be asleep).
let extId = process.env.EXT_ID ?? "";
for (const s of extId ? [] : (await targets()).filter((t) => t.type === "service_worker")) {
  const id = s.url.split("/")[2];
  const r = await newTab(`chrome-extension://${id}/week.html`);
  await sleep(700);
  const p = await attach((t) => t.id === r.id);
  const ok = await p.ev(`!!document.getElementById("my-week")`).catch(() => false);
  p.close();
  await closeTab(r.id);
  if (ok) { extId = id; break; }
}
if (!extId) throw new Error("extension not found: set EXT_ID");

async function open(week, { calendar = false, width = 1440, height = 900 } = {}) {
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await p.send("Page.enable");
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
  await sleep(900);
  // The week first: its arrival redraws this page, which remembers its panes; the panes asked for go in after.
  await p.ev(`chrome.storage.local.clear().then(() => chrome.storage.local.set({"unrush.week": ${JSON.stringify(week)}}))`);
  await sleep(400);
  await p.ev(`localStorage.clear(); localStorage.setItem("unrush.calendarOpen", "${calendar ? 1 : 0}"); localStorage.setItem("unrush.libraryOpen", "1"); true`);
  await p.send("Page.reload");
  await sleep(1200);
  await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);
  const rect = (sel, nth = 0) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[${nth}]; if (!e) return null; e.scrollIntoView({block:"nearest"}); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, t: b.y, w: b.width }; })()`);
  const tap = async (sel, nth = 0) => {
    const b = await rect(sel, nth);
    if (!b) throw new Error("not on screen: " + sel);
    await p.click(b.x, b.y);
    await sleep(350);
  };
  const shown = (sel) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length).map(e => e.textContent.trim().replace(/\\s+/g, " "))`);
  const shot = (name) => p.shot(`${OUT}/${name}.jpg`, null, 1440);
  return { p, r, rect, tap, shown, shot, close: async () => { p.close(); await closeTab(r.id); } };
}

const results = [];
const check = (name, ok, observed) => {
  results.push({ name, ok, observed });
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(observed));
};

// 1. Browse: three videos, calendar folded.
{
  const c = await open(weekOf(V));
  await c.shot("after-browse");
  check("Import is the only dark button; Create workout beside it", (await c.shown("#mw-import-open, .wk-create")).join("|") === "Create workout|Import from YouTube", await c.shown("#mw-import-open, .wk-create"));
  check("no Select videos switch", (await c.shown(".mw-select-toggle")).length === 0, await c.shown(".mw-select-toggle"));
  check("no drag hint", (await c.shown("#mw-tray-hint")).length === 0, await c.shown("#mw-tray-hint"));
  check("length under the title", (await c.shown(".mw-meta"))[0]?.startsWith("6:00") || (await c.shown(".mw-meta")).some((m) => /\d:\d\d/.test(m)), await c.shown(".mw-meta"));
  const thumbs = await c.p.ev(`[...document.querySelectorAll("#mw-tray-list .mw-thumb")].map(e => Math.round(e.getBoundingClientRect().x))`);
  // Clicking the cover opens the video.
  await c.tap("#mw-tray-list .mw-thumb", 0);
  const urls = await c.p.ev("window.__urls");
  check("cover opens the video", urls.length === 1 && urls[0].includes("watch?v="), urls);
  await c.tap("#mw-tray-list .mw-title", 1);
  check("title opens the video", (await c.p.ev("window.__urls")).length === 2, await c.p.ev("window.__urls"));
  // 2. Select mode.
  await c.tap(".wk-create");
  const thumbs2 = await c.p.ev(`[...document.querySelectorAll("#mw-tray-list .mw-thumb")].map(e => Math.round(e.getBoundingClientRect().x))`);
  check("covers do not shift when select mode opens", JSON.stringify(thumbs) === JSON.stringify(thumbs2), { thumbs, thumbs2 });
  check("hint line", (await c.shown(".mw-select-hint")).join() === "Choose 2 or more videos to play in order.", await c.shown(".mw-select-hint"));
  check("Cancel at the top", (await c.shown(".wk-head-cancel")).join() === "Cancel", await c.shown(".wk-head-cancel"));
  check("Continue off at 0", await c.p.ev(`document.getElementById("mw-tray-session").disabled`), null);
  await c.shot("after-select-0");
  await c.tap("#mw-tray-list .mw-tray-pick", 0);
  check("one chosen shows 1", (await c.shown("#mw-tray-list .pick-order")).filter(Boolean).join() === "1", await c.shown("#mw-tray-list .pick-order"));
  check("Continue off at 1", await c.p.ev(`document.getElementById("mw-tray-session").disabled`), null);
  await c.tap("#mw-tray-list .mw-tray-pick", 1);
  const bar = await c.shown("#mw-tray-picked, #mw-tray-session");
  check("bar says 2 videos selected · Continue", bar.join("|") === "2 videos selected|Continue", bar);
  check("Continue on at 2", !(await c.p.ev(`document.getElementById("mw-tray-session").disabled`)), null);
  const bg = await c.p.ev(`getComputedStyle(document.querySelector("#mw-tray-list .mw-source.is-checked")).backgroundColor`);
  check("chosen row stays white", bg === "rgba(0, 0, 0, 0)", bg);
  await c.shot("after-select-2");
  // Unticking the first renumbers.
  await c.tap("#mw-tray-list .mw-tray-pick", 0);
  check("untick renumbers", (await c.shown("#mw-tray-list .pick-order")).filter(Boolean).join() === "1", await c.shown("#mw-tray-list .pick-order"));
  await c.tap("#mw-tray-list .mw-tray-pick", 2);
  // 3. Continue: the existing create-workout step, then Save.
  await c.tap("#mw-tray-session");
  check("Continue opens Create workout", (await c.shown(".mw-draft-title")).join() === "Create workout", await c.shown(".mw-draft-title"));
  await c.shot("after-continue");
  const save = await c.p.ev(`[...document.querySelectorAll("#mw-editor button")].filter(b => b.getClientRects().length).map(b => b.textContent.trim())`);
  const saveIdx = save.findIndex((x) => /save/i.test(x));
  if (saveIdx >= 0) {
    await c.p.ev(`[...document.querySelectorAll("#mw-editor button")].filter(b => b.getClientRects().length)[${saveIdx}].click()`);
    await sleep(900);
    const stored = await c.p.ev(`chrome.storage.local.get("unrush.week").then(s => Object.values(s["unrush.week"].sessions).map(x => x.sourceIds))`);
    check("saved workout plays in chosen order", JSON.stringify(stored) === JSON.stringify([["bbbbbbbbbb2", "aaaaaaaaaa1"]]), stored);
    await c.tap('#mw-filters [data-filter="workouts"]');
    check("workout under Workouts with Schedule", (await c.shown("#mw-tray-list .mw-workout-row .mw-schedule")).length === 1, await c.shown("#mw-tray-list li"));
    await c.shot("after-workouts");
  } else check("Save button in Create workout", false, save);
  // Cancel path.
  await c.tap('#mw-filters [data-filter="all"]');
  await c.tap(".wk-create");
  await c.tap(".wk-head-cancel");
  check("Cancel goes back to browsing", (await c.shown(".wk-create, #mw-import-open")).length === 2 && (await c.shown(".mw-select-hint")).length === 0, await c.shown(".wk-create, #mw-import-open"));
  await c.close();
}
// 4. Empty Library.
{
  const c = await open(weekOf([]));
  check("empty: no Create workout", (await c.shown(".wk-create")).length === 0, await c.shown(".wk-create"));
  await c.shot("after-empty");
  await c.close();
}
// 5. One video.
{
  const c = await open(weekOf([V[1]]));
  check("one video: no Create workout", (await c.shown(".wk-create")).length === 0, await c.shown(".wk-create"));
  await c.shot("after-single");
  await c.close();
}
// 6. The panel beside the calendar: unchanged (Select videos and the drag hint still there, no Create workout).
{
  const c = await open(weekOf(V), { calendar: true });
  check("panel: Select videos still there", (await c.shown(".mw-select-toggle")).length === 1, await c.shown(".mw-select-toggle"));
  check("panel: drag hint still there", (await c.shown("#mw-tray-hint")).length === 1, await c.shown("#mw-tray-hint"));
  check("panel: no Create workout in the head", (await c.shown(".wk-create")).length === 0, await c.shown(".wk-create"));
  await c.shot("after-panel");
  check("panel: calendar on screen", !(await c.p.ev(`document.getElementById("my-week").classList.contains("calendar-closed")`)), await c.p.ev(`document.getElementById("my-week").className + " " + JSON.stringify({...localStorage})`));
  await c.close();
}
await writeFile(`${OUT}/checks.json`, JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
