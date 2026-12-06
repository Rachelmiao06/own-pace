// timer-drag.mjs [label] — measures the fullscreen move timer (the frosted pill) against an already started headless
// Chrome (start.sh; muted, no window). Opens a video, switches FitQ on with "Time left in fullscreen", presses Start,
// goes fullscreen, then:
//   1. a fast drag (40 px per pointer move, a move every 8 ms): after every frame, how far the pill sits from where the
//      pointer has taken it (px), and how many frames ran long while dragging;
//   2. a resize from the corner: the pill's width and height, the name's text height, the digits' height, the ×'s
//      width and the bar's height, before and after, each as a factor (all equal = the whole pill grew evenly).
// Writes docs/evals/timer-drag-<label>.json and screenshots docs/evals/shots/timer-<label>-*.jpg.
// Env: CDP_PORT (default 9371), VIDEO (default vNyJuQuuMC8).
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { attach, targets, newTab, closeTab, sleep } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "..", "docs", "evals");
const label = process.argv[2] ?? "run";
const VIDEO = process.env.VIDEO ?? "vNyJuQuuMC8";
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
const log = (...a) => console.error("[timer]", ...a);
async function waitFor(fn, ms, every = 250) { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn().catch(() => null); if (v) return v; await sleep(every); } return null; }

