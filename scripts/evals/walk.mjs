// walk.mjs <tupleId> — runs one synthetic user's journey against an already started headless Chrome (start.sh)
// and writes docs/evals/traces/<id>.json plus screenshots in docs/evals/traces/shots/.
// Env: CDP_PORT (default 9371), EXT_ID (the unpacked extension's id), KEY_FILE (path to .env.local; only read when
// the tuple has key: true; the key goes into chrome.storage and is never printed or written to a trace).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { attach, newTab, closeTab, sleep } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const OUT = join(REPO, "docs", "evals", "traces");
const EXT = process.env.EXT_ID;
const tupleId = process.argv[2];
const { tuples } = JSON.parse(await readFile(join(HERE, "tuples.json"), "utf8"));
const T = tuples.find((t) => t.id === tupleId);
if (!T || !EXT) throw new Error("usage: EXT_ID=… node walk.mjs T01");

const READY = "Ready · the video waits for Start";
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
const trace = { tuple: T, startedAt: new Date().toISOString(), build: process.env.BUILD ?? "origin/main", steps: [], console: [], errors: [], ads: [], notes: [] };
const t0 = Date.now();
let stepNo = 0;
let shotNo = 0;

// ---- card snapshot: what a person could read on the card, plus the video ----
const CARD = `(() => { const r = ${R}; const v = document.querySelector("#movie_player video");
  const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
  const txt = (s) => { const e = r?.querySelector(s); return vis(e) ? e.textContent.trim().replace(/\\s+/g, " ") : undefined; };
  const card = r?.querySelector(".card");
  const box = card ? card.getBoundingClientRect() : null;
  const rows = r ? [...r.querySelectorAll("li.erow")].map((li) => ({ name: li.querySelector(".row-name")?.textContent, tags: [...li.querySelectorAll(".tag")].map((t) => t.textContent).join(",") || undefined, time: li.querySelector(".row-time")?.textContent, speed: li.querySelector(".speed-chip")?.textContent, state: li.dataset.state || undefined, skipped: li.classList.contains("is-removed") || li.classList.contains("is-skipped") || !!li.querySelector(".row-minus:not(.is-skip)") || undefined })) : [];
  const pl = document.querySelector("#movie_player")?.getBoundingClientRect();
  const over = box && pl && box.width ? Math.max(0, Math.min(box.right, pl.right) - Math.max(box.left, pl.left)) * Math.max(0, Math.min(box.bottom, pl.bottom) - Math.max(box.top, pl.top)) : 0;
  return { sw: r?.querySelector('[role="switch"]')?.getAttribute("aria-label"), cls: card?.className, cardBox: box ? { l: Math.round(box.left), t: Math.round(box.top), r: Math.round(box.right), b: Math.round(box.bottom) } : null, viewport: { w: innerWidth, h: innerHeight },
    playerBox: pl ? { l: Math.round(pl.left), t: Math.round(pl.top), r: Math.round(pl.right), b: Math.round(pl.bottom) } : null, overPlayer: pl && pl.width ? +(over / (pl.width * pl.height)).toFixed(3) : null,
    meta: txt(".meta"), move: txt(".move-name"), timer: txt(".timer"), progress: txt(".progress-line") ?? txt(".pace-line"), upNext: txt(".up-next") ?? txt(".next-line"), status: txt(".status-msg"), notice: txt(".notice"), ack: txt(".ack.is-shown"), pref: txt(".pref-line") ?? txt(".pref-note"), session: txt(".session"), primary: txt(".primary-label"), week: txt(".week-line") ?? txt(".week-status"),
    loading: vis(r?.querySelector(".loading")) || undefined, text: card && vis(card) ? card.innerText.replace(/\\s+/g, " ").slice(0, 600) : undefined, rows,
    v: v ? { t: +v.currentTime.toFixed(1), paused: v.paused, rate: v.playbackRate, dur: Math.round(v.duration), ad: !!document.querySelector("#movie_player.ad-showing") } : null }; })()`;
const compact = (c) => c && { ...c, rows: c.rows?.length ? c.rows.map((r) => [r.name, r.time, r.tags, r.speed !== "1×" ? r.speed : undefined, r.skipped ? "skipped" : undefined].filter(Boolean).join(" | ")) : undefined };

