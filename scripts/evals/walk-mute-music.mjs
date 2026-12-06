// "Music instead of the video's sound" (2026-12-06): switches it on and off in Playback settings on a real
// YouTube video and measures what happens, silently.
// usage: CDP_PORT=<port> node scripts/evals/walk-mute-music.mjs <outdir> [videoId]
// Run against a headless Chrome from start.sh (--mute-audio: nothing reaches a speaker). Our sound never reaches the
// speakers either: each of our <audio> tracks is routed (createMediaElementSource) into an AnalyserNode that goes
// nowhere, and the chime's Web Audio is re-routed the same way; only levels, times and sources are read. The video's
// own mute flag is what is under test here, so it is not forced on, except in the "muted before" case.
// Writes off.png / on.png / waiting.png and mute-music.json into <outdir>.
import { writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, sleep } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/screenshots/mute-music";
const VIDEO = process.argv[3] ?? "vNyJuQuuMC8";
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
await mkdir(OUT, { recursive: true });

async function waitFor(fn, ms = 20000, every = 300) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(every); }
  return null;
}

// In the extension's world, before any AudioContext exists: whatever connects to the speakers goes to a silent meter.
const ROUTE = `(() => {
  if (window.__meterRouted) return true;
  window.__meterRouted = true;
  window.__meters = [];
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode) {
      const ctx = this.context;
      if (!ctx.__meter) { ctx.__meter = ctx.createAnalyser(); ctx.__meter.fftSize = 2048; window.__meters.push(ctx); }
      return connect.call(this, ctx.__meter, ...rest);
    }
    return connect.call(this, dest, ...rest);
  };
  // Our <audio> tracks: on their first play, into a silent meter of their own.
  window.__audios = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (this instanceof HTMLAudioElement && !this.__meter) {
      const ctx = new AudioContext();
      const src = ctx.createMediaElementSource(this);
      this.__meter = ctx.createAnalyser();
      this.__meter.fftSize = 2048;
      this.__ctx = ctx;
      src.connect(this.__meter);
      window.__audios.push(this);
    }
    return play.call(this);
  };
  return true;
})()`;
// Our tracks right now: the ones playing, with source file, volume, time and level (0 if the browser hides it).
const TRACKS = `(() => (window.__audios ?? []).filter((a) => !a.paused && a.src).map((a) => { const m = a.__meter; const x = new Float32Array(m.fftSize); m.getFloatTimeDomainData(x); let s = 0; for (const v of x) s += v * v; return { file: a.src.split("/").pop(), vol: +a.volume.toFixed(2), t: +a.currentTime.toFixed(1), ready: a.readyState, rms: +Math.sqrt(s / x.length).toFixed(4), ctx: a.__ctx.state }; }))()`;
// Loudest RMS over our meters right now (0 when no context exists or all are asleep).
const LEVEL = `(() => { let best = 0; for (const ctx of window.__meters ?? []) { if (ctx.state !== "running") continue; const a = new Float32Array(ctx.__meter.fftSize); ctx.__meter.getFloatTimeDomainData(a); let s = 0; for (const x of a) s += x * x; best = Math.max(best, Math.sqrt(s / a.length)); } return +best.toFixed(5); })()`;

const t = await newTab(`https://www.youtube.com/watch?v=${VIDEO}`);
const y = await waitFor(() => attach((x) => x.id === t.id), 10000);
await y.send("Page.enable");
await y.send("Page.bringToFront");
await y.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false });
const facts = { video: VIDEO, at: new Date().toISOString() };

