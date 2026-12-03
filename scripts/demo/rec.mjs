// One take: open the video, wait out ads, record (screencast, 2x), switch Unrush on, edit, practise.
// usage: node rec.mjs <out-dir> [--key | --keep-cut]
//   --key       saves GEMINI_API_KEY from .env.local (or $ENV_FILE) for this take only and removes it after; one paid cut.
//   --keep-cut  keeps the remembered cut (no Gemini call) and starts at 0:33, for re-taking the edits.
// Writes <out-dir>/f/*.jpg (screencast frames), frames.json, marks.json (what happened when), logs.txt (numbers only).
import * as L from "./lib.mjs";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
const ID = "JhzUnwii3MU";
const OUT = process.argv[2]; const WITH_KEY = process.argv.includes("--key"); const KEEP = process.argv.includes("--keep-cut"); const START = KEEP ? 33 : 38;
await rm(OUT, { recursive: true, force: true }); await mkdir(`${OUT}/f`, { recursive: true });
let p;
try { p = await L.attach((x) => x.type === "page"); } catch { const t = await L.newTab("about:blank"); p = await L.attach((x) => x.id === t.id); }
const marks = []; const t0 = { v: 0 }; let frameN = 0; const frames = [];
const mark = (name, extra) => { const t = (Date.now() - t0.v) / 1000; marks.push({ name, t, ...extra }); console.log(t.toFixed(2), name, extra ? JSON.stringify(extra) : ""); };
const logs = [];
p.on((m) => {
  if (m.method === "Page.screencastFrame") {
    const { data, sessionId, metadata } = m.params; p.send("Page.screencastFrameAck", { sessionId });
    const n = frameN++; frames.push({ n, ts: metadata.timestamp }); writeFile(`${OUT}/f/${String(n).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
  }
  if (m.method === "Runtime.consoleAPICalled") { const s = m.params.args.map((a) => a.value ?? a.description ?? "").join(" "); if (/unrush|gemini|cost|\$/i.test(s)) logs.push(s.replace(/AIza[\w-]+/g, "[key]")); }
});
await p.send("Emulation.setDeviceMetricsOverride", { width: 1536, height: 864, deviceScaleFactor: 0, mobile: false });
await p.send("Page.enable");
const css = await readFile(new URL("hide.css", import.meta.url), "utf8");
await p.send("Page.addScriptToEvaluateOnNewDocument", { source: (await readFile(new URL("cursor.js", import.meta.url), "utf8")) + `;(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(css)}; const add = () => (document.head || document.documentElement).appendChild(s); if (document.documentElement) add(); else addEventListener("DOMContentLoaded", add); })();` });
// Clean state on youtube.com first (the extension world needs a YouTube page).
await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${ID}` }); await L.sleep(6000);
await p.xev(`chrome.storage.local.get(null).then(s => chrome.storage.local.remove(Object.keys(s).filter(k => (k.includes("${ID}") && !(${KEEP} && k.startsWith("ownPace.cut."))) || k === "geminiApiKey" || k === "ownPace.myVersions")))`);
if (WITH_KEY) {
  const env = await readFile(process.env.ENV_FILE ?? new URL("../../.env.local", import.meta.url), "utf8");
  const key = env.match(/^GEMINI_API_KEY\s*=\s*"?([^"\n]+)"?/m)?.[1]?.trim();
  if (!key) throw new Error("no GEMINI_API_KEY");
  await p.xev(`chrome.storage.local.set({ geminiApiKey: ${JSON.stringify(key)} }).then(() => "ok")`);
}
await p.ev(`localStorage.setItem("unrush.debug", "1")`);
await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${ID}&t=${START}s` }); await L.sleep(5000);
// ads
for (let i = 0; i < 240; i++) {
  const ad = await p.ev(`!!document.querySelector("#movie_player.ad-showing")`);
  if (!ad) break;
  const b = await p.ev(`(() => { const e = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button"); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
  if (b) { await p.click(b.x, b.y); console.log("skipped ad"); }
  await L.sleep(1000);
}
await p.send("Runtime.evaluate", { expression: "1" });
await p.ev(`(() => { const v = document.querySelector("#movie_player video"); v.currentTime = ${START}; v.play(); if (!document.querySelector("ytd-watch-flexy[theater]")) document.querySelector(".ytp-size-button")?.click(); return 1; })()`);
await p.ev(`scrollTo(0,0)`);
await L.sleep(2500);
// cursor helpers
let cur = { x: 760, y: 700 };
await p.move(cur.x, cur.y);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
async function glide(x, y, ms = 900, held = false) { const s = { ...cur }; const n = Math.max(8, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { const k = ease(i / n); const px = s.x + (x - s.x) * k, py = s.y + (y - s.y) * k; await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: px, y: py, ...(held ? { button: "left", buttons: 1 } : {}) }); await L.sleep(16); } cur = { x, y }; }
async function tap(x, y, ms = 900) { await glide(x, y, ms); await L.sleep(220); await p.down(x, y); await L.sleep(90); await p.up(x, y); await L.sleep(150); }
async function tapSel(sel, nth = 0, ms) { const b = await p.box(sel, nth); if (!b) throw new Error("no " + sel + " " + nth); await tap(b.x, b.y, ms); return b; }
const R = `document.getElementById("own-pace-panel").shadowRoot`;
const cardCut = () => p.ev(`${R}.querySelector(".card")?.dataset.cut ?? "?"`);
const rows = async () => (await p.card()).rows;
// ---- record
await p.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 3072, maxHeight: 1728, everyNthFrame: 1 });
t0.v = Date.now(); mark("start");
await L.sleep(KEEP ? 500 : 1500);
await glide(640, 360, KEEP ? 700 : 1400); await L.sleep(KEEP ? 200 : 1200);
// beat 2: the switch (move over the player so its controls show)
const sw = await p.box(".switch");
await glide(sw.x - 60, sw.y + 30, 1100); await L.sleep(300);
const sw2 = await p.box(".switch");
await glide(sw2.x, sw2.y, 400); await L.sleep(350);
mark("switch-click"); await p.down(sw2.x, sw2.y); await L.sleep(90); await p.up(sw2.x, sw2.y);
let last = ""; const tw = Date.now(); let rowsN = 0;
while (Date.now() - tw < 75000) {
  const c = await cardCut(); const n = (await rows()).length;
  if (c !== last || n !== rowsN) { mark("cut:" + c, { rows: n }); last = c; rowsN = n; }
  if (c === "ready" && (!WITH_KEY || Date.now() - tw > 4000)) { if (!WITH_KEY) break; const notice = (await p.card()).notice; if (notice || marks.some((m) => m.name === "cut:cutting")) { if (marks.some((m) => m.name === "cut:cutting") ) break; } if (Date.now() - tw > 20000) break; }
  await L.sleep(120);
}
mark("ready", { rows: (await rows()).map((r) => r.name + (r.st === "removed" ? "(x)" : "")).join(" / ") });
await glide(1300, 200, 900); await L.sleep(KEEP ? 1200 : 2500);
// beat 3: make it yours
mark("list-open"); await tapSel(".list-btn", 0, 900); await L.sleep(1800);
// drag row 4's grip to first place
const g0 = await p.box(".erow-main", 4); const g = { x: g0.l + 70, y: g0.y }; const top = await p.box("li.erow", 0); // press on the row itself (#68: drag from anywhere)
await glide(g.x, g.y, 900); await L.sleep(300);
mark("drag-start", { name: (await rows())[4].name });
await p.down(g.x, g.y); await L.sleep(300);
const ty = top.t + 6; const gx = g.x;
await glide(gx, g.y - 8, 200, true); await L.sleep(250); await glide(gx, ty, 1800, true); await L.sleep(500);
await p.up(gx, ty); mark("drag-end", { order: (await rows()).map((r) => r.name).join(" / ") }); await L.sleep(1800);
// duplicate row 3
mark("dup"); await tapSel(".row-more", 3, 900); await L.sleep(900);
const mi = async (label) => { const i = await p.ev(`[...${R}.querySelectorAll(".menu-item")].findIndex(b => b.textContent.trim() === ${JSON.stringify(label)} && b.getClientRects().length)`); return p.box(".menu-item", i); };
let it = await mi("Duplicate move"); await tap(it.x, it.y, 600); await L.sleep(1800);
mark("dup-done", { order: (await rows()).map((r) => r.name + (r.tags ? `[${r.tags}]` : "")).join(" / ") });
// remove row 5
mark("remove"); await tapSel(".row-more", 6, 900); await L.sleep(900);
it = await mi("Remove move"); await tap(it.x, it.y, 600); await L.sleep(2200);
mark("remove-done", { order: (await rows()).map((r) => r.name + "|" + r.st).join(" / "), notice: (await p.card()).notice });
// slow row 2 to 0.85x
mark("speed"); await tapSel(".speed-chip", 2, 900); await L.sleep(900);
const sr = await p.ev(`(() => { const e = [...${R}.querySelectorAll("input.speed-range")].find(e => e.getClientRects().length); const b = e.getBoundingClientRect(); return { l: b.left, w: b.width, y: b.top + b.height / 2 }; })()`);
const thumb = 8; const xAt = (v) => sr.l + thumb + (sr.w - 2 * thumb) * ((v - 0.5) / 1.0);
await glide(xAt(1), sr.y, 700); await L.sleep(250); await p.down(xAt(1), sr.y); await L.sleep(150);
await glide(xAt(0.85), sr.y, 1100, true); await L.sleep(300); await p.up(xAt(0.85), sr.y); await L.sleep(500);
let val = await p.ev(`[...${R}.querySelectorAll("input.speed-range")].find(e => e.getClientRects().length)?.value`);
mark("speed-set", { val });
await L.sleep(1200);
// close the popover by clicking the move name
const mn = await p.box(".move-name"); await tap(mn.x - 40, mn.y, 800); await L.sleep(1500);
mark("speed-done", { order: (await rows()).map((r) => r.name + (r.tags ? `[${r.tags}]` : "") + "|" + r.st).join(" / "), next: (await p.card()).primary });
// beat 4: practise
mark("play-first"); await tapSel(".erow-main", 0, 1000); await L.sleep(5500);
mark("playing", { move: (await p.card()).move, next: (await p.card()).primary });
const nx = await p.box(".action.primary"); await tap(nx.x, nx.y, 1000);
mark("next-click"); await L.sleep(6500);
mark("after-next", { move: (await p.card()).move, next: (await p.card()).primary, rate: (await p.card()).v?.rate });
await glide(1100, 500, 1200); await L.sleep(2500);
mark("end");
await p.send("Page.stopScreencast"); await L.sleep(500);
await writeFile(`${OUT}/frames.json`, JSON.stringify(frames)); await writeFile(`${OUT}/marks.json`, JSON.stringify(marks, null, 1));
await writeFile(`${OUT}/logs.txt`, logs.join("\n"));
await writeFile(`${OUT}/store.json`, JSON.stringify(Object.fromEntries(Object.entries(await p.store()).filter(([k]) => k !== "geminiApiKey")), null, 1));
if (WITH_KEY) console.log(await p.xev(`chrome.storage.local.remove("geminiApiKey").then(() => "key removed")`));
console.log("frames", frameN);
process.exit(0);