function log(...a) { console.error(`[${T.id} ${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a); }

/** One step of the journey: action, what should happen, what did, ok (true / false / null = judge by reading). */
async function step(y, action, expected, fn, { shot = false } = {}) {
  const n = ++stepNo; const s0 = Date.now();
  let observed, ok = null, error;
  try { const r = (await fn()) ?? {}; observed = r.observed; ok = r.ok ?? null; } catch (e) { error = String(e?.message ?? e).slice(0, 300); ok = false; }
  const card = y ? await y.ev(CARD).catch(() => null) : null;
  const entry = { n, at: +((s0 - t0) / 1000).toFixed(1), ms: Date.now() - s0, action, expected, observed, ok, error, card: compact(card) };
  if (shot && y) { const f = `shots/${T.id}-${String(++shotNo).padStart(2, "0")}.jpg`; await y.shot(join(OUT, f), null, 900).then(() => (entry.shot = f)).catch(() => {}); }
  trace.steps.push(entry);
  log(n, action, ok === true ? "ok" : ok === false ? "FAIL" : "judge", error ?? JSON.stringify(observed)?.slice(0, 160));
  return entry;
}

async function waitFor(fn, ms, every = 250) { const end = Date.now() + ms; let last; while (Date.now() < end) { last = await fn().catch(() => null); if (last) return last; await sleep(every); } return null; }

// ---- clicks: scroll into view, real mouse click, check it landed; else element.click() and note it ----
async function clickIn(y, js, label, { scope = "panel" } = {}) {
  const root = scope === "panel" ? R : "document";
  // The card may have folded itself over the video while a move plays: open it the way a person would, by its header.
  if (scope === "panel" && await y.ev(`!!${R}?.querySelector(".card.is-collapsed") && !(() => { const r = ${R}; const e = (${js}); return e && e.getClientRects().length; })()`).catch(() => false)) {
    const h = await y.ev(`(() => { const x = ${R}.querySelector(".head-text").getBoundingClientRect(); return { x: x.x + x.width / 2, y: x.y + x.height / 2 }; })()`);
    await y.click(h.x, h.y); await sleep(500);
    trace.notes.push(`${label}: the card was folded over the video; opened it with a click on its header first`);
  }
  const b = await y.ev(`(() => { const r = ${root}; const e = (${js}); if (!e) return null; e.scrollIntoView({ block: "nearest", inline: "nearest" }); const x = e.getBoundingClientRect(); if (!x.width) return null; const cx = x.x + x.width / 2, cy = x.y + x.height / 2; const hit = (r.elementFromPoint ? r.elementFromPoint(cx, cy) : null); return { x: cx, y: cy, hit: !!hit && (hit === e || e.contains(hit)) }; })()`);
  if (!b) throw new Error(`not found: ${label}`);
  if (b.hit) { await y.click(b.x, b.y); return "mouse"; }
  await y.ev(`(() => { const r = ${root}; (${js}).click(); })()`);
  trace.notes.push(`${label}: covered at its spot in headless, clicked with element.click()`);
  return "element.click";
}
const btnByText = (t) => `[...r.querySelectorAll("button")].find((b) => b.getClientRects().length && (b.textContent.trim().startsWith(${JSON.stringify(t)}) || (b.getAttribute("aria-label") || "").startsWith(${JSON.stringify(t)})))`;
const rowSel = (i) => `r.querySelectorAll("li.erow")[${i}]`;

// ---- ads: wait them out like a person (press Skip when it shows) ----
async function settle(y, label, maxS = 200) {
  const s0 = Date.now(); let wasAd = false, n = 0, quiet = 0;
  while ((Date.now() - s0) / 1000 < maxS) {
    await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) v.muted = true; })()`).catch(() => {});
    const ad = await y.ev(`!!document.querySelector("#movie_player.ad-showing")`).catch(() => false);
    if (ad && !wasAd) { n++; trace.ads.push({ where: label, at: +((Date.now() - t0) / 1000).toFixed(1) }); }
    if (ad) {
      quiet = 0;
      const b = await y.ev(`(() => { const b = [...document.querySelectorAll(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button")].find((b) => b.getClientRects().length && getComputedStyle(b).opacity !== "0"); if (!b) return null; const x = b.getBoundingClientRect(); return { x: x.x + x.width / 2, y: x.y + x.height / 2 }; })()`).catch(() => null);
      if (b) await y.click(b.x, b.y);
    } else if (++quiet >= 6) break;
    wasAd = ad; await sleep(500);
  }
  return { ads: n, seconds: Math.round((Date.now() - s0) / 1000) };
}

async function openTab(url) {
  const t = await newTab(url);
  const y = await waitFor(async () => { const a = await attach((x) => x.id === t.id); return a; }, 10000, 300);
  if (!y) throw new Error("no tab");
  await y.send("Page.enable");
  await y.send("Page.bringToFront");
  if (T.width !== 1536) await y.send("Emulation.setDeviceMetricsOverride", { width: T.width, height: 760, deviceScaleFactor: 1, mobile: false });
  y.on((m) => {
    if (m.method === "Runtime.consoleAPICalled") {
      const text = m.params.args.map((a) => a.value ?? a.description ?? "").join(" ");
      if (/\[unrush\]|\[Unrush\]/i.test(text)) trace.console.push({ at: +((Date.now() - t0) / 1000).toFixed(1), text: text.slice(0, 400) });
    }
    if (m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails; const where = d.url ?? d.stackTrace?.callFrames?.[0]?.url ?? "";
      if (where.startsWith("chrome-extension://")) trace.errors.push({ at: +((Date.now() - t0) / 1000).toFixed(1), text: (d.exception?.description ?? d.text ?? "").slice(0, 300) });
    }
  });
  return { t, y };
}

