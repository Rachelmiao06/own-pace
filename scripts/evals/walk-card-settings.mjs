// Card settings view (2026-12-05): opens a video, switches FlowQ on, and shoots the card in the follow-along view,
// in the settings view (the gear), and in the settings view at a short window where only the list scrolls.
// usage: CDP_PORT=<port> node scripts/evals/walk-card-settings.mjs <outdir> [prefix] [videoId]
// Run against a headless Chrome from start.sh (muted). Writes <prefix>-*.png and <prefix>.json into <outdir>.
import { writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, sleep } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/evals/card-settings";
const PREFIX = process.argv[3] ?? "after";
const VIDEO = process.argv[4] ?? "vNyJuQuuMC8";
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
await mkdir(OUT, { recursive: true });

async function waitFor(fn, ms = 20000, every = 300) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(every); }
  return null;
}

const t = await newTab(`https://www.youtube.com/watch?v=${VIDEO}`);
const y = await waitFor(() => attach((x) => x.id === t.id), 10000);
await y.send("Page.enable");
await y.send("Page.bringToFront");
const W = 1280;
await y.send("Emulation.setDeviceMetricsOverride", { width: W, height: 900, deviceScaleFactor: 2, mobile: false });
// Silence: the page is muted by start.sh; mute the element too.
const sw = await waitFor(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) v.muted = true; return true; })()`);
const facts = { video: VIDEO, switchBefore: sw };
// The off pill can sit unseen in the player's corner (YouTube's autohide); a script click is enough to switch on.
if (sw === "FlowQ off") await y.ev(`${R}.querySelector('[role="switch"]').click()`);
// Ready: the gear shows once the card has a version to set.
facts.ready = !!(await waitFor(() => y.ev(`(() => { const b = ${R}?.querySelector(".prefs-btn"); return !!b && !b.hidden && b.getClientRects().length > 0; })()`), 60000));
await sleep(1500);
await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) { v.muted = true; v.pause(); } return true; })()`);

const cardBox = () => y.box(".card");
const pageScroll = () => y.ev(`({ x: scrollX, y: scrollY })`);
async function shoot(name) {
  const b = await cardBox();
  const pad = 16;
  const clip = { x: Math.max(0, b.l - pad), y: Math.max(0, b.t - pad), width: b.w + 2 * pad, height: b.h + 2 * pad };
  await y.shot(`${OUT}/${PREFIX}-${name}.png`, clip, 2 * clip.width);
  return { l: Math.round(b.l), t: Math.round(b.t), w: Math.round(b.w), h: Math.round(b.h) };
}
const listMetrics = () => y.ev(`(() => { const r = ${R}; const s = r.querySelector(".settings-scroll") ?? r.querySelector(".prefs"); if (!s) return null; return { scrollH: s.scrollHeight, clientH: s.clientHeight, overflows: s.scrollHeight > s.clientHeight, scrollbarW: s.offsetWidth - s.clientWidth }; })()`);
const visible = (sel) => y.ev(`(() => { const e = ${R}?.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);

facts.follow = await shoot("follow");
// "Add to my week" (was Schedule) opens the same compact day picker; a second click closes it.
await y.ev(`${R}.querySelector(".schedule-btn").click()`);
await sleep(500);
facts.addToWeek = await y.ev(`(() => { const r = ${R}; const b = r.querySelector(".schedule-btn"); const p = r.querySelector(".week-picker"); return { label: b.textContent.trim(), expanded: b.getAttribute("aria-expanded"), pickerShown: !p.hidden && p.getClientRects().length > 0, days: p.querySelectorAll(".picker-day").length, range: r.querySelector(".picker-range")?.textContent }; })()`);
await shoot("add-to-week");
await y.ev(`${R}.querySelector(".schedule-btn").click()`);
await sleep(400);
await y.clickSel(".prefs-btn");
await sleep(600);
facts.settings = await shoot("settings");
facts.settingsList = await listMetrics();
facts.heightKept = facts.settings.h === Math.max(facts.follow.h, 380);
facts.backVisible = await visible(".settings-back");
facts.closeVisible = await visible(".settings-head .close-btn");

// A short window: the card is capped by the window; only the list scrolls.
await y.send("Emulation.setDeviceMetricsOverride", { width: W, height: 440, deviceScaleFactor: 2, mobile: false });
await sleep(800);
facts.small = await shoot("settings-small");
facts.smallList = await listMetrics();
await y.ev(`(() => { const s = ${R}.querySelector(".settings-scroll"); if (s) s.scrollTop = s.scrollHeight; return true; })()`);
await sleep(300);
facts.smallScrolled = await shoot("settings-small-scrolled");
facts.smallBackVisible = await visible(".settings-back");
facts.smallCloseVisible = await visible(".settings-head .close-btn");
facts.pageScrollWhileSmall = await pageScroll();

await y.send("Emulation.setDeviceMetricsOverride", { width: W, height: 900, deviceScaleFactor: 2, mobile: false });
await sleep(500);
if (await visible(".settings-back")) {
  await y.clickSel(".settings-back");
  await sleep(500);
  facts.afterBack = await shoot("follow-again");
  facts.backReturns = await visible(".week-row");
  facts.heightAfterBack = facts.afterBack.h;
}
// Playing: Start, then the now-playing block (name, time left, Up next, timeline) at a tall and a short window.
// "Up next" must end above the timeline's top edge at both.
const gap = () => y.ev(`(() => { const r = ${R}; const n = r.querySelector(".next-line"); const t = r.querySelector(".timeline"); if (!n || !t || !n.getClientRects().length) return null; return { upNext: n.textContent.trim(), gapPx: Math.round(t.getBoundingClientRect().top - n.getBoundingClientRect().bottom) }; })()`);
if (await visible(".action.primary")) {
  await y.ev(`${R}.querySelector(".action.primary").click()`);
  await waitFor(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); return !!v && !v.paused && v.currentTime > 1; })()`), 30000);
  await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) v.muted = true; return true; })()`);
  await waitFor(() => gap(), 10000);
  facts.playing = await shoot("playing");
  facts.playingGap = await gap();
  for (const [name, h] of [["playing-short", 560], ["playing-narrow", 560]]) {
    if (name === "playing-narrow") await y.send("Emulation.setDeviceMetricsOverride", { width: 760, height: h, deviceScaleFactor: 2, mobile: false });
    else await y.send("Emulation.setDeviceMetricsOverride", { width: W, height: h, deviceScaleFactor: 2, mobile: false });
    await sleep(800);
    facts[name] = await shoot(name);
    facts[name + "Gap"] = await gap();
  }
  await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) v.pause(); return true; })()`);
}
await writeFile(`${OUT}/${PREFIX}.json`, JSON.stringify(facts, null, 2));
console.log(JSON.stringify(facts, null, 2));
y.close();
