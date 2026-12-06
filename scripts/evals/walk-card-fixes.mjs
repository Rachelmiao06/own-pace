/* global process, console, fetch, Buffer */
// walk-card-fixes.mjs <label> — checks the four card fixes of 2026-12-06 (eval F3, F5, F6, F10) on a real YouTube page.
// Needs headless Chrome from start.sh (muted, own profile, own CDP_PORT). Env: CDP_PORT, OUT (screenshot folder).
// Silent: Chrome runs with --mute-audio and every <video> is muted again before each step.
// No server: the video's cut is seeded from fixtures/cuts-2026-12-06.json, and every request to the cut server is
// answered 503 here. Writes <OUT>/<label>-*.jpg (900 px) and prints one JSON line per check.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const LABEL = process.argv[2] ?? "after";
const OUT = process.env.OUT ?? join(HERE, "..", "..", "docs", "screenshots", "card-eval-fixes");
const VIDEO = process.env.VIDEO ?? "vNyJuQuuMC8";
const CUTS = JSON.parse(await readFile(join(HERE, "fixtures", "cuts-2026-12-06.json"), "utf8"));
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
const results = {};
const report = (k, v) => { results[k] = v; console.log(JSON.stringify({ check: k, ...v })); };

// FlowQ's id: the service worker whose manifest is FlowQ's (Chrome for Testing runs a few of its own).
let EXT = process.env.EXT_ID;
for (const t of EXT ? [] : (await targets()).filter((t) => t.type === "service_worker" && t.url.startsWith("chrome-extension://"))) {
  const w = await attach((x) => x.id === t.id);
  const name = await w.ev("chrome.runtime.getManifest().name").catch(() => "");
  w.close();
  if (/FlowQ|FitQ|unrush/i.test(name)) EXT = new URL(t.url).host;
}
if (!EXT) throw new Error("FlowQ's service worker not found");

// Seed: a clean store with the video's cut, so the card shows its moves at once and never asks the server.
{
  const t = await newTab(`chrome-extension://${EXT}/options.html`);
  await sleep(900);
  const y = await attach((x) => x.id === t.id);
  await y.ev(`chrome.storage.local.clear().then(() => chrome.storage.local.set(${JSON.stringify({ [`ownPace.cut.${VIDEO}`]: CUTS[`ownPace.cut.${VIDEO}`] })})).then(() => true)`);
  y.close(); await closeTab(t.id);
}

const tab = await newTab("about:blank");
const y = await attach((x) => x.id === tab.id);
await y.send("Page.enable");
// 150% zoom on a 1536 × 864 screen: 1024 × 576 CSS px (the size of traces T06 and T09).
await y.send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 576, deviceScaleFactor: 1.5, mobile: false });
await y.send("Fetch.enable", { patterns: [{ urlPattern: "*flowq-server*", requestStage: "Request" }] });
y.on((m) => {
  if (m.method !== "Fetch.requestPaused") return;
  const p = m.params;
  if (p.request.method === "OPTIONS") return y.send("Fetch.continueRequest", { requestId: p.requestId });
  y.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 503, responseHeaders: [{ name: "content-type", value: "application/json" }, { name: "access-control-allow-origin", value: "*" }], body: Buffer.from('{"error":"not here"}').toString("base64") });
});
const mute = () => y.ev(`(() => { document.querySelectorAll("video").forEach((v) => (v.muted = true)); return true; })()`).catch(() => {});
const waitFor = async (fn, ms, every = 300) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn().catch(() => null); if (v) return v; await sleep(every); } return null; };
let shotNo = 0;
const shot = async (name) => { await mute(); return y.shot(join(OUT, `${LABEL}-${String(++shotNo).padStart(2, "0")}-${name}.jpg`), null, 900); };
const q = (sel, nth = 0) => `[...${R}.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.getClientRects().length && !e.hidden)[${nth}]`;
const boxOf = (sel, nth = 0) => y.ev(`(() => { const e = ${q(sel, nth)}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, t: b.top, b: b.bottom, h: b.height }; })()`);
const dbl = async (sel, nth = 0) => {
  const b = await boxOf(sel, nth);
  if (!b) throw new Error("not on screen: " + sel);
  await y.move(b.x, b.y); await sleep(60);
  for (const c of [1, 2]) { await y.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: c }); await sleep(30); await y.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: c }); await sleep(60); }
  await sleep(500);
  return b;
};
const one = async (sel, nth = 0) => { const b = await boxOf(sel, nth); if (!b) throw new Error("not on screen: " + sel); await y.click(b.x, b.y); await sleep(500); return b; };
const rows = () => y.ev(`[...${R}.querySelectorAll("li.erow")].map((li) => li.querySelector(".row-name")?.textContent?.trim())`);