async function resetStorage() {
  const { t, y } = await openTab(`chrome-extension://${EXT}/options.html`);
  await sleep(800);
  let key = null;
  if (T.key) { const env = await readFile(process.env.KEY_FILE ?? "/Users/mac/dev/own-pace/.env.local", "utf8"); key = env.match(/^\s*GEMINI_API_KEY\s*=\s*"?([^"\n]+)"?/m)?.[1]?.trim() ?? null; }
  await y.ev(`chrome.storage.local.clear().then(() => ${key ? `chrome.storage.local.set({ geminiApiKey: ${JSON.stringify(key)} })` : "null"}).then(() => true)`);
  const hasKey = await y.ev(`chrome.storage.local.get("geminiApiKey").then((s) => !!s.geminiApiKey)`);
  y.close(); await closeTab(t.id);
  return hasKey;
}

const cutOf = async (y, id) => {
  const r = await y.xev(`chrome.storage.local.get(${JSON.stringify("ownPace.cut." + id)}).then((s) => JSON.stringify(s[${JSON.stringify("ownPace.cut." + id)}] ?? null))`).catch(() => "null");
  const c = JSON.parse(r);
  return c && { source: c.source, partial: c.partial, n: c.moves.length, talk: c.moves.filter((m) => m.kind === "talk").length, longest: Math.round(Math.max(...c.moves.map((m) => m.end - m.start))), moves: c.moves.map((m) => ({ name: m.name, start: +m.start.toFixed(1), end: +m.end.toFixed(1), talk: m.kind === "talk" || undefined })) };
};
const card = (y) => y.ev(CARD);
const pickRow = (rows, from = 0) => { for (let i = from; i < rows.length; i++) if (!rows[i].tags) return i; return -1; };

// ---- the shared start: open, ads, switch on, cut, Ready ----
async function openAndCut(id, { expectPref = false } = {}) {
  const { t, y } = await openTab(`https://www.youtube.com/watch?v=${id}`);
  await step(y, `Open youtube.com/watch?v=${id}`, "The video page loads; a small \"Unrush off\" pill sits in the player's top-right corner.", async () => {
    await waitFor(() => y.ev(`!!document.querySelector("#movie_player video")`), 20000);
    await y.ev(`localStorage.setItem("unrush.debug", "1")`).catch(() => {});
    const ads = await settle(y, "open");
    const sw = await waitFor(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 8000);
    if (expectPref) return { observed: { ads, switch: sw }, ok: sw === "Unrush on" };
    return { observed: { ads, switch: sw }, ok: sw === "Unrush off" };
  }, { shot: true });
  return { t, y };
}

async function switchOn(y, id) {
  let firstRows = null, ready = null;
  await step(y, "Click the Unrush switch", T.key ? "Card opens: \"Reading the video\", then moves; with a key the better cut swaps in; the card ends at Ready (video paused, \"Ready · the video waits for Start\")." : "Card opens: \"Reading the video\", then the list of moves within about 3 s; the card ends at Ready (video paused).", async () => {
    const how = await clickIn(y, `r.querySelector('[role="switch"]')`, "switch");
    const s0 = Date.now();
    const rows = await waitFor(async () => { const c = await card(y); return c?.rows?.length ? c : (c?.status && !c.loading ? c : null); }, T.key ? 70000 : 20000);
    firstRows = rows ? Date.now() - s0 : null;
    ready = await waitFor(async () => { const c = await card(y); return c?.timer === READY ? c : null; }, T.key ? 70000 : 8000);
    const msReady = ready ? Date.now() - s0 : null;
    // with a key, let a late "better cut" land before reading the list
    if (T.key) await waitFor(async () => { const c = await card(y); return c && !/Cutting|Reading/.test(c.text ?? "") ? c : null; }, 60000);
    const c = await card(y);
    return { observed: { click: how, msToFirstRowsOrMessage: firstRows, msToReady: msReady, rows: c.rows.length, message: c.status, paused: c.v?.paused }, ok: !!ready && c.rows.length > 0 && c.v?.paused === true };
  }, { shot: true });
  let cut = null;
  await step(y, "Read the cut (storage)", "One part per move, named after the move; talk parts tagged Intro/Talk/Outro; no part much longer than the moves around it.", async () => {
    cut = await waitFor(() => cutOf(y, id), 3000);
    const c = await card(y);
    const summary = cut ? { source: cut.source, parts: cut.n, talk: cut.talk, longestS: cut.longest, names: cut.moves.map((m) => m.name) } : { source: null, cardMessage: c.status ?? c.text?.slice(0, 200) };
    return { observed: summary, ok: null };
  });
  return cut;
}

async function start(y, cut, rows) {
  await step(y, "Press Start", "My version plays from its first playing part; the card shows \"Move 1 of N\".", async () => {
    await clickIn(y, btnByText("Start"), "Start");
    await sleep(2500);
    const c = await card(y);
    const first = rows ? rows.findIndex((r) => !r.skipped) : 0;
    const firstStart = cut?.moves?.find((m) => m.name === rows?.[first]?.name)?.start;
    const near = firstStart === undefined || (c.v && c.v.t >= firstStart - 1 && c.v.t <= firstStart + 6);
    return { observed: { t: c.v?.t, paused: c.v?.paused, firstPlayingRow: rows?.[first]?.name, itsStart: firstStart, progress: c.progress, move: c.move }, ok: c.v?.paused === false && near };
  });
  if (T.width !== 1536) await playingCover(y);
}

