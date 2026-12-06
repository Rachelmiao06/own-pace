// The 2026-12-05 demo take on Doron Yoga's "30 Minute Full Body Vinyasa Yoga Class" (CC BY), beats 0:00–0:37 of the
// storyboard: seek by hand → FlowQ on → jump to a move → Edit moves (drag earlier, slow down, duplicate) → play,
// Mirror, the countdown → Save for next time → Schedule on Saturday → My Week.
// usage: scripts/demo/start.sh headless, then node scripts/demo/rec-doron.mjs <out-dir> [--fresh]
//   --fresh  forgets the remembered cut, so the card reads and cuts the video on camera (one FlowQ cut server call).
// No cursor is drawn on the page: every mouse move and press is logged to cursor.json (epoch seconds, page px) and the
// edit draws a smoothed cursor from it. y < 0 is the browser toolbar above the page (the FlowQ icon).
// Keeps the remembered cut (ownPace.cut.<id>), clears everything else this video left. No key, no paid call when the
// cut is remembered; a first run asks the FlowQ cut server.
// Writes <out-dir>/yt/f/*.jpg + frames.json (the YouTube tab), <out-dir>/week/f/*.jpg + frames.json (My Week), marks.json.
import * as L from "./lib.mjs";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
const ID = "Cy1oZLVK2vo";
const START = 52; // in Hip circles, a calm standing frame
const W = 1600, H = 900;
const OUT = process.argv[2]; const FRESH = process.argv.includes("--fresh");
await rm(OUT, { recursive: true, force: true });
await mkdir(`${OUT}/yt/f`, { recursive: true });
await mkdir(`${OUT}/week/f`, { recursive: true });

let p;
try { p = await L.attach((x) => x.type === "page" && !x.url.startsWith("chrome-extension://")); } catch { const t = await L.newTab("about:blank"); p = await L.attach((x) => x.id === t.id); }
const marks = []; let t0 = 0;
const mark = (name, extra) => { const t = (Date.now() - t0) / 1000; marks.push({ name, t, ...extra }); console.log(t.toFixed(2), name, extra ? JSON.stringify(extra) : ""); };

