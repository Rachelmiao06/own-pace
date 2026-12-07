// README pictures (docs/readme/): tight crops of FitQ's own UI, stills and short GIFs. 2026-12-06.
// usage: CDP_PORT=9587 scripts/evals/start.sh <workdir> 1280 800, then
//        CDP_PORT=9587 node scripts/demo/readme-shots.mjs <rawDir> [phase...]
//        python3 scripts/demo/readme-gifs.py <rawDir> docs/readme
// Headless Chrome for Testing from start.sh only (muted, fresh profile, own port), never Rachel's Chrome. Every
// <video> is muted and paused before a frame is taken, so nothing in the video moves; the hero blurs it too.
// Same classes and fixture cut as store-shots.mjs (Doron Yoga Cy1oZLVK2vo and Action Jacquelyn JhzUnwii3MU, both
// CC BY), so no cut server call is made. Pages are drawn at 2× and saved as PNG frames; readme-gifs.py downscales.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "../evals/lib.mjs";

const OUT = process.argv[2] ?? "/tmp/readme-raw";
const PHASES = new Set(process.argv.slice(3));
const want = (p) => PHASES.size === 0 || PHASES.has(p);
await mkdir(OUT, { recursive: true });
const W = 1280, H = 800, DPR = 2;
const A = "Cy1oZLVK2vo"; // Doron Yoga, CC BY
const B = "JhzUnwii3MU"; // Action Jacquelyn, CC BY
const cuts = JSON.parse(await readFile(new URL("../evals/fixtures/cut-doron-Cy1oZLVK2vo-2026-12-06.json", import.meta.url), "utf8"));
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
const HIDE = (await readFile(new URL("hide.css", import.meta.url), "utf8")) +
  "\nytd-watch-metadata #description, ytd-watch-metadata #bottom-row, .ytp-watermark, .iv-branding, .annotation, .ytp-pause-overlay, .ytp-chrome-top, .ytp-chrome-bottom, .ytp-gradient-bottom, .ytp-large-play-button, .ytp-spinner, ytd-mealbar-promo-renderer, tp-yt-paper-dialog, tp-yt-iron-overlay-backdrop { display: none !important; }" +
  "\n#movie_player video { filter: blur(22px) saturate(.6) brightness(1.08) !important; }";
const until = async (fn, ms = 30000, every = 300) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(every); } return null; };

/** One still: the clip (CSS px) at 2×. */
async function still(p, name, clip) {
  const r = await p.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  await writeFile(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log("still", name, clip ? `${Math.round(clip.width)}x${Math.round(clip.height)}` : "page");
}

/** Frames of the clip (CSS px, drawn at 2×) as fast as Chrome gives them while fn runs, each with its time;
 *  readme-gifs.py downscales and times the GIF from them. (The screencast would be faster but ignores the 2× scale.) */
async function record(p, name, clip, fn, { lead = 700, tail = 1500 } = {}) {
  const dir = `${OUT}/${name}`;
  await mkdir(dir, { recursive: true });
  const frames = [];
  let on = true;
  const t0 = Date.now();
  const loop = (async () => {
    while (on) {
      const t = Date.now() - t0;
      const r = await p.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true, clip: { ...clip, scale: 1 } });
      frames.push({ t, data: r.result.data });
    }
  })();
  await sleep(lead);
  await fn();
  await sleep(tail);
  on = false; await loop;
  const end = Date.now() - t0;
  const list = [];
  for (let i = 0; i < frames.length; i++) {
    const f = `${String(i).padStart(4, "0")}.jpg`;
    await writeFile(`${dir}/${f}`, Buffer.from(frames[i].data, "base64"));
    list.push({ f, t: frames[i].t });
  }
  await writeFile(`${dir}/frames.json`, JSON.stringify({ clip, end, frames: list }));
  console.log("gif", name, frames.length, "frames,", Math.round(end / 100) / 10, "s");
}

/** A visible cursor (headless Chrome has none), following real mouse events. */
const CURSOR = await readFile(new URL("cursor.js", import.meta.url), "utf8");