/** Small window: while a move plays, how much of the player does the card cover? (ok: under 8%, a folded header) */
async function playingCover(y) {
  await step(y, `Window ${T.width} px, a move playing: does the card leave the video visible?`, "The card covers at most a thin strip of the player (under 8% of it) while a move plays; the teacher stays visible.", async () => {
    const c = await card(y);
    return { observed: { cardBox: c.cardBox, playerBox: c.playerBox, overPlayer: c.overPlayer, folded: /is-collapsed/.test(c.cls ?? ""), paused: c.v?.paused }, ok: c.overPlayer !== null && c.overPlayer < 0.08 };
  }, { shot: true });
}

// ---- intents ----
async function slow(y, cut) {
  const c0 = await card(y);
  const i = pickRow(c0.rows, Math.min(2, c0.rows.length - 1));
  if (i < 0) { await step(y, "Find a move to slow down", "A move row to change", async () => ({ observed: "no move rows", ok: false })); return; }
  const name = c0.rows[i].name;
  await step(y, `Click the speed chip on "${name}", press ← five times`, "A slider opens; the chip reads 0.75× after five steps of 0.05.", async () => {
    await clickIn(y, `${rowSel(i)}.querySelector(".speed-chip")`, "speed chip");
    await sleep(500);
    const open = await y.ev(`(() => { const p = ${R}.querySelector(".speed-pop"); return !!p && !p.hidden; })()`);
    await y.ev(`${R}.querySelector(".speed-pop .speed-range")?.focus()`);
    for (let k = 0; k < 5; k++) { await y.key("ArrowLeft", "ArrowLeft", 37); await sleep(120); }
    await y.key("Escape", "Escape", 27); await sleep(400);
    const c = await card(y);
    return { observed: { sliderOpened: open, chip: c.rows[i]?.speed }, ok: c.rows[i]?.speed === "0.75×" };
  }, { shot: true });
  await start(y, cut, c0.rows);
  await step(y, `Click the "${name}" row to play it`, "The video jumps to that move and plays at 0.75×.", async () => {
    await clickIn(y, `${rowSel(i)}.querySelector(".erow-main")`, "row");
    await sleep(3000);
    const c = await card(y);
    return { observed: { move: c.move, rate: c.v?.rate, t: c.v?.t }, ok: c.v?.rate === 0.75 && c.move === name };
  });
  const nextName = c0.rows[i + 1]?.name;
  await step(y, `Go on to the next move ("${nextName}") by clicking its row (there is no Next button while playing)`, "The next move plays at 1×.", async () => {
    if (!nextName) return { observed: "no next row", ok: false };
    await clickIn(y, `${rowSel(i + 1)}.querySelector(".erow-main")`, "next row");
    await sleep(2500);
    const c = await card(y);
    return { observed: { move: c.move, rate: c.v?.rate }, ok: c.v?.rate === 1 && c.move === nextName };
  }, { shot: true });
}

async function repeat(y, cut) {
  const c0 = await card(y);
  const i = pickRow(c0.rows, Math.min(2, c0.rows.length - 1));
  if (i < 0) { await step(y, "Find a hard move to repeat", "A move row", async () => ({ observed: "no move rows", ok: false })); return; }
  const name = c0.rows[i].name;
  const mv = cut?.moves?.filter((m) => !m.talk)?.find((m) => m.name === name) ?? cut?.moves?.find((m) => m.name === name);
  await step(y, `Click + on "${name}"`, "A copy appears right under it, tagged as a copy; the list has one more row.", async () => {
    await clickIn(y, `${rowSel(i)}.querySelector(".row-plus")`, "+");
    await sleep(700);
    const c = await card(y);
    return { observed: { before: c0.rows.length, after: c.rows.length, below: c.rows[i + 1] }, ok: c.rows.length === c0.rows.length + 1 && c.rows[i + 1]?.name === name };
  }, { shot: true });
  await start(y, cut, c0.rows);
  await step(y, `Click the "${name}" row, let it reach its end`, "At the end of the move it plays again from its start (the copy), then goes on.", async () => {
    await clickIn(y, `${rowSel(i)}.querySelector(".erow-main")`, "row");
    await sleep(2000);
    if (!mv) return { observed: "move not found in cut", ok: false };
    // stand-in for waiting out the move: seek to 4 s before its end
    await y.ev(`document.querySelector("#movie_player video").currentTime = ${mv.end - 4}`);
    trace.notes.push("repeat: seeked to 4 s before the move's end instead of waiting it out");
    const samples = [];
    let c;
    for (let k = 0; k < 24; k++) { await sleep(1000); c = await card(y); samples.push(c.v?.t); if (c.v && c.v.t >= mv.start - 1 && c.v.t <= mv.start + 8 && k >= 1) break; }
    const stalled = samples.length > 6 && samples.slice(-6).every((x) => x === samples.at(-1));
    if (stalled) trace.notes.push("repeat: the video stopped advancing after the seek (buffering in headless?) " + JSON.stringify(samples));
    const again = c.v && c.v.t >= mv.start - 1 && c.v.t <= mv.start + 8;
    return { observed: { move: c.move, t: c.v?.t, moveStart: mv.start, moveEnd: mv.end, samples, stalled, progress: c.progress }, ok: !!again && c.move === name };
  }, { shot: true });
}

