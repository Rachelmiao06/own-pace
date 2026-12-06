/* global process, Buffer, console, fetch, WebSocket, URL */
// walk-journeys.mjs <id…> — whole-journey traces (2026-12-06): YouTube card → Save for later / Add to my week → My Week
// and Library → routine → Add to calendar → Open on phone. Rows in journeys.json; plan in
// docs/evals/2026-12-06-overnight/PLAN.md. Writes traces/<id>.json and shots/<id>-NN.jpg there.
//
// Needs headless Chrome from start.sh (muted, own profile). Env: CDP_PORT (pick a free one), EXT_ID.
// Silent: Chrome runs with --mute-audio and every <video> is muted again at every step.
// Money: the FlowQ cut server (Gemini, Rachel's key) is reached only for the videos in journeys.json `geminiVideos`
// (at most 5 in the run; a second cut of the same video is a cache hit on the server). Every other server request is
// answered 503 here, which is what a person sees while the server is down or capped. Each answer's x-flowq-cache
// header (hit / miss) is written to the trace. No key is ever read, printed or stored by this script.
// Google, Apple and Outlook are never opened: chrome.tabs.create on My Week is replaced by a recorder, downloads go
// to a scratch folder and only their names are kept.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { attach, newTab, closeTab, sleep } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "..", "docs", "evals", "2026-12-06-overnight", "traces");
const PORT = Number(process.env.CDP_PORT ?? 9371);
const EXT = process.env.EXT_ID;
const { tuples, geminiVideos } = JSON.parse(await readFile(join(HERE, "journeys.json"), "utf8"));
// Cuts of the three seeded videos, captured from this build on 2026-12-06 (two from the server, one quick cut), so a
// "returning" person's Library holds videos that were really cut.
const CUTS = JSON.parse(await readFile(join(HERE, "fixtures", "cuts-2026-12-06.json"), "utf8"));
if (!EXT) throw new Error("set EXT_ID");
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
const list = async () => (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();

// ---------- dates (the week starts on Monday) ----------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayIso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const short = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };

// ---------- the seeded week for "existing" data ----------
const src = (id, title, secs, channel) => ({ videoId: id, title, channel, durationSeconds: secs, thumbnailUrl: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, cutStatus: "cut", addedAt: "2026-12-01T10:00:00Z" });
const SEED = {
  Ef6LwAaB3_E: src("Ef6LwAaB3_E", "7 MIN MORNING STRETCH", 420, "MadFit"),
  vNyJuQuuMC8: src("vNyJuQuuMC8", "20-Minute Yoga For Beginners | Start Yoga Here...", 1301, "Yoga With Adriene"),
  inL_zRXWpkk: src("inL-zRXWpkk", "16 MIN TOTAL BODY PILATES", 960, "blogilates"),
};
function seededWeek() {
  const sources = { Ef6LwAaB3_E: SEED.Ef6LwAaB3_E, vNyJuQuuMC8: SEED.vNyJuQuuMC8, "inL-zRXWpkk": SEED.inL_zRXWpkk };
  const s = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-02T10:00:00Z" });
  return {
    format: 1, sources, unscheduled: ["Ef6LwAaB3_E", "vNyJuQuuMC8", "inL-zRXWpkk"], playlists: {}, goals: {},
    sessions: { r1: s("r1", "Sunday reset", ["Ef6LwAaB3_E", "vNyJuQuuMC8"]), v1: s("v1", "16 MIN TOTAL BODY PILATES", ["inL-zRXWpkk"]) },
    occurrences: [{ id: "o1", sessionId: "r1", date: dayIso(0), startTime: "08:00" }, { id: "o2", sessionId: "v1", date: dayIso(2) }, { id: "o3", sessionId: "v1", date: dayIso(-3) }],
  };
}

// ---------- the money guard: one browser-level connection that sees every page's requests to the cut server ----------
const budgetFile = join(OUT, "..", "gemini-budget.json");
const budget = JSON.parse(await readFile(budgetFile, "utf8").catch(() => '{"videos":[],"answers":[]}'));
const guardLog = [];
async function startGuard() {
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  const ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });
  let id = 0;
  const send = (method, params = {}, sessionId) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); };
  const allowed = new Set(geminiVideos);
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.method === "Target.attachedToTarget") {
      const s = m.params.sessionId;
      if (m.params.targetInfo.type === "page") send("Fetch.enable", { patterns: [{ urlPattern: "*flowq-server.vercel.app*", requestStage: "Request" }, { urlPattern: "*flowq-server.vercel.app*", requestStage: "Response" }] }, s);
      send("Runtime.runIfWaitingForDebugger", {}, s);
    }
    if (m.method === "Fetch.requestPaused") {
      const p = m.params; const s = m.sessionId;
      if (p.request.method === "OPTIONS") return send("Fetch.continueRequest", { requestId: p.requestId }, s);
      if (p.responseStatusCode !== undefined) {
        const cache = (p.responseHeaders ?? []).find((h) => h.name.toLowerCase() === "x-flowq-cache")?.value ?? null;
        guardLog.push({ at: Date.now(), video: p.__video ?? null, status: p.responseStatusCode, cache });
        budget.answers.push({ when: new Date().toISOString(), status: p.responseStatusCode, cache });
        return send("Fetch.continueRequest", { requestId: p.requestId }, s);
      }
      const body = p.request.postData ?? "";
      const video = body.match(/(?:watch\?v=|youtu\.be\/)([\w-]{11})/)?.[1] ?? null;
      const ok = video && allowed.has(video) && (budget.videos.includes(video) || budget.videos.length < 5);
      if (ok) {
        if (!budget.videos.includes(video)) budget.videos.push(video);
        guardLog.push({ at: Date.now(), video, sent: true });
        return send("Fetch.continueRequest", { requestId: p.requestId }, s);
      }
      guardLog.push({ at: Date.now(), video, stubbed: true });
      send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 503, responseHeaders: [{ name: "content-type", value: "application/json" }, { name: "access-control-allow-origin", value: "*" }], body: Buffer.from('{"error":"not set up"}').toString("base64") }, s);
    }
  });
  send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  for (const t of await list()) if (t.type === "page") send("Target.attachToTarget", { targetId: t.id, flatten: true });
  await sleep(300);
  return ws;
}