// The music now: the tracks playing (none = silent).
const level = async () => y.xev(TRACKS);
const video = () => y.ev(`(() => { const v = document.querySelector("#movie_player video"); return v ? { muted: v.muted, t: +v.currentTime.toFixed(1), paused: v.paused, rate: v.playbackRate, ad: !!document.querySelector("#movie_player.ad-showing"), youtubeSays: document.querySelector("#movie_player .ytp-volume-panel")?.getAttribute("aria-valuetext") ?? null } : null; })()`);
const sw = () => y.ev(`(() => { const s = ${R}?.querySelector('[data-option="music"]'); const row = s?.closest(".pref"); return s ? { checked: s.getAttribute("aria-checked"), label: row?.querySelector(".pref-label")?.textContent, hint: row?.querySelector(".pref-hint")?.textContent, shown: !row.hidden && row.getClientRects().length > 0 } : null; })()`);
const moodShown = () => y.ev(`(() => { const m = ${R}?.querySelector(".seg.mood"); if (!m || m.hidden || !m.getClientRects().length) return false; return [...m.querySelectorAll("button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? " ✓" : "")).join(" · "); })()`);
const saved = async () => (await y.store("ownPace.musicInstead"))["ownPace.musicInstead"];
async function shoot(name) {
  const b = await y.box(".card");
  const pad = 16;
  const clip = { x: Math.max(0, b.l - pad), y: Math.max(0, b.t - pad), width: b.w + 2 * pad, height: b.h + 2 * pad };
  await y.shot(`${OUT}/${name}.png`, clip, 2 * clip.width);
}
async function switchOnFlowQ() {
  const label = await waitFor(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
  await y.xev(ROUTE);
  if (label === "FlowQ off") await y.ev(`${R}.querySelector('[role="switch"]').click()`);
  return !!(await waitFor(() => y.ev(`(() => { const b = ${R}?.querySelector(".prefs-btn"); return !!b && !b.hidden && b.getClientRects().length > 0; })()`), 60000));
}
async function openSettings() {
  if (await y.ev(`(() => { const v = ${R}?.querySelector(".settings-view"); return !!v && !v.hidden; })()`)) return;
  await y.clickSel(".prefs-btn");
  await sleep(600);
}
// A real (trusted) click on the switch: the browser's click rule for sound is met by it, as in real use.
const clickMusic = async () => { await y.clickSel('[data-option="music"]'); await sleep(400); };
await y.xev(ROUTE).catch(() => {});

facts.ready = await switchOnFlowQ();
await sleep(1500);
// Start my version so the video plays (my version opens at Ready, paused).
if (await y.ev(`!!${R}?.querySelector(".action.primary")`)) await y.ev(`${R}.querySelector(".action.primary").click()`);
await waitFor(async () => { const v = await video(); return v && !v.paused && v.t > 1; }, 30000);
await openSettings();

// 1. Off: the row, its words, no mood picker; the video's sound as it is.
facts.off = { switch: await sw(), moodPicker: await moodShown(), video: await video(), level: await level() };
await shoot("off");

// 2. On: muted through YouTube's button (its icon says Unmute), music measured on the meter, saved.
await clickMusic();
await sleep(1600);
facts.on = { switch: await sw(), moodPicker: await moodShown(), video: await video(), level: await level(), saved: await saved() };
await shoot("on");

// 3. Seek, speed change, back: the music keeps its level and the video stays muted.
await y.ev(`(() => { const v = document.querySelector("#movie_player video"); v.currentTime += 60; v.playbackRate = 1.5; return true; })()`);
await sleep(1200);
facts.afterSeekAndSpeed = { video: await video(), level: await level() };
await y.ev(`(() => { const v = document.querySelector("#movie_player video"); v.currentTime -= 30; v.playbackRate = 1; v.pause(); return true; })()`);
await sleep(2400);
// 2026-12-06: the music plays only while the video plays, so paused (past the 0.7 s grace and the fade) it is silent.
facts.whilePaused = { video: await video(), level: await level() };
await y.ev(`document.querySelector("#movie_player video").play()`);
await sleep(1600);
facts.afterPlayAgain = { video: await video(), level: await level() };

// 3b. "Calm · Upbeat": the other kind blends in (about 2 s) and is remembered for this video.
facts.title = await y.ev(`document.title`);
const other = await y.ev(`(() => { const b = [...${R}.querySelectorAll(".seg.mood button")].find((b) => b.getAttribute("aria-pressed") !== "true"); return b?.dataset.mood ?? null; })()`);
if (other) {
  await y.clickSel(`.seg.mood button[data-mood="${other}"]`);
  await sleep(1000);
  facts.kindSwitch = { to: other, midBlend: await level() };
  await sleep(2000);
  facts.kindSwitch.after = await level();
  facts.kindSwitch.chips = await moodShown();
  facts.kindSwitch.saved = await y.store("ownPace.musicKind");
  await shoot("on-other-kind");
}

// 4. Off again: the sound comes back exactly as it was and the music fades to nothing.
await clickMusic();
facts.offAgain = { switch: await sw(), video: await video(), levelAt400ms: await level(), saved: await saved() };
await sleep(1800);
facts.offAgain.levelAfter2s = await level();

// 5. The person unmutes YouTube by hand while it is on: the switch goes off and the music stops.
await clickMusic();
await sleep(1200);
const before = await video();
const mb = await y.ev(`(() => { const b = document.querySelector("#movie_player .ytp-mute-button"); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
if (mb && mb.w > 0) {
  await y.move(mb.x, mb.y);
  await sleep(300);
  await y.click(mb.x, mb.y);
} else {
  await y.ev(`document.querySelector("#movie_player").focus()`);
  await y.key("m", "KeyM", 77, "m");
}
await sleep(1800);
facts.unmuteByHand = { mutedBefore: before?.muted, how: mb && mb.w > 0 ? "click on YouTube's mute button" : "m key", switch: await sw(), video: await video(), level: await level(), saved: await saved() };

// 6. Muted before by the person: on, then off, leaves it muted.
await y.ev(`(() => { const b = document.querySelector("#movie_player .ytp-mute-button"); const v = document.querySelector("#movie_player video"); if (!v.muted) b.click(); return v.muted; })()`);
await clickMusic();
await sleep(800);
await clickMusic();
await sleep(400);
facts.mutedBefore = { video: await video(), switch: await sw() };
await y.ev(`(() => { const b = document.querySelector("#movie_player .ytp-mute-button"); const v = document.querySelector("#movie_player video"); if (v.muted) b.click(); return v.muted; })()`);

// 7. Saved for the next page: on, reload. FlowQ comes back on; with no click yet the music waits and the teacher
// is still heard; the first click starts the music and mutes the video.
await clickMusic();
await sleep(800);
facts.beforeReload = { saved: await saved(), video: await video() };
await y.send("Page.reload");
await sleep(3000);
facts.afterReload = { ready: await switchOnFlowQ() };
await sleep(2000);
// An ad may play first: nothing of ours during it (no music, the mute left alone). Then wait for it to end.
facts.afterReload.duringAd = await y.ev(`!!document.querySelector("#movie_player.ad-showing")`) ? { switch: await sw(), video: await video(), level: await level() } : "no ad";
facts.afterReload.adEnded = !!(await waitFor(() => y.ev(`!document.querySelector("#movie_player.ad-showing")`), 120000, 1000));
await sleep(2000);
await openSettingsQuiet();
async function openSettingsQuiet() {
  // A script click: no user gesture, so the music must still be waiting.
  await y.ev(`(() => { const v = ${R}?.querySelector(".settings-view"); if (v && v.hidden) ${R}.querySelector(".prefs-btn").click(); return true; })()`);
  await sleep(600);
}
facts.afterReload.waiting = { switch: await sw(), video: await video(), level: await level(), activated: await y.ev(`navigator.userActivation.hasBeenActive`) };
await shoot("waiting");
const title = await y.box(".settings-title");
if (title) await y.click(title.x, title.y);
await sleep(1600);
facts.afterReload.afterClick = { switch: await sw(), video: await video(), level: await level() };

// 8. Switching FlowQ off: the music stops and the sound comes back.
await y.ev(`${R}.querySelector('[role="switch"]').click()`);
await sleep(1800);
facts.flowqOff = { video: await video(), level: await level(), saved: await saved() };

// Leave the saved choice off for whoever uses this profile next (it is a fresh profile anyway).
await y.xev(`chrome.storage.local.set({ "ownPace.musicInstead": false }).then(() => true)`);
await writeFile(`${OUT}/mute-music.json`, JSON.stringify(facts, null, 2));
console.log(JSON.stringify(facts, null, 2));
y.close();
process.exit(0);