function recorder(page, dir) {
  const frames = []; let n = 0; let on = false;
  page.on((m) => {
    if (m.method !== "Page.screencastFrame") return;
    const { data, sessionId, metadata } = m.params; page.send("Page.screencastFrameAck", { sessionId });
    if (!on) return;
    const i = n++; frames.push({ n: i, ts: metadata.timestamp }); writeFile(`${dir}/f/${String(i).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
  });
  return {
    start: async () => { on = true; await page.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 }); },
    stop: async () => { await page.send("Page.stopScreencast"); on = false; await writeFile(`${dir}/frames.json`, JSON.stringify(frames)); return n; },
  };
}

await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 0, mobile: false });
await p.send("Page.enable");
const css = await readFile(new URL("hide.css", import.meta.url), "utf8");
await p.send("Page.addScriptToEvaluateOnNewDocument", { source: `;(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(css)}; const add = () => (document.head || document.documentElement).appendChild(s); if (document.documentElement) add(); else addEventListener("DOMContentLoaded", add); })();` });

// Clean state, keeping the remembered cut and the seen edit tip.
await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${ID}` }); await L.sleep(6000);
const extId = await p.xev(`chrome.runtime.id`);
await p.xev(`chrome.storage.local.get(null).then(s => chrome.storage.local.remove(Object.keys(s).filter(k => (${FRESH} || !k.startsWith("ownPace.cut.")) && k !== "ownPace.editTipSeen" && k !== "ownPace.installId")))`);
// A My Week tab from an earlier take would be reused instead of a new one opening: close it.
for (const t of (await L.targets()).filter((t) => t.type === "page" && t.url.includes("week.html"))) await L.closeTab(t.id);
// The toolbar popup, opened in its own tab now, sends the switch-on later (as a click on the toolbar icon does).
const popT = await L.newTab(`chrome-extension://${extId}/popup.html`); await L.sleep(1200);
const pop = await L.attach((x) => x.id === popT.id);
const toolbar = (on) => pop.ev(`chrome.tabs.query({}).then(ts => Promise.allSettled(ts.map(t => chrome.tabs.sendMessage(t.id, ${on ? '{ type: "unrush:popup", open: true }' : '{ type: "unrush:popup", set: false }'})))).then(r => r.map(x => x.value ?? null).find(Boolean))`);
await toolbar(false);
await p.send("Page.bringToFront");
await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${ID}&t=${START}s` }); await L.sleep(5000);
for (let i = 0; i < 240; i++) {
  if (!(await p.ev(`!!document.querySelector("#movie_player.ad-showing")`))) break;
  const b = await p.ev(`(() => { const e = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button"); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
  if (b) { await p.click(b.x, b.y); console.log("skipped ad"); }
  await L.sleep(1000);
}
await p.ev(`(() => { const v = document.querySelector("#movie_player video"); v.currentTime = ${START}; v.play(); const mp = document.querySelector("#movie_player"); mp.setPlaybackQualityRange?.("hd1080", "hd1080"); mp.setPlaybackQuality?.("hd1080"); if (document.querySelector("ytd-watch-flexy[theater]")) document.querySelector(".ytp-size-button")?.click(); return 1; })()`);
await p.ev(`scrollTo(0,0)`);
await L.sleep(6000); // let the stream reach HD before recording


// cursor: every mouse event is logged (epoch s, page px); nothing is drawn on the page
const clog = [];
const mouse = (type, x, y, extra = {}) => { clog.push({ t: Date.now() / 1000, x, y, e: type }); return p.send("Input.dispatchMouseEvent", { type, x, y, ...extra }); };
const down = (x, y) => mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 });
const up = (x, y) => mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
let cur = { x: 900, y: 420 };
await mouse("mouseMoved", cur.x, cur.y);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// glide: the real mouse path. logOnly: a path above the page (the browser toolbar), logged but not sent.
async function glide(x, y, ms = 900, held = false, logOnly = false) {
  const s = { ...cur }; const n = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= n; i++) { const k = ease(i / n); const px = s.x + (x - s.x) * k, py = s.y + (y - s.y) * k;
    if (logOnly || py < 0) clog.push({ t: Date.now() / 1000, x: px, y: py, e: "mouseMoved" }); else await mouse("mouseMoved", px, py, held ? { button: "left", buttons: 1 } : {});
    await L.sleep(16); }
  cur = { x, y };
}
async function tap(b, ms = 900) { await glide(b.x, b.y, ms); await L.sleep(250); await down(b.x, b.y); await L.sleep(90); await up(b.x, b.y); await L.sleep(200); }
const R = `document.getElementById("own-pace-panel").shadowRoot`;
// The centre of the visible element in the card matching sel whose text or aria-label starts with label.
const find = (sel, label, nth = 0) => p.ev(`(() => { const r = ${R}; const all = [...r.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length && (${JSON.stringify(label)} === "" || (e.textContent.trim() + "|" + (e.getAttribute("aria-label") || "")).split("|").some(s => s.trim().startsWith(${JSON.stringify(label)})))); const e = all[${nth}]; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, t: b.y, w: b.width, h: b.height }; })()`);
const must = async (sel, label, nth) => { const b = await find(sel, label, nth); if (!b) throw new Error(`not found: ${sel} "${label}" #${nth ?? 0}`); return b; };
const rows = async () => (await p.card()).rows;
const order = async () => (await rows()).map((r) => r.name + (r.tags ? `[${r.tags}]` : "") + (r.st === "removed" || r.st === "skipped" ? "(skip)" : "")).slice(0, 7).join(" / ");
const yt = recorder(p, `${OUT}/yt`);
const ICON = { x: W - 70, y: -18 }; // where the edit draws the FlowQ icon in the toolbar above the page

// ---- record
await yt.start(); t0 = Date.now(); mark("start");
await L.sleep(1500);