async function tabAt(url, { cursor = false } = {}) {
  const t = await newTab("about:blank");
  const p = await attach((x) => x.id === t.id);
  await p.send("Page.enable");
  await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
  if (cursor) await p.send("Page.addScriptToEvaluateOnNewDocument", { source: CURSOR });
  if (url) await p.send("Page.navigate", { url });
  return { t, p };
}

// ---------- YouTube card ----------
let y, yt;
const mute = () => y.ev(`(() => { document.querySelectorAll("video").forEach(v => { v.muted = true; }); return 1; })()`);
const pause = () => y.ev(`(() => { document.querySelectorAll("video").forEach(v => { v.muted = true; v.pause(); }); return 1; })()`);
const find = (label) => y.ev(`(() => { const e = [...${R}.querySelectorAll("button, a, [role=button], [role=switch], [role=radio], label")].filter(e => e.getClientRects().length).find(e => (e.getAttribute("aria-label") || e.textContent).trim().startsWith(${JSON.stringify(label)})); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
/** A slow, visible press: glide there, rest, click. */
async function tap(label, { glide = 9, rest = 250, after = 700 } = {}) {
  const b = await find(label);
  if (!b) throw new Error("not on the card: " + label);
  await glideTo(b[0], b[1], glide);
  await sleep(rest);
  await y.click(b[0], b[1]);
  await sleep(after);
}
let mx = 1100, my = 700;
async function glideTo(x, yy, steps = 9, p = y) {
  for (let i = 1; i <= steps; i++) { await p.move(mx + ((x - mx) * i) / steps, my + ((yy - my) * i) / steps); await sleep(22); }
  mx = x; my = yy;
}
const cardBox = () => y.ev(`(() => { const e = ${R}.querySelector(".card"); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
/** The card's clip with a margin; height reaches `bottom` (CSS px) so a growing card stays in frame. */
const cardClip = async (bottom) => { const b = await cardBox(); const m = 8; return { x: b.x - m, y: b.y - m, width: b.w + 2 * m, height: (bottom ?? b.y + b.h + m) - (b.y - m) }; };

async function openYouTube() {
  yt = await tabAt(null, { cursor: true });
  y = yt.p;
  await y.send("Page.addScriptToEvaluateOnNewDocument", { source: `;(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(HIDE)}; const add = () => (document.head || document.documentElement).appendChild(s); if (document.documentElement) add(); else addEventListener("DOMContentLoaded", add); })();` });
  await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${A}` });
  await sleep(5000);
  await y.xev(`chrome.storage.local.get(null).then(s => chrome.storage.local.remove(Object.keys(s).filter(k => k !== "ownPace.installId"))).then(() => chrome.storage.local.set(${JSON.stringify({ ...cuts, "ownPace.editTipSeen": true })}))`);
  await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${A}&t=128s` });
  await sleep(6000);
  for (let i = 0; i < 120; i++) {
    await mute();
    if (!(await y.ev(`!!document.querySelector("#movie_player.ad-showing")`))) break;
    const s = await y.ev(`(() => { const b = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button"); if (!b) return null; const r = b.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`);
    if (s) await y.click(s[0], s[1]);
    await sleep(1000);
  }
  await until(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (!v) return false; v.muted = true; if (v.paused) v.play(); return v.readyState >= 3 && v.currentTime > 128; })()`), 30000);
  await until(() => y.ev(`(() => { const all = [...document.querySelectorAll("ytd-masthead yt-icon, ytd-watch-metadata yt-icon, ytd-watch-metadata .yt-spec-button-shape-next__icon")].filter(e => e.getClientRects().length); return all.length > 4 && all.every(e => e.querySelector("svg, img")); })()`), 20000);
  await sleep(2000);
  await pause();
  await y.ev(`scrollTo(0, 0)`);
  const sw = await until(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
  if (/off$/.test(sw ?? "")) await y.ev(`${R}.querySelector('[role="switch"]').click()`);
  await until(async () => (await y.card())?.rows?.length > 0, 60000);
  await sleep(2000);
  await pause();
  await y.move(mx, my);
  console.log("card:", JSON.stringify(await y.card()).slice(0, 300));
}


const grip = (id) => y.ev(`(() => { const e = ${R}.querySelector('li.erow[data-id="${id}"] .grip'); e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
async function dragRow(from, to) {
  const [gx, gy] = await grip(from);
  const [, ty] = await grip(to);
  await glideTo(gx, gy, 10); await sleep(300);
  await y.down(gx, gy); await sleep(250);
  const ey = ty - 8;
  for (let i = 1; i <= 26; i++) { const k = i / 26; const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; await y.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: gx + 3, y: gy + (ey - gy) * e, button: "left", buttons: 1 }); await sleep(30); }
  await sleep(450);
  await y.up(gx + 3, ey); mx = gx + 3; my = ey;
  await sleep(900);
}

async function cardPhases() {
  await openYouTube();
  if (want("hero")) {
    await y.move(1270, 790);
    await sleep(800);
    await still(y, "hero", { x: 0, y: 0, width: W, height: 668 });
  }
  // The card's column, top to near the bottom, so a growing card stays in frame.
  const col = async () => cardClip(Math.min(H - 6, (await cardBox()).y + 700));

  // 1. Edit moves, then drag Low lunge right to the top.
  await y.move(mx, my);
  if (want("drag")) {
    const clip = await col();
    await record(y, "drag", clip, async () => {
      await tap("Edit moves", { after: 1000 });
      await y.ev(`${R}.querySelector(".hint-close")?.click()`);
      await dragRow("s3", "s0");
    });
  } else { await tap("Edit moves"); await y.ev(`${R}.querySelector(".hint-close")?.click()`); }

  // 2. ⋯ on a move: speed 0.75×, Duplicate; Skip another, then Restore it.
  if (want("menu")) {
    const clip = await col();
    await record(y, "menu", clip, async () => {
      await tap("Speed, duplicate or skip Downward dog");
      await tap("Speed for this move: Downward dog");
      await tap("0.75×", { after: 900 });
      await tap("Duplicate move: Downward dog", { after: 1200 });
      await tap("Speed, duplicate or skip Right leg flow");
      await tap("Skip move: Right leg flow", { after: 1400 });
    }, { tail: 1200 });
  }

  // 3. Done editing, Save for next time: the card now says My version.
  if (want("save")) {
    await pause();
    const clip = await col();
    await record(y, "save", clip, async () => {
      await tap("Done editing", { after: 1000 });
      const b = await y.box(".pref-save");
      await glideTo(b.x, b.y, 10); await sleep(300); await y.click(b.x, b.y);
      await sleep(1600);
    }, { tail: 1800 });
  }

  // 4. Playback settings: Pause after each move, Music (Calm · Chill · Upbeat), the timer.
  if (want("settings")) {
    await pause();
    const clip = await cardClip((await cardBox()).y + 712);
    await record(y, "settings", clip, async () => {
      const b = await y.box(".prefs-btn");
      await glideTo(b.x, b.y, 10); await sleep(300); await y.click(b.x, b.y); await sleep(1100);
      await tap("Pause after each move", { after: 800 });
      await tap("Music instead", { after: 1200 });
      await tap("Upbeat", { after: 900 });
      await tap("On-screen timer", { after: 900 });
      await pause();
    }, { tail: 1600 });
    await pause();
    await tap("Back to the moves");
  }

  // 5. Schedule this video on a day.
  if (want("schedule")) {
    await pause();
    const clip = await cardClip((await cardBox()).y + 330);
    await record(y, "schedule", clip, async () => {
      await tap("Schedule this video", { after: 1100 });
      const d = await y.ev(`(() => { const e = [...${R}.querySelectorAll("button")].filter(e => e.getClientRects().length && /^Schedule for /.test(e.getAttribute("aria-label") || "")); const t = e[3] || e[0]; const b = t.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, t.getAttribute("aria-label")]; })()`);
      console.log("day:", d[2]);
      await glideTo(d[0], d[1], 10); await sleep(350); await y.click(d[0], d[1]);
      await sleep(1600);
    }, { tail: 1600 });
  }
  if (want("reopen")) await reopen();
}

// 6. Opened again later: the card plays My version, with "Use original this time".
async function reopen() {
  await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${A}&t=116s` });
  await sleep(6000);
  await until(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (!v) return false; v.muted = true; return v.readyState >= 2 && !document.querySelector("#movie_player.ad-showing"); })()`), 60000, 800);
  await until(async () => (await y.card())?.rows?.length > 0, 30000);
  await sleep(2500);
  await pause();
  if (!(await y.card())?.primary) { console.log("reopen: not at Ready", JSON.stringify(await y.card()).slice(0, 200)); }
  await y.move(1270, 790); await sleep(800);
  await still(y, "my-version", await cardClip((await cardBox()).y + 300));
}