async function skiptalk(y, cut) {
  const c0 = await card(y);
  const talk = c0.rows.map((r, k) => (r.tags && /Intro|Talk|Outro/.test(r.tags) ? k : -1)).filter((k) => k >= 0);
  await step(y, "Look for talk rows", "Talk before, between and after moves shows as rows tagged Intro / Talk / Outro.", async () => ({ observed: { talkRows: talk.map((k) => `${c0.rows[k].name} (${c0.rows[k].tags}, ${c0.rows[k].time})`), firstRows: c0.rows.slice(0, 3).map((r) => `${r.name} ${r.time}`) }, ok: null }));
  if (T.profile === "hiit-hates-talk") {
    await step(y, "Open ⋯ and switch on \"Skip intro and talk\"", "Every talk row turns struck at once.", async () => {
      await clickIn(y, `r.querySelector(".prefs-btn")`, "⋯");
      await sleep(500);
      const sw = await y.ev(`(() => { const r = ${R}; const e = [...r.querySelectorAll('[role="switch"], label, button')].find((e) => e.getClientRects().length && /skip intro/i.test(e.textContent + (e.getAttribute("aria-label") || ""))); return e ? (e.getAttribute("aria-label") || e.textContent).trim() : null; })()`);
      if (!sw) return { observed: "no Skip intro and talk control", ok: false };
      await clickIn(y, `[...r.querySelectorAll('[role="switch"], label, button')].find((e) => e.getClientRects().length && /skip intro/i.test(e.textContent + (e.getAttribute("aria-label") || "")))`, "Skip intro and talk");
      await sleep(700);
      await clickIn(y, `r.querySelector(".prefs-btn")`, "⋯ close").catch(() => {});
      await sleep(400);
      const c = await card(y);
      const struck = talk.filter((k) => c.rows[k]?.skipped).length;
      return { observed: { control: sw, talkRows: talk.length, struck }, ok: talk.length > 0 && struck === talk.length };
    }, { shot: true });
  } else if (talk.length) {
    await step(y, `Click − on "${c0.rows[talk[0]].name}"`, "The row turns struck (skipped) and stays in the list with Restore.", async () => {
      await clickIn(y, `${rowSel(talk[0])}.querySelector(".row-minus")`, "−");
      await sleep(600);
      const c = await card(y);
      return { observed: c.rows[talk[0]], ok: !!c.rows[talk[0]]?.skipped };
    }, { shot: true });
  } else {
    await step(y, "Skip the talk", "A talk row to skip", async () => ({ observed: "no talk rows", ok: false }));
  }
  const c1 = await card(y);
  await start(y, cut, c1.rows);
}

async function save(y, cut, id, t) {
  const c0 = await card(y);
  const i = pickRow(c0.rows, Math.min(2, c0.rows.length - 1));
  if (i < 0) { await step(y, "Make an edit to save", "A move row", async () => ({ observed: "no move rows", ok: false })); return { t, y }; }
  const name = c0.rows[i].name;
  await step(y, `Click − on "${name}", then Save as preference`, "The move is struck; Save as preference confirms that this video will open this way.", async () => {
    await clickIn(y, `${rowSel(i)}.querySelector(".row-minus")`, "−");
    await sleep(600);
    await clickIn(y, btnByText("Save as preference"), "Save as preference");
    await sleep(1200);
    const c = await card(y);
    const stored = await y.xev(`chrome.storage.local.get(null).then((s) => Object.keys(s).filter((k) => k.startsWith("ownPace.version.") || k.startsWith("ownPace.pref")).join(","))`).catch(() => "");
    return { observed: { struck: !!c.rows[i]?.skipped, ack: c.ack ?? c.notice, storedKeys: stored }, ok: !!c.rows[i]?.skipped };
  }, { shot: true });
  y.close(); await closeTab(t.id); await sleep(1500);
  const re = await openAndCut(id, { expectPref: true });
  await step(re.y, "Reopen the video in a new tab", "Unrush is on by itself, says it is using your preference, waits at Ready; the skipped move is still struck.", async () => {
    const c = await waitFor(async () => { const c = await card(re.y); return c?.rows?.length ? c : null; }, 10000);
    if (!c) return { observed: await card(re.y), ok: false };
    return { observed: { sw: c.sw, timer: c.timer, text: c.text?.slice(0, 160), struck: c.rows[i]?.name + (c.rows[i]?.skipped ? " struck" : " NOT struck"), paused: c.v?.paused }, ok: c.sw === "Unrush on" && c.timer === READY && !!c.rows[i]?.skipped };
  }, { shot: true });
  const c1 = await card(re.y);
  await start(re.y, cut, c1.rows);
  return re;
}