// Beat 1: hunting with YouTube's own bar: drag, overshoot, pull back.
await glide(800, 520, 1100); await L.sleep(600);
const bar = await p.ev(`(() => { const b = document.querySelector(".ytp-progress-bar").getBoundingClientRect(); return { l: b.left, w: b.width, y: b.top + b.height / 2 }; })()`);
const dur = await p.ev(`document.querySelector("#movie_player video").duration`);
const at = (s) => bar.l + (bar.w * s) / dur;
await glide(at(START + 4), bar.y, 900); await L.sleep(300);
mark("seek-drag");
await down(cur.x, cur.y); await L.sleep(150);
await glide(at(330), bar.y, 1300, true); await L.sleep(300);
await glide(at(270), bar.y, 700, true); await L.sleep(250);
await glide(at(292), bar.y, 500, true); await L.sleep(200);
await up(cur.x, cur.y);
mark("seek-done", { vt: await p.ev(`document.querySelector("#movie_player video").currentTime`) });
await L.sleep(1200);

// Beat 2: the FlowQ icon in the toolbar; the card reads and cuts the video.
await glide(ICON.x - 260, 60, 900); await glide(ICON.x, ICON.y, 900, false, true); await L.sleep(300);
logOnlyClick: { clog.push({ t: Date.now() / 1000, x: ICON.x, y: ICON.y, e: "mousePressed" }); await L.sleep(90); clog.push({ t: Date.now() / 1000, x: ICON.x, y: ICON.y, e: "mouseReleased" }); }
mark("icon-click"); await toolbar(true);
await glide(1180, 330, 1100);
let lastCut = ""; const tw = Date.now();
while (Date.now() - tw < 90000) {
  const c = await p.card(); const cut = await p.ev(`${R}.querySelector(".card")?.className ?? ""`);
  const n = c?.rows?.length ?? 0; const key = cut.replace(/is-drawer-open|is-collapsed/g, "").trim() + "|" + n + "|" + (c?.move ?? "");
  if (key !== lastCut) { mark("card", { cls: cut, rows: n, move: c?.move, status: c?.timer }); lastCut = key; }
  if (n > 20 && /Hip circles/.test(c?.rows?.[0]?.name ?? "") && Date.now() - tw > 2500) break;
  await L.sleep(150);
}
mark("ready", { rows: (await rows()).length });
await L.sleep(2500);

// Beat 3: jump straight to a move, then pause by clicking the video.
await tap(await must(".erow-main", "Play Left leg flow"), 1200);
mark("jump", { move: (await p.card()).move });
await L.sleep(3000);
const vid = await p.ev(`(() => { const b = document.querySelector("#movie_player").getBoundingClientRect(); return { x: b.x + b.width * 0.5, y: b.y + b.height * 0.45 }; })()`);
await tap(vid, 1100); await L.sleep(800);
mark("paused", { paused: await p.ev(`document.querySelector("#movie_player video").paused`) });

// Beat 4: Edit moves: reorder, slow down, repeat, skip.
await tap(await must(".edit-moves-btn", ""), 1100); await L.sleep(1500);
mark("edit-open");
const ri = (await rows()).findIndex((r) => r.name === "Low lunge right");
const grip = await must(".grip", "", ri);
const top = await p.ev(`(() => { const e = ${R}.querySelectorAll("li.erow")[0]; const b = e.getBoundingClientRect(); return { y: b.top - 3 }; })()`);
await glide(grip.x, grip.y, 1100); await L.sleep(500);
mark("drag-start", { order: await order() });
await down(grip.x, grip.y); await L.sleep(350);
await glide(grip.x, grip.y - 10, 300, true); await L.sleep(200);
await glide(grip.x, top.y, 1500, true); await L.sleep(600);
await up(grip.x, top.y); await L.sleep(400);
mark("drag-end", { order: await order() });
await L.sleep(1500);
const moved = (await rows()).findIndex((r) => r.name.startsWith("Low lunge right"));
await tap(await must(".row-more", "", moved), 1000); await L.sleep(900);
mark("row-open");
await tap(await must("button", "1×"), 800); await L.sleep(800);
await tap(await must(".speed-preset", "0.75×"), 700); await L.sleep(1200);
mark("speed-set", { order: await order() });
if (!(await find("button", "Duplicate"))) { await tap(await must(".row-more", "", moved), 800); await L.sleep(800); }
await tap(await must("button", "Duplicate"), 800); await L.sleep(1800);
mark("dup-done", { order: await order() });
// Skip: Downward dog
const di = (await rows()).findIndex((r) => r.name === "Downward dog");
await tap(await must(".row-more", "", di), 1000); await L.sleep(900);
await tap(await must("button", "Skip"), 800); await L.sleep(1800);
mark("skip-done", { order: await order() });