// ---------- one journey ----------
async function runJourney(T) {
  const dir = OUT;
  const trace = { tuple: T, build: process.env.BUILD ?? "", startedAt: new Date().toISOString(), steps: [], notes: [], errors: [], console: [], ads: [], server: [] };
  const t0 = Date.now();
  let stepNo = 0, shotNo = 0;
  const log = (...a) => console.error(`[${T.id} ${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);
  const note = (s) => { trace.notes.push(s); log("note:", s); };
  const touch = T.device === "touch";
  const dbl = T.behaviour === "double";
  const g0 = guardLog.length;
  let tabs = [];
  let cur = null; // { y, t, kind: "yt" | "week" }

  const metrics = () => T.device === "900" ? { width: 900, height: 760, deviceScaleFactor: 1, mobile: false }
    : T.device === "zoom150" ? { width: 1024, height: 576, deviceScaleFactor: 1.5, mobile: false }
    : T.device === "touch" ? { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }
    : { width: 1536, height: 864, deviceScaleFactor: 1, mobile: false };

  async function prepare(y) {
    await y.send("Page.enable");
    await y.send("Emulation.setDeviceMetricsOverride", metrics());
    if (touch) {
      await y.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await y.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }, { name: "any-hover", value: "none" }] });
    }
    await y.send("Log.enable").catch(() => {});
    y.on((m) => {
      const at = +((Date.now() - t0) / 1000).toFixed(1);
      if (m.method === "Runtime.consoleAPICalled") {
        const text = m.params.args.map((a) => a.value ?? a.description ?? "").join(" ");
        if (/\[unrush\]|\[FlowQ\]|\[fitq\]|moves:/i.test(text)) trace.console.push({ at, text: text.slice(0, 300) });
        if (m.params.type === "error" && /chrome-extension:\/\//.test(JSON.stringify(m.params.stackTrace ?? ""))) trace.errors.push({ at, text: text.slice(0, 300) });
      }
      if (m.method === "Runtime.exceptionThrown") {
        const d = m.params.exceptionDetails; const where = d.url ?? d.stackTrace?.callFrames?.[0]?.url ?? "";
        if (where.startsWith("chrome-extension://")) trace.errors.push({ at, text: (d.exception?.description ?? d.text ?? "").slice(0, 300) });
      }
    });
  }
  async function openTab(url, kind) {
    const t = await newTab("about:blank");
    const y = await attach((x) => x.id === t.id);
    await prepare(y);
    await y.send("Page.navigate", { url });
    await y.send("Page.bringToFront");
    tabs.push(t.id);
    cur = { y, t, kind };
    return cur;
  }
  async function adopt(t, kind) {
    const y = await attach((x) => x.id === t.id);
    await prepare(y);
    tabs.push(t.id);
    cur = { y, t, kind };
    return cur;
  }
  // Esc as a real key. (lib.mjs's key() sends rawKeyDown with a native key code; after that headless Chrome stops
  // acknowledging mouse moves for 5 s each, so it is not used here.)
  const esc = async () => { await cur.y.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await cur.y.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); };
  const mute = (y = cur.y) => y.ev(`(() => { document.querySelectorAll("video").forEach((v) => (v.muted = true)); return true; })()`).catch(() => {});

  // What a person can read: the card (YouTube) or the page (My Week), plus the video's state.
  const READ_CARD = `(() => { const r = ${R}; const v = document.querySelector("#movie_player video");
    const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const w = r?.querySelector(".wrap"); const card = r?.querySelector(".card");
    const box = card && vis(card) ? card.getBoundingClientRect() : null; const pl = document.querySelector("#movie_player")?.getBoundingClientRect();
    const over = box && pl && pl.width ? Math.max(0, Math.min(box.right, pl.right) - Math.max(box.left, pl.left)) * Math.max(0, Math.min(box.bottom, pl.bottom) - Math.max(box.top, pl.top)) / (pl.width * pl.height) : null;
    const rows = r ? [...r.querySelectorAll("li.erow")].filter(vis).map((li) => [li.querySelector(".row-name")?.textContent?.trim(), li.querySelector(".row-time")?.textContent?.trim(), [...li.querySelectorAll(".tag")].map((t) => t.textContent.trim()).join(",") || "", li.querySelector(".speed-chip, .speed-value")?.textContent?.trim() || "", li.className.match(/is-(removed|skipped|copy)/)?.[0] || ""].filter(Boolean).join(" | ")) : [];
    return { shown: !!w && !w.hidden && vis(card), text: w && !w.hidden ? w.innerText.replace(/\\s+/g, " ").slice(0, 700) : null, move: r?.querySelector(".move-name")?.textContent?.trim(), rows: rows.length, firstRows: rows.slice(0, 8),
      controls: r ? [...r.querySelectorAll("button,[role=switch]")].filter(vis).map((b) => (b.getAttribute("aria-label") || b.textContent.trim()).slice(0, 40)).slice(0, 25) : [],
      cardBox: box ? [Math.round(box.left), Math.round(box.top), Math.round(box.right), Math.round(box.bottom)] : null, overPlayer: over === null ? null : +over.toFixed(3), viewport: [innerWidth, innerHeight],
      v: v ? { t: +v.currentTime.toFixed(1), paused: v.paused, rate: v.playbackRate, muted: v.muted, mirrored: /scaleX\\(-1\\)|matrix\\(-1/.test(getComputedStyle(v).transform + " " + getComputedStyle(v.parentElement).transform), ad: !!document.querySelector("#movie_player.ad-showing"), ytError: !!document.querySelector(".ytp-error")?.getClientRects().length } : null }; })()`;
  const READ_PAGE = `(() => { const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const dialogs = [...document.querySelectorAll("dialog[open], [role=dialog], [role=menu], .mw-menu, .wk-menu")].filter(vis).map((d) => d.innerText.replace(/\\s+/g, " ").slice(0, 400));
    const toast = [...document.querySelectorAll("[role=status], .toast, .mw-toast, .wk-toast")].filter(vis).map((e) => e.textContent.trim()).filter(Boolean).join(" | ");
    return { url: location.href.replace(/^chrome-extension:\\/\\/[a-z]+/, ""), text: document.body.innerText.replace(/\\s+/g, " ").slice(0, 700), dialogs, toast, sideScroll: document.documentElement.scrollWidth > innerWidth + 1, viewport: [innerWidth, innerHeight],
      lit: document.getAnimations().filter((a) => a.animationName && !/spin|blink|dots/.test(a.animationName)).map((a) => a.animationName + ": " + (a.effect?.target?.textContent ?? "").trim().replace(/\\s+/g, " ").slice(0, 60)).slice(0, 6) }; })()`;
  const read = async () => { if (!cur) return null; return (cur.kind === "yt" ? cur.y.ev(READ_CARD) : cur.y.ev(READ_PAGE)).catch((e) => ({ readError: String(e).slice(0, 100) })); };

  async function step(action, expected, fn, { shot = true } = {}) {
    const n = ++stepNo; const s0 = Date.now(); const e0 = trace.errors.length;
    let observed, ok, error, extra = {};
    if (cur) await mute();
    if (cur && process.env.DEBUG_MOVE) { const a = Date.now(); await cur.y.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 3, y: 300 }); log("probe move ms", Date.now() - a); }
    try { const r = (await fn()) ?? {}; observed = r.observed; ok = r.ok ?? null; extra = r.extra ?? {}; } catch (e) { error = String(e?.message ?? e).slice(0, 300); ok = false; }
    if (cur) await mute();
    const entry = { n, at: +((s0 - t0) / 1000).toFixed(1), ms: Date.now() - s0, action, expected, observed, ok, error, ...extra, reads: cur ? await read() : null, consoleErrors: trace.errors.slice(e0) };
    if (process.env.DEBUG_CARD && cur?.kind === "yt") log("card before shot", JSON.stringify(await cur.y.ev(`(() => { const r = ${R}; const w = r?.querySelector(".wrap"); const c = r?.querySelector(".card"); const b = c?.getBoundingClientRect(); return { hidden: w?.hidden, cls: c?.className, b: b && [b.x | 0, b.y | 0, b.width | 0, b.height | 0], parent: document.getElementById("own-pace-panel")?.parentElement?.id, sy: scrollY }; })()`)));
    if (shot && cur) { const f = `shots/${T.id}-${String(++shotNo).padStart(2, "0")}.jpg`; await cur.y.shot(join(dir, f), null, 900).then(() => (entry.shot = f)).catch(() => {}); }
    if (process.env.DEBUG_CARD && cur?.kind === "yt") log("card after shot", JSON.stringify(await cur.y.ev(`(() => { const r = ${R}; const w = r?.querySelector(".wrap"); const c = r?.querySelector(".card"); const b = c?.getBoundingClientRect(); return { hidden: w?.hidden, cls: c?.className, b: b && [b.x | 0, b.y | 0, b.width | 0, b.height | 0], sy: scrollY }; })()`)));
    trace.steps.push(entry);
    log(n, action, ok === true ? "ok" : ok === false ? "FAIL" : "judge", error ?? JSON.stringify(observed)?.slice(0, 200));
    return entry;
  }
  const waitFor = async (fn, ms, every = 300) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn().catch(() => null); if (v) return v; await sleep(every); } return null; };

  // ---- pressing things like a person: scroll into view, real mouse (or touch) at the element's centre ----
  const FIND = (scope, rx, sel, nth) => `(() => { const root = ${scope === "panel" ? R : "document"}; if (!root) return null;
    const vis = (e) => { const b = e.getClientRects(); return b.length > 0 && b[0].width > 0 && getComputedStyle(e).visibility !== "hidden"; };
    const rx = new RegExp(${JSON.stringify(rx)}, "i");
    const all = [...root.querySelectorAll(${JSON.stringify(sel)})].filter(vis).filter((e) => rx.test(e.getAttribute("aria-label") || "") || rx.test(e.textContent.replace(/\\s+/g, " ").trim()));
    return all[${nth}] ?? null; })()`;
  async function press(scope, rx, { sel = "button,[role=switch],[role=button],[role=menuitem],[role=option],a,label,summary,li.erow .erow-main", nth = 0, double = false, label = rx } = {}) {
    const y = cur.y; const js = FIND(scope, rx, sel, nth);
    if (scope === "panel" && !(await y.ev(`!!${js}`)) && (await y.ev(`!!${R}?.querySelector(".card.is-collapsed")`))) {
      const h = await y.ev(`(() => { const x = ${R}.querySelector(".head-text, .head").getBoundingClientRect(); return { x: x.x + x.width / 2, y: x.y + x.height / 2 }; })()`);
      await y.click(h.x, h.y); await sleep(600);
      note(`${label}: the card had folded itself over the video; opened it by its header first`);
    }
    const b = await y.ev(`(() => { const e = ${js}; if (!e) return null; e.scrollIntoView({ block: "nearest", inline: "nearest" }); const x = e.getBoundingClientRect(); const cx = x.x + x.width / 2, cy = x.y + x.height / 2; const root = ${scope === "panel" ? R : "document"}; const hit = root.elementFromPoint(cx, cy); return { x: cx, y: cy, hit: !!hit && (hit === e || e.contains(hit)), disabled: !!e.disabled, name: (e.getAttribute("aria-label") || e.textContent.trim()).slice(0, 60) }; })()`);
    if (!b) throw new Error(`not on screen: ${label}`);
    if (!b.hit) {
      await y.ev(`(() => { const e = ${js}; e.click(); return true; })()`);
      note(`${label}: covered at its spot, pressed with element.click()`);
      return { ...b, how: "element.click" };
    }
    if (touch) {
      const tap = async () => { await y.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x, y: b.y }] }); await sleep(50); await y.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
      await tap(); if (double) { await sleep(120); await tap(); }
    } else if (double) {
      await y.move(b.x, b.y); await sleep(60);
      for (const c of [1, 2]) { await y.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: c }); await sleep(30); await y.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: c }); await sleep(60); }
    } else await y.click(b.x, b.y);
    return { ...b, how: touch ? (double ? "double tap" : "tap") : double ? "double-click" : "mouse" };
  }
  const has = (scope, rx, sel = "button,[role=switch],[role=button],[role=menuitem],a,label") => cur.y.ev(`!!${FIND(scope, rx, sel, 0)}`).catch(() => false);
  const controlsDoc = () => cur.y.ev(`[...document.querySelectorAll("button,[role=menuitem],select,input")].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").map((e) => (e.getAttribute("aria-label") || e.textContent.trim() || e.type).slice(0, 50) + (e.disabled ? " (off)" : ""))`);

  // ---- YouTube: ads, errors ----
  async function settle(label, maxS = 150) {
    const s0 = Date.now(); let wasAd = false, quiet = 0, n = 0;
    while ((Date.now() - s0) / 1000 < maxS) {
      await mute();
      const ad = await cur.y.ev(`!!document.querySelector("#movie_player.ad-showing")`).catch(() => false);
      if (ad && !wasAd) { n++; trace.ads.push({ where: label, at: +((Date.now() - t0) / 1000).toFixed(1) }); }
      if (ad) {
        quiet = 0;
        const b = await cur.y.ev(`(() => { const b = [...document.querySelectorAll(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button")].find((b) => b.getClientRects().length && getComputedStyle(b).opacity !== "0"); if (!b) return null; const x = b.getBoundingClientRect(); return { x: x.x + x.width / 2, y: x.y + x.height / 2 }; })()`).catch(() => null);
        if (b) await cur.y.click(b.x, b.y);
      } else if (++quiet >= 5) break;
      wasAd = ad; await sleep(500);
    }
    return { ads: n, seconds: Math.round((Date.now() - s0) / 1000) };
  }
  async function ytErrorReload() {
    const err = await cur.y.ev(`!!document.querySelector(".ytp-error")?.getClientRects().length`).catch(() => false);
    if (!err) return false;
    note("YouTube's own player showed \"Something went wrong\" (headless, signed out); reloaded the page once");
    await cur.y.send("Page.reload"); await sleep(5000); await settle("after reload");
    return true;
  }
  const cutOf = async (id) => {
    const k = "ownPace.cut." + id;
    const raw = await cur.y.xev(`chrome.storage.local.get(${JSON.stringify(k)}).then((s) => JSON.stringify(s[${JSON.stringify(k)}] ?? null))`).catch(() => "null");
    const c = JSON.parse(raw);
    return c && { source: c.source, partial: c.partial, n: c.moves.length, talk: c.moves.filter((m) => m.kind === "talk").length, moves: c.moves.map((m) => ({ name: m.name, start: +m.start.toFixed(1), end: +m.end.toFixed(1), kind: m.kind })) };
  };
  // every request to the cut server sent for this journey has its answer (or was stubbed), and 2 s passed
  async function serverSettled(ms = 90000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const mine = guardLog.slice(g0); const sent = mine.filter((x) => x.sent).length; const answered = mine.filter((x) => x.status !== undefined).length;
      if (sent === answered) { await sleep(2000); const again = guardLog.slice(g0); if (again.filter((x) => x.sent).length === sent) return { sent, answered, stubbed: mine.filter((x) => x.stubbed).length }; } else await sleep(500);
    }
    note("cut server: still waiting for answers after " + ms / 1000 + " s");
    return null;
  }
  const vid = () => cur.y.ev(`new URL(location.href).searchParams.get("v")`);

  // ---- My Week tab helpers ----
  async function weekTab(url = `chrome-extension://${EXT}/week.html`) {
    await openTab(url, "week");
    await sleep(1500);
    await recorder();
  }
  const recorder = () => cur.y.ev(`(() => { window.__urls = window.__urls || []; if (!window.__rec) { window.__rec = true; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; } return true; })()`).catch(() => {});
  async function findNewTab(match, before, ms = 12000) { return waitFor(async () => (await list()).find((x) => x.type === "page" && x.url.includes(match) && !before.includes(x.id)), ms, 400); }

  async function seed(data) {
    const t = await newTab(`chrome-extension://${EXT}/options.html`);
    await sleep(900);
    const y = await attach((x) => x.id === t.id);
    await y.ev(`chrome.storage.local.clear().then(() => ${data === "existing" ? `chrome.storage.local.set({ "unrush.week": ${JSON.stringify(seededWeek())}, ...${JSON.stringify(CUTS)} })` : "true"}).then(() => true)`);
    await y.ev(`localStorage.clear(); true`).catch(() => {});
    y.close(); await closeTab(t.id);
  }

  // ---------------- the blocks ----------------
  const B = {};
  let videoNo = 0;
  B.openVideo = async (which = T.video) => {
    videoNo++;
    await openTab(`https://www.youtube.com/watch?v=${which}`, "yt");
    await step(`Open youtube.com/watch?v=${which}`, T.experience === "first-timer" && videoNo === 1
      ? "The video page loads. A first-timer can tell how to start FlowQ (some sign of it on or near the video)."
      : "The video page loads (ads waited out, Skip pressed when shown).", async () => {
      await waitFor(() => cur.y.ev(`!!document.querySelector("#movie_player video")`), 25000);
      await cur.y.ev(`localStorage.setItem("flowq.debug", "1"); localStorage.setItem("fitq.debug", "1")`).catch(() => {});
      const ads = await settle("open");
      await ytErrorReload();
      await waitFor(() => cur.y.ev(`!!${R}`), 8000);
      const c = await read();
      return { observed: { ads, flowqVisibleOnPage: c.shown, hint: "FlowQ shows nothing on the page while off; it starts from the toolbar icon" }, ok: T.experience === "first-timer" && videoNo === 1 ? null : true };
    });
  };
  B.openVideo2 = () => B.openVideo(T.video2);
  B.icon = async () => {
    let first = null;
    await step("Click the FlowQ icon in Chrome's toolbar", "The card opens beside the video: \"Reading the video\", then the moves within a few seconds; it stops at Ready (\"Ready · the video waits for Start\").", async () => {
      // chrome.action.openPopup() from an extension page is the toolbar click: the popup sends {open: true} to the tab
      // and closes itself.
      let opened = "already on";
      if ((await read()).shown) note("FlowQ came on by itself (a saved version); the icon was not clicked, since a click would hide the card");
      else {
        const o = await newTab(`chrome-extension://${EXT}/options.html`);
        await sleep(700);
        await cur.y.send("Page.bringToFront");
        const w = await attach((x) => x.id === o.id);
        opened = await w.ev(`chrome.action.openPopup().then(() => true, (e) => String(e))`).catch((e) => String(e));
        w.close(); await closeTab(o.id); await cur.y.send("Page.bringToFront");
      }
      const s0 = Date.now();
      const shown = await waitFor(async () => (await read()).shown, 6000, 200);
      const msShown = shown ? Date.now() - s0 : null;
      first = await waitFor(async () => { const c = await read(); return c.rows > 0 || /no moves|couldn't|can't|limit|no captions/i.test(c.text ?? "") ? c : null; }, 60000, 300);
      const msMoves = first ? Date.now() - s0 : null;
      if (T.behaviour === "leave") return { observed: { opened, msShown, msMovesOrMessage: msMoves }, ok: !!shown };
      const ready = await waitFor(async () => { const c = await read(); return /Ready · the video waits for Start/.test(c.text ?? "") ? c : null; }, 30000, 300);
      const msReady = ready ? Date.now() - s0 : null;
      // let a server cut that is still under way land (or not) before the list is read
      await waitFor(async () => { const c = await read(); return /Cutting|Refining|Reading the video/.test(c.text ?? "") ? null : c; }, 45000, 500);
      const srv = await serverSettled();
      await ytErrorReload();
      const c = await read();
      return { observed: { opened, msShown, msMovesOrMessage: msMoves, msReady, rowsAtReady: ready?.rows, server: srv, msSettled: Date.now() - s0, rows: c.rows, notice: /Better moves are ready|Gemini found/.test(c.text ?? "") ? c.text.match(/(Better moves are ready[^.]*|Gemini found[^·]*)/)?.[0] : undefined, paused: c.v?.paused, text: c.text?.slice(0, 160) }, ok: !!shown && !!ready && c.rows > 0 };
    });
  };
  B.leaveMidCut = async () => {
    await step("Leave while it is still cutting: close the tab, open the same video again, click the icon", "Coming back shows the moves (or a clear message) without starting over from nothing.", async () => {
      const id = await vid();
      const was = await read();
      cur.y.close(); await closeTab(cur.t.id); tabs = tabs.filter((x) => x !== cur.t.id);
      await sleep(1500);
      await openTab(`https://www.youtube.com/watch?v=${id}`, "yt");
      await waitFor(() => cur.y.ev(`!!document.querySelector("#movie_player video")`), 25000);
      await settle("reopen");
      await waitFor(() => cur.y.ev(`!!${R}`), 8000);
      const autoOn = await waitFor(async () => (await read()).shown, 4000, 300);
      if (!autoOn) {
        const o = await newTab(`chrome-extension://${EXT}/options.html`); await sleep(700); await cur.y.send("Page.bringToFront");
        const w = await attach((x) => x.id === o.id); await w.ev(`chrome.action.openPopup().then(() => true, (e) => String(e))`).catch(() => {}); w.close(); await closeTab(o.id); await cur.y.send("Page.bringToFront");
      }
      const s0 = Date.now();
      const c = await waitFor(async () => { const c = await read(); return c.rows > 0 || /no moves|couldn't|can't|limit/i.test(c.text ?? "") ? c : null; }, 60000, 300);
      const ready = await waitFor(async () => { const c = await read(); return /Ready · the video waits for Start/.test(c.text ?? "") ? c : null; }, 30000, 300);
      await waitFor(async () => { const c = await read(); return /Cutting|Refining|Reading the video/.test(c.text ?? "") ? null : c; }, 45000, 500);
      return { observed: { before: was.text?.slice(0, 120), cameBackOnByItself: !!autoOn, msMoves: c ? Date.now() - s0 : null, rows: c?.rows, ready: !!ready }, ok: !!c && c.rows > 0 && !!ready };
    });
  };
  let cut = null;
  B.readCut = async () => {
    await step("Read the list of moves (and what the card says about where it came from)", "One row per move, named after the move; talk tagged Intro / Talk / Outro; nothing much longer than its neighbours.", async () => {
      cut = await cutOf(await vid());
      const c = await read();
      if (!cut) return { observed: { cardSays: c.text?.slice(0, 300) }, ok: false };
      const lens = cut.moves.map((m) => m.end - m.start).sort((a, b) => a - b);
      const median = lens[Math.floor(lens.length / 2)] ?? 0;
      return { observed: { source: cut.source, partial: cut.partial, parts: cut.n, talk: cut.talk, longestS: Math.round(lens.at(-1) ?? 0), medianS: Math.round(median), names: cut.moves.map((m) => m.name + (m.kind === "talk" ? " (talk)" : "")).slice(0, 40) }, ok: null };
    }, { shot: false });
  };
  B.start = async () => {
    await step("Press Start", "The video plays from the first move; the card shows the move's name and its time left.", async () => {
      const how = await press("panel", "^Start", { double: dbl });
      await sleep(2500);
      const c = await read();
      return { observed: { how, move: c.move, v: c.v, text: c.text?.slice(0, 200) }, ok: c.v?.paused === false && /\d+:\d\d\s*left|Move \d+ of \d+/.test(c.text ?? "") };
    });
  };
  B.coverWhilePlaying = async () => {
    await step(`Window ${T.device}: a move is playing; can she see the teacher?`, "The card covers at most a thin strip of the player (under 8%).", async () => {
      const c = await read();
      return { observed: { cardBox: c.cardBox, overPlayer: c.overPlayer, viewport: c.viewport }, ok: c.overPlayer !== null && c.overPlayer < 0.08 };
    });
  };
  // Seeks to 4 s before the end of the first move (not talk) at or after the playhead and watches whether it stops.
  async function runToEnd(label, expected) {
    let res = null;
    await step(label, expected, async () => {
      const c0 = await read();
      cut = (await cutOf(await vid())) ?? cut;
      const t = c0.v?.t ?? 0;
      const i0 = cut?.moves?.findIndex((x) => x.start <= t + 0.5 && x.end > t + 0.5) ?? -1;
      const m = cut?.moves?.slice(Math.max(0, i0)).find((x, j) => x.kind !== "talk" && (j > 0 || x.end - t > 6)) ?? null;
      if (!m) return { observed: { t, move: c0.move, note: "no move under the playhead" }, ok: false };
      if (cut.moves[i0] !== m) { await cur.y.ev(`document.querySelector("#movie_player video").currentTime = ${m.start + 1}`); await sleep(1500); }
      await cur.y.ev(`(() => { const v = document.querySelector("#movie_player video"); v.currentTime = ${Math.max(m.start, m.end - 4)}; if (v.paused) v.play(); return true; })()`);
      note(`${label}: seeked to 4 s before "${m.name}" ends (${m.end} s) instead of waiting it out`);
      const samples = [];
      const stopped = await waitFor(async () => { const c = await read(); samples.push(c.v?.t); return c.v?.paused ? c : null; }, 12000, 500);
      const c = await read();
      res = { m, stopped: !!stopped && Math.abs((stopped.v?.t ?? 0) - m.end) < 2.5 };
      return { observed: { move: m.name, end: m.end, stoppedAt: stopped?.v?.t ?? null, samples: samples.slice(-6), text: c.text?.slice(0, 220) }, ok: res.stopped && /Next|Waiting for you/.test(c.text ?? "") };
    });
    return res;
  }
  B.pauseAfterMove = async () => {
    let r = await runToEnd("Let a move run to its end (settings as they come)", "She came for \"the video waits for me\": at the end of the move the video stops and asks for Next.");
    if (r && !r.stopped) {
      await step("Look for a way to make it wait: open the gear, switch on \"Pause after each move\", Back", "The switch is in the gear with a one-line explanation; it turns on.", async () => {
        await press("panel", "^Playback settings");
        await sleep(600);
        const before = await cur.y.ev(`[...${R}.querySelectorAll("[role=switch]")].find((e) => /Pause after each move/.test(e.getAttribute("aria-label") || ""))?.getAttribute("aria-checked")`);
        await press("panel", "^Pause after each move", { sel: "[role=switch],label,button" });
        await sleep(500);
        const after = await cur.y.ev(`[...${R}.querySelectorAll("[role=switch]")].find((e) => /Pause after each move/.test(e.getAttribute("aria-label") || ""))?.getAttribute("aria-checked")`);
        await press("panel", "^Back to the (moves|workout)|^Back$");
        await sleep(500);
        return { observed: { before, after }, ok: after === "true" };
      });
      r = await runToEnd("Let the next move run to its end, Pause after each move on", "The video stops at the end of the move; the card shows Next.");
    }
    await step("Press Next", "The next move plays from its start.", async () => {
      const how = await press("panel", "^Next", { double: dbl, sel: "button" });
      await sleep(2500);
      const c = await read();
      return { observed: { how, move: c.move, v: c.v, text: c.text?.slice(0, 160) }, ok: c.v?.paused === false && (!r?.m || (c.v?.t ?? 0) >= r.m.end - 1.5) };
    });
  };
  B.skipTalk = async () => {
    await step("Click \"Skip the talking\" above the list", "Intro, chat and outro rows turn struck; the chip says the talking is skipped.", async () => {
      const how = await press("panel", "Skip the (intro|talking)", { double: dbl });
      await sleep(800);
      let c = await read();
      const first = /Talking skipped|talking is skipped/i.test(c.controls.join("|") + c.text);
      if (!first && dbl) { note("Skip the talking: the double press switched it on and off again; pressed once more"); await press("panel", "Skip the (intro|talking)"); await sleep(800); c = await read(); }
      return { observed: { how, onAfterFirstTry: first, chip: c.controls.filter((x) => /talk/i.test(x)), rows: c.firstRows }, ok: first };
    });
  };
  B.settingsLook = async () => {
    await step("Open the gear (Playback settings) and read it", "A settings view with plain words; \"Pause after each move\" and \"Mirror video\" each say in one line what they do; Back returns to the moves.", async () => {
      await press("panel", "^Playback settings");
      await sleep(700);
      const txt = await cur.y.ev(`${R}.querySelector(".settings-view, .settings")?.innerText.replace(/\\s+/g, " ").slice(0, 600)`);
      const sw = await cur.y.ev(`[...${R}.querySelectorAll(".settings [role=switch], .settings-view [role=switch]")].filter((e) => e.getClientRects().length).map((e) => e.getAttribute("aria-label") + "=" + e.getAttribute("aria-checked"))`);
      return { observed: { text: txt, switches: sw }, ok: /Pause after each move/.test(txt ?? "") && /waits until you press Next/.test(txt ?? "") && /Mirror video/.test(txt ?? "") };
    });
    await step("Press Back", "The card is back on the moves, still playing where it was.", async () => {
      await press("panel", "^Back to the (moves|workout)|^Back$");
      await sleep(600);
      const c = await read();
      return { observed: { text: c.text?.slice(0, 120), rows: c.rows }, ok: c.rows > 0 && !/Playback settings Back/.test(c.text ?? "") };
    });
  };
  B.settingsMirror = async () => {
    await step("Open the gear and switch on \"Mirror video\"", "The video flips left to right; the card says Mirrored.", async () => {
      await press("panel", "^Playback settings");
      await sleep(700);
      const hint = await cur.y.ev(`${R}.querySelector(".settings-view, .settings")?.innerText.replace(/\\s+/g, " ").slice(0, 500)`);
      await press("panel", "^Mirror video", { sel: "[role=switch],label,button" });
      await sleep(700);
      const c = await read();
      return { observed: { settingsText: hint, mirrored: c.v?.mirrored, controls: c.controls.filter((x) => /Mirror/.test(x)) }, ok: !!c.v?.mirrored };
    });
    await step("Press Back to the moves", "The moves are back; a Mirrored tag shows on the card.", async () => {
      await press("panel", "^Back to the (moves|workout)|^Back$");
      await sleep(600);
      const c = await read();
      return { observed: { text: c.text?.slice(0, 160) }, ok: c.rows > 0 && /Mirrored/.test(c.text ?? "") };
    });
  };
  const recovered = [];
  B.editMoves = async () => {
    let names = [];
    await step("Click Edit moves", "The list turns editable: a handle to drag, and per row a way to speed, duplicate or skip.", async () => {
      const how = await press("panel", "^Edit moves", { double: dbl });
      await sleep(900);
      let retried = false;
      if (await has("panel", "^Edit moves")) { retried = true; note("Edit moves: after the double press the list was not editable (it opened and closed); pressed once more, as a person would"); await press("panel", "^Edit moves"); await sleep(900); }
      const c = await read();
      names = await cur.y.ev(`[...${R}.querySelectorAll("li.erow .row-name")].map((e) => e.textContent.trim())`);
      const grips = await cur.y.ev(`[...${R}.querySelectorAll("li.erow .grip")].filter((e) => e.getClientRects().length).length`);
      const rowMenus = await cur.y.ev(`[...${R}.querySelectorAll("li.erow .row-more")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0"; }).length`);
      return { observed: { how: how.how, editableAfterFirstTry: !retried, rowMenusVisible: rowMenus, grips, controls: c.controls.slice(0, 14), rows: c.firstRows }, ok: !retried && (await has("panel", "^Done editing")) };
    });
    const k = Math.min(2, Math.max(0, names.length - 3));
    await step(`Try to rename row ${k + 1} ("${names[k]}") to a pose name`, "Some way to rename a move (double-click the name, or an item in its menu).", async () => {
      const b = await cur.y.ev(`(() => { const r = ${R}; const e = r.querySelectorAll("li.erow .row-name")[${k}]; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const x = e.getBoundingClientRect(); const cx = x.x + x.width / 2, cy = x.y + x.height / 2; const hit = r.elementFromPoint(cx, cy); return { x: cx, y: cy, hit: !!hit && (hit === e || e.contains(hit) || hit.contains(e)) }; })()`);
      if (b && !b.hit) note("rename: the row's name is not reachable at its spot (the edit list shows too few rows); no double-click");
      if (b?.hit) { await cur.y.move(b.x, b.y); for (const c of [1, 2]) { await cur.y.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: c }); await cur.y.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: c }); } }
      await sleep(600);
      const lost = await cur.y.ev(`(() => { const w = ${R}?.querySelector(".wrap"); return !w || w.hidden; })()`).catch(() => true);
      const urlAfter = await cur.y.ev(`location.href`).catch(() => null);
      if (lost) {
        // the double-click went through to YouTube: recover the way a person would, Back to the video, card on again
        note(`rename: after the double-click the card was gone (page now ${urlAfter}); went back, switched FlowQ on, Edit moves again`);
        recovered.push(urlAfter);
        await cur.y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${T.video}` }); await sleep(4000); await settle("back"); await waitFor(() => cur.y.ev(`!!${R}`), 8000);
        if (!(await read()).shown) { const o = await newTab(`chrome-extension://${EXT}/options.html`); await sleep(700); await cur.y.send("Page.bringToFront"); const w = await attach((x) => x.id === o.id); await w.ev(`chrome.action.openPopup().then(() => true, (e) => String(e))`).catch(() => {}); w.close(); await closeTab(o.id); await cur.y.send("Page.bringToFront"); }
        await waitFor(async () => (await read()).rows > 0, 20000, 400);
        await press("panel", "^Edit moves"); await sleep(900);
      }
      const editable = await cur.y.ev(`!!${R}.querySelector("li.erow input, li.erow [contenteditable=true]")`);
      await esc();
      await press("panel", `^Speed, duplicate or skip`, { nth: k });
      await sleep(500);
      const menu = await cur.y.ev(`[...${R}.querySelectorAll("li.erow.is-open button, li.erow .erow-tools button, .speed-pop button")].filter((e) => e.getClientRects().length).map((e) => (e.getAttribute("aria-label") || e.textContent.trim()).slice(0, 40))`);
      const rename = editable || menu.some((x) => /rename|name/i.test(x));
      return { observed: { doubleClickMakesEditable: editable, cardLostAfterDoubleClick: lost, pageAfterDoubleClick: lost ? urlAfter : undefined, menuItems: menu }, ok: rename && !lost };
    });
    await step(`Duplicate row ${k + 1} from its menu`, "A copy appears right under it, tagged Copy.", async () => {
      const before = await cur.y.ev(`${R}.querySelectorAll("li.erow").length`);
      const open = await has("panel", "^Duplicate move|^Duplicate$");
      if (!open) await press("panel", `^Speed, duplicate or skip`, { nth: k });
      await sleep(300);
      const how = await press("panel", "^Duplicate move|^Duplicate$", { double: dbl });
      await sleep(900);
      const after = await cur.y.ev(`${R}.querySelectorAll("li.erow").length`);
      const c = await read();
      return { observed: { how, before, after, rows: c.firstRows }, ok: after === before + (dbl ? 2 : 1) || after === before + 1, extra: dbl && after === before + 2 ? { doubleMadeTwo: true } : {} };
    });
    await step(`Set row ${k + 2}'s speed to 0.75× from its menu`, "The row says 0.75×.", async () => {
      const name = await cur.y.ev(`${R}.querySelectorAll("li.erow .row-name")[${k + 2}]?.textContent.trim()`);
      await press("panel", `^Speed, duplicate or skip`, { nth: k + 2 });
      await sleep(400);
      const items = await cur.y.ev(`[...${R}.querySelectorAll("li.erow.is-open button, .erow-tools button")].filter((e) => e.getClientRects().length).map((e) => (e.getAttribute("aria-label") || e.textContent.trim()).slice(0, 40))`);
      await press("panel", "^Speed for this move");
      await sleep(500);
      const presets = await cur.y.ev(`[...${R}.querySelectorAll(".speed-pop button")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim())`);
      await press("panel", "^0\\.75", { sel: ".speed-pop button" });
      await sleep(700);
      await esc(); await sleep(300);
      const row = await cur.y.ev(`${R}.querySelectorAll("li.erow")[${k + 2}]?.innerText.replace(/\\s+/g, " ")`);
      return { observed: { name, menu: items, presets, row }, ok: /0\.75/.test(row ?? "") };
    });
    await step(`Skip the last row ("${names.at(-1)}") from its menu`, "It turns struck and stays in the list with a way back.", async () => {
      const n = await cur.y.ev(`${R}.querySelectorAll("li.erow").length`);
      await press("panel", `^Speed, duplicate or skip`, { nth: n - 1 });
      await sleep(400);
      const how = await press("panel", "^Skip move|^Skip$", { sel: "li.erow button" , nth: 0 });
      await sleep(800);
      const last = await cur.y.ev(`(() => { const li = [...${R}.querySelectorAll("li.erow")].at(-1); return li.className + " :: " + li.innerText.replace(/\\s+/g, " ").slice(0, 80); })()`);
      return { observed: { how, last }, ok: /removed|skipped|Restore|Put back/i.test(last) };
    });
    await step(`Drag row ${k + 4} up two places by its handle`, "The row follows the pointer and lands two places higher.", async () => {
      for (let e = 0; e < 2; e++) { await esc(); await sleep(150); }
      const i = Math.min(k + 3, names.length - 1);
      const d0 = Date.now();
      const before = await cur.y.ev(`[...${R}.querySelectorAll("li.erow .row-name")].map((e) => e.textContent.trim())`);
      const g = await cur.y.ev(`(() => { const li = ${R}.querySelectorAll("li.erow")[${i}]; const gr = li?.querySelector(".grip"); if (!gr) return null; li.scrollIntoView({ block: "center" }); const a = gr.getBoundingClientRect(); const h = li.getBoundingClientRect().height; return { x: a.x + a.width / 2, y: a.y + a.height / 2, h }; })()`);
      if (!g) return { observed: "no handle", ok: false };
      if (touch) {
        await cur.y.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: g.x, y: g.y }] }); await sleep(250);
        for (let s = 1; s <= 12; s++) { await cur.y.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: g.x, y: g.y - (g.h * 2.1 * s) / 12 }] }); await sleep(30); }
        await sleep(150); await cur.y.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        const tm = [];
        const ev = async (type, yy, extra = {}) => { const a = Date.now(); await cur.y.send("Input.dispatchMouseEvent", { type, x: g.x, y: yy, button: "left", ...extra }); tm.push(type[5] + (Date.now() - a)); };
        await ev("mouseMoved", g.y, { buttons: 0, button: "none" }); await sleep(80);
        await ev("mousePressed", g.y, { buttons: 1, clickCount: 1 });
        for (let s2 = 1; s2 <= 14; s2++) { await ev("mouseMoved", g.y - (g.h * 2.1 * s2) / 14, { buttons: 1 }); await sleep(30); }
        await sleep(100); await ev("mouseReleased", g.y - g.h * 2.1, { clickCount: 1 });
        trace.notes.push("drag event timings (ms): " + tm.join(" "));
      }
      await sleep(900);
      const after = await cur.y.ev(`[...${R}.querySelectorAll("li.erow .row-name")].map((e) => e.textContent.trim())`);
      return { observed: { msDrag: Date.now() - d0, openMenus: await cur.y.ev(`${R}.querySelectorAll("li.erow.is-open, .speed-pop:not([hidden])").length`), playing: !(await read()).v?.paused, moved: before[i], beforeAround: before.slice(Math.max(0, i - 3), i + 1), afterAround: after.slice(Math.max(0, i - 3), i + 1) }, ok: after[i - 2] === before[i] };
    });
    await step("Click Done editing", "Back to the plain list; the changes stay.", async () => {
      await press("panel", "^Done editing");
      await sleep(700);
      const c = await read();
      return { observed: { rows: c.firstRows, text: c.text?.slice(0, 160) }, ok: await has("panel", "^Edit moves") };
    });
  };
  B.saveVersion = async () => {
    await step("Save the changes for next time", "\"Save for next time\" confirms: this video opens this way next time.", async () => {
      const how = await press("panel", "^Save for next time|^Play this video this way", { double: dbl });
      await sleep(1000);
      const c = await read();
      return { observed: { how, text: c.text?.slice(0, 220) }, ok: /Saved|My version|Update saved/i.test(c.text ?? "") };
    });
  };
  B.reopenVersion = async () => {
    await step("Close the tab and open the video again", "FlowQ comes back on by itself with my version (copy, speed, skip kept), at Ready.", async () => {
      const id = await vid();
      cur.y.close(); await closeTab(cur.t.id); tabs = tabs.filter((x) => x !== cur.t.id);
      await sleep(1200);
      await openTab(`https://www.youtube.com/watch?v=${id}`, "yt");
      await waitFor(() => cur.y.ev(`!!document.querySelector("#movie_player video")`), 25000);
      await settle("reopen");
      const c = await waitFor(async () => { const c = await read(); return c.shown && c.rows > 0 ? c : null; }, 15000, 400);
      return { observed: { cameOnByItself: !!c, text: c?.text?.slice(0, 200), rows: c?.firstRows }, ok: !!c && /My version/i.test(c.text ?? "") && c.firstRows.some((r) => /Copy|copy/.test(r)) };
    });
  };
  B.saveForLater = async () => {
    await step("Click Save for later on the card", "The card confirms it is saved to the Library, with a way to see it.", async () => {
      const how = await press("panel", "^Save this video to My Week's Library|^Save for later", { double: dbl });
      await sleep(1200);
      const c = await read();
      return { observed: { how, text: c.text?.slice(0, 220) }, ok: /Saved|Library/i.test(c.text ?? "") };
    });
  };
  B.addToWeek = async () => {
    // a day two days from now, the way a planner picks "Tuesday"
    const want = short(2);
    await step(`Click Add to my week and pick ${want}`, `A day picker opens; ${want} can be picked (› for next week if needed); the card says it is scheduled.`, async () => {
      const how = await press("panel", "^Schedule this video on a day|^Add to my week|^Scheduled for .*Schedule it on another day", { double: dbl });
      await sleep(600);
      const shownDays = await cur.y.ev(`[...${R}.querySelectorAll(".picker-day")].filter((b) => b.getClientRects().length).map((b) => (b.disabled ? "(off) " : "") + b.getAttribute("aria-label"))`);
      let arrows = 0;
      while (!(await has("panel", `^Schedule for ${want}`)) && arrows < 2) { await press("panel", "^Next week"); arrows++; await sleep(400); }
      await press("panel", `^Schedule for ${want}`, { double: dbl });
      await sleep(1200);
      const c = await read();
      return { observed: { how: how.how, pickerOpenedWith: shownDays, pressedNextWeek: arrows, text: c.text?.slice(0, 200) }, ok: /Scheduled/.test(c.text ?? ""), extra: { daysOffInFirstWeek: shownDays.filter((d) => d.startsWith("(off)")).length } };
    });
  };
  B.openWeekFromCard = async () => {
    await step("Click My Week → on the card", "My Week opens in a tab, showing where the video went (lit up).", async () => {
      const before = (await list()).map((x) => x.id);
      const how = await press("panel", "^Open My Week", { double: dbl });
      let t = await findNewTab("week.html", before, 6000);
      if (!t) { note("My Week → did not open a tab on the first click; clicked again"); await press("panel", "^Open My Week"); t = await findNewTab("week.html", before, 8000); }
      if (!t) return { observed: { how, opened: false }, ok: false };
      await adopt(t, "week");
      await sleep(1500);
      await recorder();
      const p = await read();
      return { observed: { how: how.how, url: p.url, lit: p.lit, toast: p.toast, text: p.text?.slice(0, 300) }, ok: true };
    });
  };
  B.openWeek = async () => {
    await weekTab();
    await step("Open My Week (from the toolbar popup's Open My Week)", "The week with today's routine at 8:00, Library beside it.", async () => {
      const p = await read();
      return { observed: { text: p.text?.slice(0, 400), sideScroll: p.sideScroll }, ok: /Sunday reset|7 MIN/.test(p.text ?? "") && !p.sideScroll };
    });
  };
  B.libraryTab = async () => {
    await step("Click the Library tab in the header", "The full Library: every video, Create routine, Routines.", async () => {
      await press("doc", "^Library$", { sel: "button,a,[role=tab]" });
      await sleep(900);
      const p = await read();
      return { observed: { url: p.url, text: p.text?.slice(0, 300) }, ok: /Create routine/.test(p.text ?? "") };
    });
  };
  B.createRoutine = async () => {
    await step("Click Create routine, choose two videos in play order, Continue", "Choosing shows 1, 2; Continue opens Create routine with the two in that order.", async () => {
      await press("doc", "^Create a routine|^Create routine", { double: dbl });
      await sleep(700);
      const picks = await cur.y.ev(`document.querySelectorAll(".mw-tray-pick").length`);
      const hint = await cur.y.ev(`[...document.querySelectorAll(".mw-select-hint, .mw-hint")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join(" | ")`);
      for (const k of [0, 1]) {
        const b = await cur.y.ev(`(() => { const e = [...document.querySelectorAll(".mw-tray-pick")].filter((e) => e.getClientRects().length)[${k}]; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const x = e.getBoundingClientRect(); return { x: x.x + x.width / 2, y: x.y + x.height / 2 }; })()`);
        if (!b) break;
        if (touch) { await cur.y.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [b] }); await sleep(50); await cur.y.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); } else await cur.y.click(b.x, b.y);
        await sleep(400);
      }
      const orders = await cur.y.ev(`[...document.querySelectorAll(".pick-order")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).filter(Boolean)`);
      const how = await press("doc", "^Continue", { double: dbl });
      await sleep(900);
      const p = await read();
      return { observed: { picks, hint, orders, how: how.how, dialogs: p.dialogs, text: p.text?.slice(0, 260) }, ok: picks >= 2 && orders.join() === "1,2" && /Create routine|New routine|Routine name/i.test(p.text ?? "") };
    });
    await step("Name it and Save routine", "The routine is saved and listed under Routines.", async () => {
      const inp = await cur.y.ev(`(() => { const e = [...document.querySelectorAll("input[type=text], input:not([type])")].find((e) => e.getClientRects().length); if (!e) return null; e.focus(); e.select?.(); return e.value; })()`);
      if (inp !== null) { await cur.y.send("Input.insertText", { text: "Evening wind-down" }); await sleep(300); }
      const how = await press("doc", "^Save routine", { double: dbl });
      await sleep(1100);
      const stored = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => Object.values(s["unrush.week"]?.sessions ?? {}).map((x) => x.name + ": " + x.sourceIds.length))`);
      const p = await read();
      return { observed: { nameBefore: inp, how: how.how, stored, toast: p.toast, text: p.text?.slice(0, 260) }, ok: stored.some((s) => /Evening wind-down: 2/.test(s)) };
    });
  };
  B.scheduleRoutine = async () => {
    const date = dayIso(3);
    await step(`Schedule the routine on ${short(3)} at 7:00 PM`, "A date (and optional time) can be picked; the routine shows on that day.", async () => {
      const routinesTab = await has("doc", "^Routines$");
      if (routinesTab) { await press("doc", "^Routines$"); await sleep(600); }
      await press("doc", "^Schedule Evening wind-down|^Schedule$", { sel: "button" });
      await sleep(700);
      const dlg = await cur.y.ev(`(() => { const d = [...document.querySelectorAll("[role=dialog], dialog")].find((e) => e.getClientRects().length); return d ? d.innerText.replace(/\\s+/g, " ").slice(0, 200) : null; })()`);
      const input = await cur.y.ev(`(() => { const e = [...document.querySelectorAll("input[type=date]")].find((e) => e.getClientRects().length); return e ? { value: e.value, min: e.min } : null; })()`);
      if (input) {
        // a person types the date into the field
        await cur.y.ev(`[...document.querySelectorAll("input[type=date]")].find((e) => e.getClientRects().length).focus()`);
        const [yy, mm, dd] = date.split("-");
        for (const ch of `${mm}${dd}${yy}`) { await cur.y.key(ch, `Digit${ch}`, 48 + Number(ch), ch); await sleep(40); }
        const typed = await cur.y.ev(`[...document.querySelectorAll("input[type=date]")].find((e) => e.getClientRects().length).value`);
        if (typed !== date) note(`date field: typing gave "${typed}", set the value directly instead`);
        if (typed !== date) await cur.y.ev(`(() => { const e = [...document.querySelectorAll("input[type=date]")].find((e) => e.getClientRects().length); e.value = ${JSON.stringify(date)}; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
        await cur.y.ev(`(() => { const s = [...document.querySelectorAll("select")].find((e) => e.getClientRects().length); if (!s) return false; const o = [...s.options].find((o) => /^7:00 PM/.test(o.textContent)); if (o) { s.value = o.value; s.dispatchEvent(new Event("change", { bubbles: true })); } return !!o; })()`);
        note("time: picked 7:00 PM in the native select by script (a native menu cannot be clicked headless)");
        await press("doc", "^Schedule$", { sel: "[role=dialog] button, dialog[open] button", double: dbl });
      } else {
        // the day picker kind
        await press("doc", `^Schedule for ${short(3)}`, { double: dbl });
      }
      await sleep(1200);
      const stored = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => (s["unrush.week"]?.occurrences ?? []).map((o) => o.date + " " + (o.startTime ?? "all day") + " " + (s["unrush.week"].sessions[o.sessionId]?.name ?? "")))`);
      const p = await read();
      return { observed: { dialog: dlg, dateField: input, stored, toast: p.toast, lit: p.lit }, ok: stored.some((s) => s.startsWith(date) && /Evening wind-down|routine/i.test(s)) };
    });
  };
  B.weekChange = async () => {
    await step("On the week, open a workout's ⋯ and change its time, then move it to another day", "⋯ offers a time and Reschedule; the time sticks and the workout lands on the new day (4 days from now).", async () => {
      const more = await cur.y.ev(`[...document.querySelectorAll("button")].filter((b) => b.getClientRects().length && /^More for/.test(b.getAttribute("aria-label") || "")).map((b) => b.getAttribute("aria-label"))`);
      if (!more.length) {
        // no ⋯ (touch: it is hidden without hover): the card's details have Change date or time
        const card = await openDetails("Sunday reset|16 MIN|20-Minute|7 MIN").then((b) => b.how).catch((e) => "card: " + e.message);
        await sleep(800);
        const offered = await controlsDoc();
        const how = await press("doc", "^Change date or time", { double: dbl }).then((b) => b.how).catch((e) => "none: " + e.message);
        await sleep(700);
        const dlg = (await read()).dialogs;
        const set = await cur.y.ev(`(() => { const d = [...document.querySelectorAll("[role=dialog], dialog[open]")].filter((e) => e.getClientRects().length).at(-1); if (!d) return null; const dt = d.querySelector("input[type=date]"); if (dt) { dt.value = ${JSON.stringify(dayIso(4))}; dt.dispatchEvent(new Event("input", { bubbles: true })); dt.dispatchEvent(new Event("change", { bubbles: true })); } const s = d.querySelector("select"); let t = null; if (s) { const o = [...s.options].find((o) => /6:30 PM/.test(o.textContent)); if (o) { s.value = o.value; s.dispatchEvent(new Event("change", { bubbles: true })); t = o.textContent; } } return { date: dt?.value ?? null, time: t }; })()`);
        note("Change date or time: date and time set in the native fields by script");
        await press("doc", "^Save$", { sel: "[role=dialog] button, dialog[open] button", double: dbl }).catch(() => {});
        await sleep(900);
        const stored = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => (s["unrush.week"]?.occurrences ?? []).map((o) => o.date + " " + (o.startTime ?? "all day")))`);
        return { observed: { noMoreButton: true, card, offered: offered.slice(-12), how, dialog: dlg, set, stored }, ok: stored.some((x) => x.startsWith(dayIso(4)) && /18:30/.test(x)) };
      }
      const how = await press("doc", "^More for", { double: dbl });
      await sleep(600);
      const menu = await controlsDoc();
      const timeSel = await cur.y.ev(`(() => { const s = [...document.querySelectorAll("select, input[type=time]")].find((e) => e.getClientRects().length && /time/i.test((e.getAttribute("aria-label") || "") + e.name + e.id)); if (!s) return null; if (s.tagName === "SELECT") { const o = [...s.options].find((o) => /6:30 PM|18:30/.test(o.textContent)); if (o) { s.value = o.value; s.dispatchEvent(new Event("change", { bubbles: true })); return o.textContent; } return "no 6:30 PM"; } s.value = "18:30"; s.dispatchEvent(new Event("change", { bubbles: true })); return "18:30"; })()`);
      await sleep(800);
      const resched = await has("doc", "^Reschedule|^Move");
      let picked = null;
      if (resched) {
        if (!(await has("doc", "^Reschedule|^Move"))) { await press("doc", "^More for"); await sleep(500); }
        await press("doc", "^Reschedule|^Move");
        await sleep(600);
        const want = short(4); const d = new Date(); d.setDate(d.getDate() + 4);
        const dayRx = `${want}$|^${d.toLocaleDateString("en-US", { weekday: "short" })}\\s*${d.getDate()}$`;
        picked = await press("doc", dayRx, { sel: "button", double: dbl }).then((b) => b.name).catch((e) => "could not pick " + want + ": " + e.message);
        await sleep(900);
      }
      const after = await read();
      const stored = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => (s["unrush.week"]?.occurrences ?? []).map((o) => o.date + " " + (o.startTime ?? "all day")))`);
      return { observed: { how: how.how, menu: menu.slice(-8), timeSet: timeSel, rescheduleOffered: resched, picked, after: after.dialogs, lit: after.lit, stored }, ok: !!timeSel && resched && stored.some((x) => x.startsWith(dayIso(4))) };
    });
  };
  B.weekRemove = async () => {
    await step("Remove a workout from the week, then Undo", "It leaves the day; an Undo brings it back once.", async () => {
      await esc(); await sleep(300);
      const n0 = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => (s["unrush.week"]?.occurrences ?? []).length)`);
      if (!(await has("doc", "^Remove from (calendar|My Week)|^Remove from day"))) { await press("doc", "^More for"); await sleep(500); }
      await press("doc", "^Remove from (calendar|My Week)|^Remove from day", { sel: "button,[role=menuitem]" });
      await sleep(700);
      const n1 = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => (s["unrush.week"]?.occurrences ?? []).length)`);
      const p = await read();
      let n2 = n1;
      if (await has("doc", "^Undo")) { await press("doc", "^Undo", { double: dbl }); await sleep(800); n2 = await cur.y.ev(`chrome.storage.local.get("unrush.week").then((s) => (s["unrush.week"]?.occurrences ?? []).length)`); }
      return { observed: { before: n0, afterRemove: n1, afterUndo: n2, toast: p.toast }, ok: n1 === n0 - 1 && n2 === n0 };
    });
  };
  // A workout's details: a click (or tap) on its card in the week.
  async function toWeekView() {
    if (await cur.y.ev(`!![...document.querySelectorAll(".wk-card")].find((e) => e.getClientRects().length)`)) return;
    await press("doc", "^My Week$", { sel: "button,a,[role=tab]" }).catch(() => {});
    await sleep(900);
  }
  async function openDetails(name) {
    await esc(); await sleep(200);
    await toWeekView();
    if (!(await has("doc", `^${name}`, "button.wk-card, .wk-card button, .wk-card [role=button], .wk-card"))) { await press("doc", "^This week$").catch(() => {}); await sleep(700); }
    return press("doc", `^${name}`, { sel: "button.wk-card, .wk-card button, .wk-card [role=button], .wk-card" });
  }
  B.phone = async () => {
    await step("Open a workout (its card in the week) and click Open on phone", "A QR code and a link to open the workout on the phone.", async () => {
      const card = await openDetails("Evening wind-down|Sunday reset").then((b) => b.how).catch((e) => "card: " + e.message);
      await sleep(900);
      const how = await press("doc", "^Open on phone", { double: dbl });
      await sleep(1200);
      const p = await read();
      const qr = await cur.y.ev(`[...document.querySelectorAll("[role=dialog] svg, [role=dialog] canvas, [role=dialog] img, dialog[open] svg, dialog[open] img")].some((e) => { const b = e.getBoundingClientRect(); return b.width > 80 && b.height > 80; })`);
      const link = await cur.y.ev(`(() => { const a = [...document.querySelectorAll("[role=dialog] a, [role=dialog] input, dialog[open] a, dialog[open] input")].find((e) => e.getClientRects().length && /https?:/.test(e.href || e.value || "")); return a ? (a.href || a.value).slice(0, 160) : null; })()`);
      return { observed: { card, how: how.how, qr, link, dialogs: p.dialogs }, ok: !!link || qr };
    });
    await step("Close the phone panel with its ×", "The panel closes; the page is as it was.", async () => {
      const how = await press("doc", "^Close$|^×$", { sel: "[role=dialog] button, dialog[open] button" }).then((b) => b.how).catch(async (e) => { await esc(); return "Esc (" + e.message + ")"; });
      await sleep(500);
      const p = await read();
      return { observed: { how, dialogs: p.dialogs }, ok: !p.dialogs.some((d) => /Open on phone|Scan with your phone/.test(d)) };
    });
  };
  B.startRoutine = async () => {
    await step("Start today's routine on YouTube (▶ on its card)", "YouTube opens video 1 with FlowQ on and playing from the first move; the card says Video 1 of 2.", async () => {
      await esc();
      await cur.y.ev(`window.__urls = []; chrome.tabs.create = window.__realCreate || chrome.tabs.create; true`);
      // let the real tabs.create run for this one: reload the page without the recorder
      await cur.y.send("Page.reload"); await sleep(1500);
      const before = (await list()).map((x) => x.id);
      await esc(); await sleep(300);
      await toWeekView();
      await press("doc", "^Start Sunday reset|^Start on YouTube", { double: dbl, sel: "button" });
      const t = await findNewTab("youtube.com/watch", before, 15000);
      if (!t) return { observed: "no YouTube tab", ok: false };
      await adopt(t, "yt");
      await settle("start routine");
      const c = await waitFor(async () => { const c = await read(); return c.shown && c.rows > 0 && c.v && !c.v.ad ? c : null; }, 40000, 500);
      await sleep(2500);
      const c2 = await read();
      return { observed: { url: t.url.replace("https://www.youtube.com", ""), text: c2.text?.slice(0, 200), v: c2.v }, ok: !!c && c2.v?.paused === false && /Video 1 of 2|1 of 2/.test(c2.text ?? "") };
    });
  };
  B.calendar = async (app) => {
    const names = { google: "Google Calendar", apple: "Apple Calendar", outlook: "Outlook" };
    await step(`Click Add to calendar in the week bar, keep the workouts ticked, set a time, choose ${names[app]}`, `${app === "google" ? "Google Calendar opens with the event filled in (one tab per workout or one at a time)" : "One calendar file downloads"}; the window says what to do next.`, async () => {
      await cur.y.send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: join(tmpdir(), "fitq-eval-downloads"), eventsEnabled: true }).catch(() => {});
      const dl = [];
      cur.y.on((m) => { if (m.method === "Browser.downloadWillBegin" || m.method === "Page.downloadWillBegin") dl.push(m.params.suggestedFilename); });
      await cur.y.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: join(tmpdir(), "fitq-eval-downloads") }).catch(() => {});
      await cur.y.ev(`window.__urls = []; true`);
      await press("doc", "^Add to calendar", { double: dbl });
      await sleep(900);
      if (dbl && !(await cur.y.ev(`!![...document.querySelectorAll("[role=dialog], dialog[open]")].find((e) => e.getClientRects().length)`))) { note("Add to calendar: after the double press no window was open (it opened and closed); pressed once more"); await press("doc", "^Add to calendar"); await sleep(900); }
      const win = await cur.y.ev(`(() => { const d = [...document.querySelectorAll("[role=dialog], dialog")].find((e) => e.getClientRects().length); return d ? d.innerText.replace(/\\s+/g, " ").slice(0, 500) : null; })()`);
      const ticks = await cur.y.ev(`[...document.querySelectorAll("[role=dialog] input[type=checkbox], dialog input[type=checkbox]")].filter((e) => e.getClientRects().length || e.parentElement.getClientRects().length).map((e) => e.checked)`);
      const timeCtl = await cur.y.ev(`[...document.querySelectorAll("[role=dialog] select, dialog select, [role=dialog] input[type=time]")].filter((e) => e.getClientRects().length).map((e) => (e.getAttribute("aria-label") || e.name || "") + "=" + (e.value || ""))`);
      const setTime = await cur.y.ev(`(() => { const s = [...document.querySelectorAll("[role=dialog] select, dialog select")].find((e) => e.getClientRects().length && [...e.options].some((o) => /7:00 AM/.test(o.textContent))); if (!s) return null; const o = [...s.options].find((o) => /7:00 AM/.test(o.textContent)); s.value = o.value; s.dispatchEvent(new Event("change", { bubbles: true })); return o.textContent; })()`);
      if (setTime) note("calendar window: time set to 7:00 AM in a native select by script");
      if (await has("doc", "^Choose calendar")) { await press("doc", "^Choose calendar", { double: dbl }); await sleep(700); }
      const apps = await controlsDoc();
      const how = await press("doc", `^${names[app]}`, { double: dbl, sel: "[role=dialog] button, dialog[open] button" });
      await sleep(1600);
      const urls = await cur.y.ev(`window.__urls`);
      const after = await cur.y.ev(`(() => { const d = [...document.querySelectorAll("[role=dialog], dialog")].find((e) => e.getClientRects().length); return d ? d.innerText.replace(/\\s+/g, " ").slice(0, 400) : null; })()`);
      const events = urls.filter((u) => /calendar\.google|outlook/.test(u)).map((u) => { const x = new URL(u); return { host: x.host, text: x.searchParams.get("text") ?? x.searchParams.get("subject"), dates: x.searchParams.get("dates") ?? `${x.searchParams.get("startdt")}–${x.searchParams.get("enddt")}` }; });
      return { observed: { window: win, ticks, timeControls: timeCtl, timeSet: setTime, appButtons: apps.filter((a) => /Google|Apple|Outlook/.test(a)), how: how.how, opened: events, otherUrls: urls.filter((u) => !/calendar\.google|outlook/.test(u)).map((u) => u.slice(0, 80)), downloads: dl, after }, ok: app === "google" ? events.length > 0 : dl.length > 0 || /downloaded/i.test(after ?? "") };
    });
    await step("Close the calendar window", "It closes (Done or ×); the week is as before.", async () => {
      await press("doc", "^Done$|^Close$", { sel: "[role=dialog] button, dialog[open] button" }).catch(() => esc());
      await sleep(500);
      const p = await read();
      return { observed: { dialogs: p.dialogs }, ok: p.dialogs.length === 0 };
    });
  };

  // ---------------- run ----------------
  try {
    await seed(T.data);
    for (const f of T.flow) {
      const [name, arg] = f.split(":");
      if (!B[name]) throw new Error("no block " + name);
      await B[name](arg);
    }
  } catch (e) { trace.errors.push({ at: +((Date.now() - t0) / 1000).toFixed(1), text: "walker: " + String(e?.stack ?? e).slice(0, 400) }); log("walker error", e); }
  trace.server = guardLog.slice(g0).map((x) => ({ ...x, at: +((x.at - t0) / 1000).toFixed(1) }));
  trace.seconds = Math.round((Date.now() - t0) / 1000);
  trace.firstFail = trace.steps.find((s) => s.ok === false)?.n ?? null;
  await mkdir(join(dir, "shots"), { recursive: true });
  await writeFile(join(dir, `${T.id}.json`), JSON.stringify(trace, null, 1));
  for (const x of await list()) if (x.type === "page" && !x.url.startsWith("about:blank")) await closeTab(x.id);
  log("done", trace.seconds + "s, first fail step", trace.firstFail);
}

await mkdir(join(OUT, "shots"), { recursive: true });
const guard = await startGuard();
const want = process.argv.slice(2);
for (const T of tuples) {
  if (want.length && !want.includes(T.id)) continue;
  await runJourney(T);
  await writeFile(budgetFile, JSON.stringify(budget, null, 1));
}
guard.close();
process.exit(0);