for (const old of await targets()) if (old.type === "page" && old.url.includes("youtube.com")) await closeTab(old.id);
const t = await newTab(`https://www.youtube.com/watch?v=${VIDEO}`);
await sleep(1500);
const y = await attach((x) => x.id === t.id);
await y.send("Page.bringToFront");
const errors = [];
y.on((m) => { if (m.method === "Runtime.exceptionThrown" && String(m.params.exceptionDetails.url ?? "").startsWith("chrome-extension://")) errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300)); });
await waitFor(() => y.ev(`!!document.querySelector("#movie_player video")`), 20000);
// A clean start every run: only "Time left in fullscreen" on, then the page again.
await y.xev(`chrome.storage.local.clear().then(() => chrome.storage.local.set({ "ownPace.fullTimer": true })).then(() => true)`);
await y.send("Page.reload"); await sleep(2500);
await waitFor(() => y.ev(`!!document.querySelector("#movie_player video")`), 20000);
// Wait out a pre-roll ad, if any.
await waitFor(() => y.ev(`!document.querySelector("#movie_player.ad-showing")`), 60000, 500);
const sw = await waitFor(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 10000);
if (!sw) throw new Error("no switch");
await sleep(1000);
if (sw === "FitQ off") await y.ev(`${R}.querySelector('[role="switch"]').click()`);
const ready = await waitFor(() => y.ev(`(() => { const r = ${R}; return [...r.querySelectorAll("button")].some((b) => b.getClientRects().length && /^Start/.test(b.textContent.trim())) || null; })()`), 45000);
if (!ready) throw new Error("no Start");
await y.ev(`(() => { const r = ${R}; [...r.querySelectorAll("button")].find((b) => b.getClientRects().length && /^Start/.test(b.textContent.trim())).click(); })()`);
await sleep(1500);
// YouTube's own fullscreen button (a scripted requestFullscreen on the player is undone by YouTube at once).
async function fullscreen() {
  const v = await y.ev(`(() => { const r = document.querySelector("#movie_player").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 3 }; })()`);
  await y.move(v.x, v.y); await sleep(300);
  const b = await y.ev(`(() => { const r = document.querySelector(".ytp-fullscreen-button").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await y.click(b.x, b.y); await sleep(1500);
}
await fullscreen();
const pill = `${R}?.querySelector(".ftimer")`;
const shown = await waitFor(() => y.ev(`(() => { const e = ${pill}; return e && !e.hidden && e.getClientRects().length ? true : null; })()`), 15000);
if (!shown) throw new Error("timer never showed");
await sleep(800);

const rect = (sel) => y.ev(`(() => { const e = ${R}?.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; })()`);
const frame = () => y.ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`);
const shot = async (name) => { const b = await rect(".ftimer"); const clip = b && b.w ? { x: Math.max(0, b.l - 60), y: Math.max(0, b.t - 40), width: b.w + 120, height: b.h + 80 } : null; await y.shot(join(OUT, "shots", `timer-${label}-${name}.jpg`), clip, 900); };
const full = (name) => y.shot(join(OUT, "shots", `timer-${label}-${name}-full.jpg`), null, 1000);
await full("start"); await shot("start");

// ---- 1. fast drag ----
const send = (type, x, yy, buttons = 1) => y.send("Input.dispatchMouseEvent", { type, x, y: yy, button: "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1 });
const p0 = await rect(".ftimer-name");
const start = { x: Math.round(p0.l + 20), y: Math.round(p0.t + p0.h / 2) };
const box0 = await rect(".ftimer");
// Count long frames in the page while dragging.
await y.ev(`(() => { window.__fq = { frames: [], last: performance.now(), on: true }; const tick = (now) => { const f = window.__fq; if (!f.on) return; f.frames.push(now - f.last); f.last = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return true; })()`);
await send("mouseMoved", start.x, start.y, 0); await sleep(60);
// Pointer moves that reach the page (YouTube's player listens to moves and redraws its controls on them). The
// press is preventDefault-ed, so the browser sends no mouse moves at all; pointer moves are what is left.
await y.ev(`(() => { window.__fqPage = 0; document.addEventListener("pointermove", () => window.__fqPage++); return true; })()`);
await send("mousePressed", start.x, start.y);
// The first few pixels: does the pill start moving at once, or wait and then jump?
const firstPx = [];
for (const d of [1, 2, 3, 4]) { await send("mouseMoved", start.x - d, start.y); await frame(); const b = await rect(".ftimer"); firstPx.push(Math.round(Math.abs(b.l - box0.l + d) * 10) / 10); }
await y.ev(`(window.__fqPage = 0, true)`);
const errorsPx = [];
const path = [];
for (let i = 1; i <= 24; i++) {
  // Left-down and back, staying inside the player: 25 px a step, faster than one step per frame.
  const dx = -25 * (i <= 12 ? i : 24 - i), dy = 8 * (i <= 12 ? i : 24 - i);
  path.push([dx, dy]);
  await send("mouseMoved", start.x + dx, start.y + dy);
  await sleep(8);
  if (i % 3 === 0) {
    await frame();
    const b = await rect(".ftimer");
    errorsPx.push(Math.round(Math.hypot(b.l - box0.l - dx, b.t - box0.t - dy) * 10) / 10);
    if (i === 9) await shot("dragging");
  }
}
// End the drag far from the start, to check the drop keeps the place.
const end = { x: start.x - 200, y: start.y + 120 };
await send("mouseMoved", end.x, end.y); await frame();
const beforeDrop = await rect(".ftimer");
await send("mouseReleased", end.x, end.y, 0); await frame(); await sleep(300);
const afterDrop = await rect(".ftimer");
const pageMoves = await y.ev(`window.__fqPage`);
const frames = await y.ev(`(() => { window.__fq.on = false; const f = window.__fq.frames.slice(2); return { n: f.length, over20ms: f.filter((d) => d > 20).length, worstMs: Math.round(Math.max(...f)) }; })()`);
const drag = {
  firstPixelsLagPx: firstPx,
  pointerMovesReachingYouTube: pageMoves,
  pointerToPillErrorPx: errorsPx,
  maxErrorPx: Math.max(...errorsPx),
  dropJumpPx: Math.round(Math.hypot(afterDrop.l - beforeDrop.l, afterDrop.t - beforeDrop.t) * 10) / 10,
  followsAtEnd: Math.round(Math.hypot(afterDrop.l - box0.l - (end.x - start.x), afterDrop.t - box0.t - (end.y - start.y)) * 10) / 10,
  frames,
};
log("drag", JSON.stringify(drag));
await shot("dropped");

// ---- 2. resize from the corner ----
const parts = { pill: ".ftimer", name: ".ftimer-name", digits: ".ftimer-count .count-digits", close: ".ftimer-close", bar: ".ftimer-bar" };
const measure = async () => { const o = {}; for (const [k, s] of Object.entries(parts)) o[k] = await rect(s); o.font = await y.ev(`(() => { const e = ${R}.querySelector(".ftimer-name"); return parseFloat(getComputedStyle(e).fontSize); })()`); return o; };
// Press the corner, pull it by `step(i)` for n moves, release; each part's size after / before.
async function pull(step, n) {
  const before = await measure();
  const corner = { x: Math.round(before.pill.l + before.pill.w - 6), y: Math.round(before.pill.t + before.pill.h - 6) };
  await send("mouseMoved", corner.x, corner.y, 0); await sleep(120);
  await send("mousePressed", corner.x, corner.y);
  let at = corner;
  for (let i = 1; i <= n; i++) { const [dx, dy] = step(i); at = { x: corner.x + dx, y: corner.y + dy }; await send("mouseMoved", at.x, at.y); await sleep(16); }
  await frame();
  await send("mouseReleased", at.x, at.y, 0); await frame(); await sleep(300);
  const after = await measure();
  const f = (k, d) => Math.round((after[k][d] / before[k][d]) * 1000) / 1000;
  return {
    factors: { pillWidth: f("pill", "w"), pillHeight: f("pill", "h"), nameTextHeight: f("name", "h"), digitsHeight: f("digits", "h"), closeWidth: f("close", "w"), barHeight: f("bar", "h") },
    leftEdgeMovedPx: Math.round(Math.abs(after.pill.l - before.pill.l) * 10) / 10,
    computedFontPx: [before.font, after.font],
    pill: { before: before.pill, after: after.pill },
  };
}
// A straight downward pull first (the old corner only read sideways moves), then a diagonal one.
const resize = { downward: await pull((i) => [0, 6 * i], 5) };
log("downward", JSON.stringify(resize.downward.factors));
await shot("resized-down");
resize.diagonal = await pull((i) => [12 * i, 6 * i], 10);
log("diagonal", JSON.stringify(resize.diagonal.factors));
await shot("resized"); await full("resized");
const after = { pill: resize.diagonal.pill.after };

// ---- 3. the size and place stay after the next fullscreen ----
await y.ev(`document.exitFullscreen().then(() => true, () => true)`); await sleep(1000);
await fullscreen();
const again = await rect(".ftimer");
const kept = again ? { widthSame: Math.abs(again.w - after.pill.w) < 2, placeSame: Math.abs(again.l - after.pill.l) < 2 && Math.abs(again.t - after.pill.t) < 2, again } : null;
log("kept", JSON.stringify(kept));

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, `timer-drag-${label}.json`), JSON.stringify({ label, video: VIDEO, at: new Date().toISOString(), drag, resize, kept, errors }, null, 2));
y.close(); await closeTab(t.id);