await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${VIDEO}` });
await waitFor(() => y.ev(`!!document.querySelector("#movie_player video")`), 25000);
// Ads: wait them out, press Skip when it shows.
for (let i = 0, quiet = 0; i < 300 && quiet < 5; i++) {
  await mute();
  const ad = await y.ev(`!!document.querySelector("#movie_player.ad-showing")`).catch(() => false);
  if (ad) { quiet = 0; const b = await y.ev(`(() => { const b = [...document.querySelectorAll(".ytp-skip-ad-button, .ytp-ad-skip-button-modern")].find((b) => b.getClientRects().length); if (!b) return null; const x = b.getBoundingClientRect(); return { x: x.x + x.width / 2, y: x.y + x.height / 2 }; })()`); if (b) await y.click(b.x, b.y); } else quiet++;
  await sleep(500);
}
await waitFor(() => y.ev(`!!${R}`), 8000);
// The toolbar icon: chrome.action.openPopup() from an extension page while the video's tab is in front.
{
  const o = await newTab(`chrome-extension://${EXT}/options.html`);
  await sleep(700); await y.send("Page.bringToFront");
  const w = await attach((x) => x.id === o.id);
  await w.ev(`chrome.action.openPopup().then(() => true, (e) => String(e))`).catch(() => {});
  w.close(); await closeTab(o.id); await y.send("Page.bringToFront");
}
await waitFor(async () => (await rows()).length > 0, 30000);
await waitFor(() => y.ev(`/Ready/.test(${R}.querySelector(".card")?.innerText ?? "")`), 20000);
await sleep(800);
await shot("ready");

// ---- F10: the day picker opens on the next seven days ----
await one(".schedule-btn");
const picker = await y.ev(`(() => { const p = ${R}.querySelector(".week-picker"); return { open: !p.hidden, range: p.querySelector(".picker-range")?.textContent, days: [...p.querySelectorAll(".picker-day")].map((b) => b.dataset.day + (b.disabled ? " (off)" : "")) }; })()`);
await shot("f10-picker");
report("F10 picker", { ...picker, greyed: picker.days.filter((d) => d.includes("(off)")).length });
await one(".schedule-btn"); // close it

// ---- F3: double presses ----
await dbl(".schedule-btn");
const schedOpen = await y.ev(`!${R}.querySelector(".week-picker").hidden`);
await shot("f3-schedule-double");
report("F3 Schedule double-click", { pickerOpen: schedOpen });
if (schedOpen) await one(".schedule-btn");

const talkBefore = await y.ev(`${q(".talk-chip")}?.getAttribute("aria-pressed") ?? null`);
if (talkBefore !== null) {
  await dbl(".talk-chip");
  await sleep(400);
  const talkAfter = await y.ev(`${q(".talk-chip")}?.getAttribute("aria-pressed") ?? null`);
  report("F3 Skip the talking double-click", { before: talkBefore, after: talkAfter, toggledOnce: talkBefore !== talkAfter });
  if (talkBefore !== talkAfter) { await one(".talk-chip"); await sleep(400); }
} else report("F3 Skip the talking double-click", { shown: false });

await dbl(".edit-moves-btn");
const editing = await y.ev(`${R}.querySelector(".card").classList.contains("is-editing-moves")`);
report("F3 Edit moves double-click", { editing });
if (!editing) await one(".edit-moves-btn");
await sleep(500);

// ---- F5: the edit list at 150% zoom ----
const listInfo = async () => y.ev(`(() => { const l = ${R}.querySelector(".elist"); const lb = l.getBoundingClientRect(); const vis = [...l.querySelectorAll("li.erow")].filter((li) => { const b = li.getBoundingClientRect(); return b.top >= lb.top - 1 && b.bottom <= lb.bottom + 1; }).length; const st = ${R}.querySelector(".stage").getBoundingClientRect(); return { listHeight: Math.round(lb.height), rowsFullyVisible: vis, stageHeight: Math.round(st.height) }; })()`);
const edit0 = await listInfo();
await shot("f5-edit-moves");
report("F5 Edit moves list", edit0);