async function week(y, t) {
  // schedule video 1 and video 2 on Saturday from the card, then make one workout of both in My Week and start it
  const sched = async (yy) => step(yy, "Click Schedule on the card, pick Saturday", "A week picker opens; after the day the card says the video is in My Week.", async () => {
    await clickIn(yy, `r.querySelector(".schedule-btn")`, "Schedule");
    await sleep(600);
    await clickIn(yy, `[...r.querySelectorAll(".picker-day")].find((b) => /Sat/.test(b.getAttribute("aria-label") || ""))`, "Saturday");
    await sleep(1200);
    const c = await card(yy);
    return { observed: { cardSays: c.text?.match(/In My Week[^·]*·[^A-Z]*|Scheduled[^.]*|Added[^.]*/)?.[0] ?? c.text?.slice(0, 200) }, ok: /In My Week|Scheduled|Added/.test(c.text ?? "") };
  }, { shot: true });
  // The toolbar popup, opened the way a click on the Unrush icon would: chrome.action.openPopup(), called from an
  // extension page in a background tab (the service worker is often asleep), with the YouTube tab in front.
  const openPopup = async (yy) => {
    const list = async () => (await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9371}/json/list`)).json());
    const o = await newTab(`chrome-extension://${EXT}/options.html`);
    await sleep(800);
    await yy.send("Page.bringToFront");
    const w = await attach((x) => x.id === o.id);
    const opened = await w.ev(`chrome.action.openPopup().then(() => true, (e) => String(e))`).catch((e) => String(e));
    w.close(); await closeTab(o.id);
    if (opened !== true) { trace.notes.push("popup: openPopup failed: " + opened); return null; }
    const p = await waitFor(async () => (await list()).find((x) => x.url.startsWith(`chrome-extension://${EXT}/popup.html`)), 5000, 200);
    if (!p) return null;
    const py = await attach((x) => x.id === p.id);
    await waitFor(() => py.ev(`document.body.dataset.ready ?? null`), 5000);
    return py;
  };
  // Returns true when the video was put on Saturday from the popup without switching Unrush on.
  const popupSchedule = async (yy) => {
    let done = false;
    await step(yy, "Look for Schedule without switching on (the card, then the toolbar popup)", "A planner only wants to put the video on a day: Schedule is reachable while Unrush is off (the toolbar popup has it next to Save to Library).", async () => {
      const c = await card(yy);
      const onCard = await yy.ev(`!!${R}?.querySelector(".schedule-btn")?.getClientRects().length`);
      const py = await openPopup(yy);
      if (!py) return { observed: { switch: c.sw, scheduleOnCard: onCard, popup: "could not open" }, ok: null };
      const buttons = await py.ev(`[...document.querySelectorAll("button")].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim())`);
      const has = await py.ev(`!!document.getElementById("schedule")?.getClientRects().length`);
      if (!has) { py.close(); return { observed: { switch: c.sw, scheduleOnCard: onCard, popupButtons: buttons }, ok: false }; }
      await clickIn(py, `document.getElementById("schedule")`, "popup Schedule", { scope: "doc" });
      await sleep(400);
      const days = await py.ev(`[...document.querySelectorAll(".picker-day")].map((b) => (b.disabled ? "(" : "") + (b.getAttribute("aria-label") || ""))`);
      await clickIn(py, `[...document.querySelectorAll(".picker-day")].find((b) => /Sat/.test(b.getAttribute("aria-label") || "") && !b.disabled)`, "popup Saturday", { scope: "doc" });
      const note = await waitFor(() => py.ev(`(() => { const n = document.getElementById("note"); return n && !n.hidden && n.textContent.trim() ? n.textContent.trim() : null; })()`), 8000);
      py.close();
      const after = await card(yy);
      done = /Scheduled/.test(note ?? "");
      return { observed: { switch: c.sw, scheduleOnCard: onCard, popupButtons: buttons, days, popupSays: note, switchAfter: after.sw, cardAfter: after.text?.slice(0, 120) }, ok: done && after.sw === "Unrush off" };
    }, { shot: true });
    return done;
  };
  const reach = async (yy) => {
    if (await popupSchedule(yy)) return true;
    if (!(await yy.ev(`!!${R}?.querySelector(".schedule-btn")?.getClientRects().length`))) {
      await step(yy, "Switch Unrush on to reach Schedule", "The card opens with Schedule and Save to Library in its header.", async () => {
        const how = await clickIn(yy, `r.querySelector('[role="switch"]')`, "switch");
        const c = await waitFor(async () => { const c = await card(yy); return c?.timer === READY || (c?.status && !c.loading) ? c : null; }, 20000);
        const after = await card(yy);
        return { observed: { click: how, timer: c?.timer, message: c?.status, rows: c?.rows?.length, switchAfter: after?.sw, cardText: after?.text?.slice(0, 120), video: after?.v }, ok: !!(await yy.ev(`!!${R}?.querySelector(".schedule-btn")?.getClientRects().length`)) };
      });
    }
    return false;
  };
  if (!(await reach(y))) await sched(y);
  y.close(); await closeTab(t.id);
  const two = await openAndCut(T.video2);
  if (!(await reach(two.y))) await sched(two.y);
  two.y.close(); await closeTab(two.t.id);
  const wk = await openTab(`chrome-extension://${EXT}/week.html`);
  await sleep(2000);
  const W = wk.y;
  const dump = () => W.ev(`(() => { const sat = [...document.querySelectorAll("section.wk-col")].find((s) => /Saturday/.test(s.getAttribute("aria-label") || "")); return { sat: sat?.getAttribute("aria-label"), satCards: sat ? [...sat.querySelectorAll(".wk-card-name")].map((e) => e.textContent.trim()) : [], library: [...document.querySelectorAll(".mw-title")].map((e) => e.textContent.trim()), buttons: [...document.querySelectorAll("button")].filter((b) => b.getClientRects().length && /Create workout|Start on YouTube|Schedule/.test(b.textContent)).map((b) => b.textContent.trim()).slice(0, 12) }; })()`);
  await step(W, "Open My Week", "Saturday holds both videos; both are in the Library.", async () => { const d = await dump(); return { observed: d, ok: d.satCards.length >= 2 }; }, { shot: true });
  await step(W, "Tick both videos in the Library (oldest first, the order they should play), Create workout, schedule it on Sunday", "One workout with the two videos in order sits on Sunday.", async () => {
    const picks = await W.ev(`document.querySelectorAll(".mw-tray-pick").length`);
    const ticks = [];
    const pickState = () => W.ev(`[...document.querySelectorAll(".mw-tray-pick")].map((e) => (e.checked ? "[x] " : "[ ] ") + (e.getAttribute("aria-label") || "").replace(/^Pick /, "").slice(0, 40))`);
    ticks.push(await pickState());
    for (let k = picks - 1; k >= 0; k--) { const how = await clickIn(W, `document.querySelectorAll(".mw-tray-pick")[${k}]`, "tick", { scope: "doc" }); await sleep(400); ticks.push({ clicked: k, how, state: await pickState(), bar: await W.ev(`[...document.querySelectorAll("button")].find((b) => /^Create workout/.test(b.textContent.trim()))?.textContent.trim() ?? null`) }); }
    trace.notes.push("week ticks: " + JSON.stringify(ticks));
    await clickIn(W, `[...document.querySelectorAll("button")].find((b) => b.getClientRects().length && /^Create workout/.test(b.textContent.trim()))`, "Create workout", { scope: "doc" });
    await sleep(1200);
    const after = await W.ev(`[...document.querySelectorAll("button, input, [role=dialog]")].filter((b) => b.getClientRects().length).map((b) => (b.getAttribute("aria-label") || b.textContent || b.placeholder || "").trim().slice(0, 70)).filter((s) => /workout|Workout|Schedule|Name|Save|Done/.test(s)).slice(0, 15)`);
    trace.notes.push("week: after Create workout: " + JSON.stringify(after));
    // schedule the new workout: its Schedule button, then Sunday in the picker
    const sch = await W.ev(`[...document.querySelectorAll("button.mw-schedule")].filter((b) => b.getClientRects().length).map((b) => b.getAttribute("aria-label")).slice(0, 6)`);
    const idx = await W.ev(`[...document.querySelectorAll("button.mw-schedule")].findIndex((b) => b.getClientRects().length && /^(Put New workout on a day|Schedule workout)/.test(b.getAttribute("aria-label") || ""))`);
    if (idx < 0) return { observed: { afterCreate: after, scheduleButtons: sch }, ok: false };
    await clickIn(W, `document.querySelectorAll("button.mw-schedule")[${idx}]`, "workout Schedule", { scope: "doc" });
    await sleep(600);
    const days = await W.ev(`[...document.querySelectorAll("button")].filter((b) => b.getClientRects().length && /Sun/.test(b.getAttribute("aria-label") || b.textContent)).map((b) => b.getAttribute("aria-label") || b.textContent.trim()).slice(0, 5)`);
    await clickIn(W, `[...document.querySelectorAll("button")].find((b) => b.getClientRects().length && /^Schedule for Sun/.test(b.getAttribute("aria-label") || ""))`, "Sunday", { scope: "doc" });
    await sleep(1200);
    const sun = await W.ev(`(() => { const s = [...document.querySelectorAll("section.wk-col")].find((s) => /Sunday/.test(s.getAttribute("aria-label") || "")); return { label: s?.getAttribute("aria-label"), cards: s ? [...s.querySelectorAll(".wk-card-name, .wk-card")].map((e) => e.textContent.trim().slice(0, 80)) : [] }; })()`);
    return { observed: { afterCreate: after, scheduleButtons: sch, sundayButtons: days, sunday: sun }, ok: /1 workout/.test(sun.label ?? "") };
  }, { shot: true });
  await step(W, "Click Start on YouTube on Sunday's workout", "YouTube opens the first video with Unrush on, playing my version from its first move at once (no second Start); the card says it is video 1 of 2.", async () => {
    const before = (await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9371}/json/list`)).json()).map((x) => x.id);
    await clickIn(W, `(() => { const s = [...document.querySelectorAll("section.wk-col")].find((s) => /Sunday/.test(s.getAttribute("aria-label") || "")); return s?.querySelector(".wk-play, .mw-start"); })()`, "Start on YouTube", { scope: "doc" });
    const tab = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9371}/json/list`)).json()).find((x) => x.type === "page" && x.url.includes(T.video) && !before.includes(x.id)) ?? (await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9371}/json/list`)).json()).find((x) => x.type === "page" && x.url.includes(T.video)), 15000, 500);
    if (!tab) return { observed: "no YouTube tab opened", ok: false };
    const yy = await attach((x) => x.id === tab.id);
    week.tab = { t: tab, y: yy };
    const ads = await settle(yy, "start on youtube");
    const c = await waitFor(async () => { const c = await card(yy); return c?.rows?.length && c.v && !c.v.ad ? c : null; }, 20000);
    await sleep(3000);
    const c2 = await card(yy);
    return { observed: { url: tab.url.replace(/^https:\/\/www\.youtube\.com/, ""), ads, sw: c2?.sw, session: c2?.session, timer: c2?.timer, t: c2?.v?.t, paused: c2?.v?.paused, text: c2?.text?.slice(0, 200) }, ok: !!c && c2.sw === "Unrush on" && c2.v?.paused === false && c2.timer !== READY && /\b1 of 2\b/.test(c2.text ?? "") };
  }, { shot: true });
  if (week.tab) {
    const yy = week.tab.y;
    await step(yy, "Let video 1 reach its end", "At the last move the card offers the next video (\"Next video: <title>\"); when video 1 ends, video 2 follows (after a short rest or at a click).", async () => {
      const cutA = await cutOf(yy, T.video);
      const last = cutA?.moves?.at(-1);
      if (!last) return { observed: "no cut", ok: false };
      // stand-in for practising the whole video: jump to 6 s before the last part ends
      await yy.ev(`document.querySelector("#movie_player video").currentTime = ${Math.max(0, last.end - 6)}`);
      trace.notes.push("week: seeked to 6 s before the last part's end instead of practising the whole video");
      const c = await waitFor(async () => { const c = await card(yy); return /Next video/.test(c?.text ?? "") ? c : null; }, 20000);
      return { observed: { text: (c ?? (await card(yy)))?.text?.slice(0, 220) }, ok: !!c };
    }, { shot: true });
    await step(yy, "Wait 40 s after the end, then click Next video if still here", "Video 2 opens with Unrush on and plays from its first move; the card says 2 of 2.", async () => {
      const list = async () => (await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9371}/json/list`)).json());
      let tab = await waitFor(async () => (await list()).find((x) => x.type === "page" && x.url.includes(T.video2)), 40000, 1000);
      const auto = !!tab;
      const before = await card(yy).catch(() => null);
      if (!tab) { await clickIn(yy, btnByText("Next video"), "Next video"); tab = await waitFor(async () => (await list()).find((x) => x.type === "page" && x.url.includes(T.video2)), 20000, 500); }
      week.auto = auto; week.beforeText = before?.text?.slice(0, 200);
      if (!tab) return { observed: "video 2 did not open", ok: false };
      const y2 = await attach((x) => x.id === tab.id);
      const ads = await settle(y2, "video 2");
      const c = await waitFor(async () => { const c = await card(y2); return c?.rows?.length ? c : (c?.status ? c : null); }, 20000);
      await sleep(3000);
      const c2 = await card(y2);
      week.second = y2;
      return { observed: { openedByItself: week.auto, cardBeforeClick: week.beforeText, ads, sw: c2?.sw, timer: c2?.timer, t: c2?.v?.t, paused: c2?.v?.paused, text: c2?.text?.slice(0, 200), message: c2?.status }, ok: !!c && c2.sw === "Unrush on" && c2.v?.paused === false && /\b2 of 2\b/.test(c2.text ?? "") };
    }, { shot: true });
  }
}