// Beat 5: Done editing, play my version; Mirror on during the one-sided lunge; the countdown.
await tap(await must("button", "Done editing"), 1100); await L.sleep(1200);
await tap(await must(".erow-main", "Play Low lunge right"), 1100);
mark("play", { move: (await p.card()).move });
await L.sleep(2600);
await tap(await must(".prefs-btn", ""), 1000); await L.sleep(900);
const mir = await must(".switch.small", "Mirror video");
await glide(mir.x, mir.y, 800); await L.sleep(500);
mark("mirror-click"); await down(mir.x, mir.y); await L.sleep(90); await up(mir.x, mir.y);
await L.sleep(2200);
await tap(await must(".prefs-btn", ""), 900); await L.sleep(500);
await glide(760, 470, 1200); // out of the way, over the video
mark("countdown", { count: await p.ev(`${R}.querySelector(".count-digits")?.textContent`) });
await L.sleep(3500);
mark("countdown-end", { count: await p.ev(`${R}.querySelector(".count-digits")?.textContent`), rate: (await p.card()).v?.rate });

// Beat 6: Save for next time → My version; Schedule on next Saturday; open My Week.
await tap(await must("button", "Save for next time"), 1200); await L.sleep(1800);
mark("saved");
await tap(await must(".schedule-btn", ""), 1000); await L.sleep(900);
await tap(await must(".picker-arrow", "Next week"), 700); await L.sleep(800);
const sat = await p.ev(`(() => { const e = [...${R}.querySelectorAll(".picker-day")].find(b => (b.getAttribute("aria-label") || "").startsWith("Schedule for Sat")); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, label: e.getAttribute("aria-label") }; })()`);
if (!sat) throw new Error("no Saturday button");
await tap(sat, 800); mark("scheduled", { day: sat.label }); await L.sleep(1800);
const view = (await find(".confirm-view", "")) ?? (await must(".view-week", ""));
await glide(view.x, view.y, 900); await L.sleep(400);
const before = new Set((await L.targets()).map((t) => t.id));
mark("week-click"); await down(view.x, view.y); await L.sleep(90); await up(view.x, view.y);
let wk;
for (let i = 0; i < 50 && !wk; i++) { await L.sleep(100); wk = (await L.targets()).find((t) => t.type === "page" && !before.has(t.id) && t.url.includes("week.html")); }
await L.sleep(300);
const ytFrames = await yt.stop();
if (wk) {
  const w = await L.attach((x) => x.id === wk.id);
  await w.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 0, mobile: false });
  await w.send("Page.enable");
  const rec = recorder(w, `${OUT}/week`); await rec.start(); mark("week-open", { url: wk.url.replace(/^chrome-extension:\/\/\w+/, "") });
  await L.sleep(6000);
  mark("week-end"); console.log("week frames", await rec.stop());
} else console.log("My Week did not open a new tab");
await writeFile(`${OUT}/marks.json`, JSON.stringify(marks, null, 1));
await writeFile(`${OUT}/cursor.json`, JSON.stringify(clog));
console.log("yt frames", ytFrames, "cursor events", clog.length);
await L.closeTab(popT.id);
process.exit(0);