await dbl(".row-more", 1);
const toolsOpen = await y.ev(`${R}.querySelectorAll("li.erow.is-tools").length`);
report("F3 row ⋯ double-click", { toolsOpen });
if (!toolsOpen) await one(".row-more", 1);
const before = (await rows()).length;
await dbl("li.erow.is-tools .row-plus");
await sleep(600);
const after = (await rows()).length;
const noticeOverlap = await y.ev(`(() => { const n = ${R}.querySelector(".notice"); if (!n || n.hidden) return null; const nb = n.getBoundingClientRect(); const rowsUnder = [...${R}.querySelectorAll("li.erow")].filter((li) => { const b = li.getBoundingClientRect(); return b.height && b.bottom > nb.top && b.top < nb.bottom && b.left < nb.right && b.right > nb.left; }).map((li) => li.querySelector(".row-name")?.textContent?.trim()); const lb = ${R}.querySelector(".elist").getBoundingClientRect(); return { notice: n.textContent.trim(), rowsUnder, noticeBottom: Math.round(nb.bottom), listTop: Math.round(lb.top) }; })()`);
await shot("f3-f5-duplicate-double");
report("F3 Duplicate double-click", { rowsBefore: before, rowsAfter: after, copiesMade: after - before });
report("F5 notice off the list", noticeOverlap ?? { notice: null });
// Undo the copy (from the notice) so the drag starts from the original order.
await y.ev(`(() => { const b = [...${R}.querySelectorAll(".notice-answers button")].find((b) => /Undo/.test(b.textContent)); b?.click(); return !!b; })()`);
await sleep(800);

// Drag the third row up by one row; it must land one place up, not at the top.
const order0 = await rows();
// Close the first-time hint, put row 1 at the list's top, and measure rows 1 and 2 without scrolling in between.
await y.ev(`(() => { ${R}.querySelector(".hint-close")?.click(); return true; })()`);
await sleep(400);
const [r1, r2] = await y.ev(`(() => { const l = ${R}.querySelector(".elist"); const li = [...l.querySelectorAll("li.erow")]; l.scrollTop = li[1].offsetTop - li[0].offsetTop; return [li[1], li[2]].map((e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + Math.min(b.height, 41) / 2 }; }); })()`);
if (r2 && r1) {
  await y.drag(r2.x - 60, r2.y, r2.x - 60, r1.y - 4, 14);
  await sleep(1200);
  const order1 = await rows();
  report("F5 drag one place up", { moved: order0[2], landedAt: order1.indexOf(order0[2]), expected: 1, first: order1[0] });
  await shot("f5-drag");
} else report("F5 drag one place up", { skipped: "rows not on screen" });

// ---- F6: a double-click on a row while the card lies on the player ----
await one(".edit-moves-btn"); // Done
await sleep(500);
const url0 = await y.ev("location.href");
const rowBox = await boxOf("li.erow .erow-main, li.erow", 3);
await y.move(rowBox.x, rowBox.y); await sleep(60);
for (const c of [1, 2]) { await y.send("Input.dispatchMouseEvent", { type: "mousePressed", x: rowBox.x, y: rowBox.y, button: "left", buttons: 1, clickCount: c }); await sleep(30); await y.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rowBox.x, y: rowBox.y, button: "left", clickCount: c }); await sleep(90); }
await sleep(300);
const f6a = await y.ev(`({ url: location.href, folded: ${R}?.querySelector(".card")?.classList.contains("is-auto-folded") ?? null, playing: !document.querySelector("#movie_player video")?.paused })`);
await shot("f6-row-double-click");
// Move the pointer off the card (onto the page's left), wait: now it may fold.
await y.move(40, 300);
await sleep(1800);
const f6b = await y.ev(`({ url: location.href, folded: ${R}?.querySelector(".card")?.classList.contains("is-auto-folded") ?? null, playing: !document.querySelector("#movie_player video")?.paused })`);
await shot("f6-pointer-left");
report("F6 row double-click", { sameVideo: f6a.url === url0 && f6b.url === url0, rightAfter: f6a, afterPointerLeft: f6b });

y.close();
await closeTab(tab.id);
console.log(JSON.stringify({ label: LABEL, results }));