// ---- run ----
try {
  const hasKey = await resetStorage();
  trace.setup = { key: hasKey, width: T.width };
  let { t, y } = await openAndCut(T.video);
  if (T.intent === "week") {
    const c = await card(y);
    await week(y, t);
  } else {
    const cut = await switchOn(y, T.video);
    const c = await card(y);
    if (c.rows.length) {
      if (T.width !== 1536) await step(y, `Window ${T.width} px wide: is the card usable?`, "The card fits in the window; the list and its buttons can be reached.", async () => ({ observed: { cardBox: c.cardBox, viewport: c.viewport }, ok: c.cardBox && c.cardBox.r <= c.viewport.w + 1 && c.cardBox.l >= 0 && c.cardBox.b <= c.viewport.h + 1 }));
      if (T.intent === "slow") await slow(y, cut);
      if (T.intent === "repeat") await repeat(y, cut);
      if (T.intent === "skiptalk") await skiptalk(y, cut);
      if (T.intent === "save") ({ t, y } = await save(y, cut, T.video, t));
    } else {
      await step(y, `Try to ${T.intent}`, "Moves to work with", async () => ({ observed: { message: c.status ?? c.text?.slice(0, 300) }, ok: false }), { shot: true });
    }
  }
} catch (e) {
  trace.errors.push({ at: +((Date.now() - t0) / 1000).toFixed(1), text: "walker: " + String(e?.stack ?? e).slice(0, 400) });
}
trace.seconds = Math.round((Date.now() - t0) / 1000);
trace.firstFail = trace.steps.find((s) => s.ok === false)?.n ?? null;
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, `${T.id}.json`), JSON.stringify(trace, null, 1));
// close every tab this journey opened except one blank page
const list = await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9371}/json/list`)).json();
for (const x of list) if (x.type === "page" && !x.url.startsWith("about:blank")) await closeTab(x.id);
log("done", trace.seconds + "s", "first fail step", trace.firstFail);
process.exit(0);