// ---------- My Week, Library, calendar, phone ----------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monday = new Date(); monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7)); // the coming Monday
const day = (n) => { const d = new Date(monday); d.setDate(d.getDate() + n); return iso(d); };
function seed() {
  const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  const src = (id, title, channel, secs) => ({ videoId: id, title, channel, durationSeconds: secs, thumbnailUrl: thumb(id), cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
  const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });
  const wk = {
    format: 1, unscheduled: [], goals: {},
    playlists: {},
    sources: { [A]: src(A, "30 Minute Full Body Vinyasa Yoga Class", "Doron Yoga", 1645), [B]: src(B, "12 Min Daily Stretch Routine (Improve Full Body Flexibility)", "Action Jacquelyn", 732) },
    sessions: { s1: S("s1", "30 Minute Full Body Vinyasa Yoga Class", [A]), s2: S("s2", "12 Min Daily Stretch Routine (Improve Full Body Flexibility)", [B]), s3: S("s3", "Morning routine", [B, A]) },
    occurrences: [
      { id: "o1", sessionId: "s3", date: day(0), startTime: "07:30" },
      { id: "o2", sessionId: "s1", date: day(2), startTime: "18:00" },
      { id: "o5", sessionId: "s2", date: day(3), startTime: "07:30" },
      { id: "o3", sessionId: "s2", date: day(4) },
      { id: "o4", sessionId: "s1", date: day(5), startTime: "10:00" },
    ],
  };
  // The saved version, the same edits as on the card: Low lunge right first, Downward dog at 0.75× twice, Right leg
  // flow skipped.
  const m = cuts[`ownPace.cut.${A}`].moves;
  const steps = m.map((move, i) => ({ id: `s${i}`, move, removed: i === 2, speed: i === 1 ? 0.75 : 1, copyOf: null }));
  steps.splice(2, 0, { id: "s31", move: m[1], removed: false, speed: 0.75, copyOf: "s1" });
  const lunge = steps.splice(steps.findIndex((x) => x.id === "s3"), 1)[0];
  steps.unshift(lunge);
  return { "unrush.week": wk, ...cuts, [`ownPace.version.${A}`]: { format: 2, videoId: A, steps } };
}
async function extensionId() {
  for (const s of (await targets()).filter((t) => t.type === "service_worker" || t.url.startsWith("chrome-extension://"))) {
    const x = s.url.split("/")[2];
    const r = await newTab(`chrome-extension://${x}/week.html`); await sleep(800);
    const p = await attach((t) => t.id === r.id);
    const ok = await p.ev(`!!document.getElementById("my-week")`).catch(() => false);
    p.close(); await closeTab(r.id);
    if (ok) return x;
  }
  const r = await newTab("chrome://extensions"); await sleep(1200);
  const p = await attach((t) => t.id === r.id);
  const id = await p.ev(`chrome.developerPrivate.getExtensionsInfo().then(l => l.find(e => e.name === "FitQ")?.id ?? "")`);
  p.close(); await closeTab(r.id);
  if (!id) throw new Error("extension not found");
  return id;
}
let wp, ext;
const rect = (sel, text) => wp.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length && (${JSON.stringify(text ?? "")} === "" || e.textContent.trim().startsWith(${JSON.stringify(text ?? "")})))[0]; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, t: b.y, w: b.width, h: b.height }; })()`);
async function press(sel, text, { after = 900, glide = 10 } = {}) {
  const b = await rect(sel, text);
  if (!b) throw new Error("nothing at " + sel + " " + (text ?? ""));
  await glideTo(b.x, b.y, glide, wp); await sleep(280);
  await wp.click(b.x, b.y); await sleep(after);
}
async function openWeek(hash, { library = true } = {}) {
  ext ??= await extensionId();
  if (!wp) {
    const t = await tabAt(`chrome-extension://${ext}/week.html`, { cursor: true });
    wp = t.p; await sleep(900);
    await wp.ev(`chrome.storage.local.get(null).then(s => chrome.storage.local.remove(Object.keys(s).filter(k => k !== "ownPace.installId"))).then(() => chrome.storage.local.set(${JSON.stringify(seed())}))`);
  }
  await wp.ev(`localStorage.clear(); localStorage.setItem("unrush.calendarOpen", "1"); localStorage.setItem("unrush.libraryOpen", ${JSON.stringify(library ? "1" : "0")}); true`);
  await wp.send("Page.navigate", { url: `chrome-extension://${ext}/week.html#${hash}` }); await sleep(300);
  await wp.send("Page.reload"); await sleep(2500); // a change of hash alone would keep the old page and its windows
  await wp.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; window.open = (u) => { window.__urls.push(u); return null; }; true`);
  // The Import box opens on its own on a first visit: close it, the pictures are about the plan.
  await wp.ev(`(() => { const c = [...document.querySelectorAll(".mw-text-btn")].find(e => e.getClientRects().length && e.textContent.trim() === "Close"); c?.click(); return !!c; })()`);
  await sleep(500);
  await wp.move(1270, 795); mx = 1270; my = 795;
}

async function weekPhases() {
  if (want("week")) {
    await openWeek(`my-week&date=${day(0)}`);
    await still(wp, "week", { x: 0, y: 0, width: W, height: 700 });
  }
  if (want("library")) {
    await openWeek(`my-week&date=${day(0)}`);
    await press(".wk-nav-tab", "Library", { after: 1500 });
    await wp.move(1270, 795);
    await still(wp, "library", { x: 180, y: 70, width: 920, height: 430 });
  }
  if (want("routine")) {
    await openWeek(`my-week&date=${day(0)}`);
    await press('.wk-card[data-id="o1"] .wk-version-pill', undefined, { after: 1500 });
    // A taller page for this one, so the whole details pane fits.
    await wp.send("Emulation.setDeviceMetricsOverride", { width: W, height: 940, deviceScaleFactor: DPR, mobile: false });
    await sleep(600);
    await wp.ev(`scrollTo(0, 0)`);
    await wp.move(1270, 935); await sleep(500);
    const b = await rect(".mw-detail-back");
    const e = await rect(".mw-edit-yt");
    await still(wp, "routine", { x: 890, y: b.t - 14, width: 368, height: e.t + e.h + 18 - (b.t - 14) });
    await wp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
    await sleep(600);
    await wp.ev(`scrollTo(0, 0)`);
    await wp.ev(`window.__copied = ""; navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; true`);
    // Open on phone: the QR code of this routine's phone link.
    await press(".mw-open-phone", undefined, { after: 1200 });
    await wp.move(1270, 795); await sleep(400);
    const q = await wp.ev(`(() => { const d = [...document.querySelectorAll("dialog")].find(d => d.open && d.getClientRects().length); const b = d.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    await still(wp, "qr", { x: q.x - 12, y: q.y - 12, width: q.w + 24, height: q.h + 24 });
    await press(".mw-copy-link, button", "Copy link", { after: 500 }).catch(() => undefined);
    const link = await wp.ev(`window.__copied`);
    console.log("phone link:", link);
    await writeFile(`${OUT}/phone-link.txt`, link ?? "");
    // The one-video link too (Wednesday's class, with My version), for the phone page pictures.
    await wp.ev(`(() => { const d = [...document.querySelectorAll("dialog")].find(d => d.open); d?.querySelector(".mw-close")?.click(); if (d?.open) d.close(); return 1; })()`); await sleep(600);
    await press('.wk-card[data-id="o2"] .wk-version-pill', undefined, { after: 1200 });
    await press(".mw-open-phone", undefined, { after: 1200 });
    await wp.ev(`window.__copied = ""; true`);
    await press(".mw-copy-link, button", "Copy link", { after: 500 }).catch(() => undefined);
    await writeFile(`${OUT}/phone-link-video.txt`, (await wp.ev(`window.__copied`)) ?? "");
    console.log("video link:", (await wp.ev(`window.__copied`))?.slice(0, 80));
  }
  if (want("calendar")) {
    await openWeek(`my-week&date=${day(0)}`);
    await wp.ev(`scrollTo(0, 0)`);
    // Add to calendar: a time per workout, untick one, then Google, Apple or Outlook. Nothing is opened or downloaded.
    await record(wp, "calendar", { x: 300, y: 66, width: 616, height: 640 }, async () => {
      await press(".mw-week-cal", undefined, { after: 200 });
      // The window opens in the top layer, over the drawn cursor: put the cursor back on top.
      await wp.ev(`(() => { const c = document.getElementById("demo-cursor"); try { c.hidePopover(); c.showPopover(); } catch {} return 1; })()`);
      await sleep(1200);
      const fri = await wp.ev(`(() => { const s = [...document.querySelectorAll(".mw-cal-time")][3]; const b = s.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      await glideTo(fri.x, fri.y, 12, wp); await sleep(500);
      await wp.ev(`(() => { const s = [...document.querySelectorAll(".mw-cal-time")][3]; const o = [...s.options].find(o => o.textContent.trim() === "7:30 AM"); s.value = o.value; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); return o.value; })()`);
      await sleep(900);
      const thu = await wp.ev(`(() => { const s = [...document.querySelectorAll(".mw-cal-check")][2]; const b = s.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
      await glideTo(thu.x, thu.y, 12, wp); await sleep(300); await wp.click(thu.x, thu.y); await sleep(900);
      await press(".mw-cal-go", undefined, { after: 1300 });
      const g = await rect("button", "Google Calendar");
      if (g) { await glideTo(g.x, g.y, 12, wp); await sleep(900); }
    }, { tail: 1400 });
  }
  // The phone page (fitq.app/play) with the class's link, before Start (the video is YouTube's still cover, so
  // nothing moves), its My version sheet open.
  if (want("phone")) {
    const link = (await readFile(`${OUT}/phone-link-video.txt`, "utf8")).trim();
    if (!link) throw new Error("run the routine phase first: it writes phone-link.txt");
    for (const [name, w, h] of [["phone", 390, 844]]) { // an iPhone-sized page, drawn at 3×
      const t = await newTab("about:blank");
      const p = await attach((x) => x.id === t.id);
      await p.send("Page.enable");
      await p.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 3, mobile: true, screenOrientation: w > h ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
      await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await p.send("Page.navigate", { url: link });
      await sleep(7000);
      // My version: the sheet with what it changes.
      const b = await p.ev(`(() => { const e = [...document.querySelectorAll("button")].find(e => e.getClientRects().length && /My version/.test(e.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (b) {
        await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b[0], y: b[1] }] }); await sleep(60);
        await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(1500);
        await still(p, name, { x: 0, y: 0, width: w, height: h });
      }
      p.close(); await closeTab(t.id);
    }
  }
}

if (["open", "hero", "drag", "menu", "save", "settings", "schedule", "reopen"].some(want)) await cardPhases();
if (PHASES.has("open")) process.exit(0);
if (["week", "library", "routine", "calendar", "phone"].some(want)) await weekPhases();
process.exit(0);
