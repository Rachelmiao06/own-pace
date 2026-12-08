// Chrome Web Store screenshots (1280×800) of the real extension, 2026-12-06.
// usage: CDP_PORT=9583 scripts/evals/start.sh <workdir> 1280 800, then
//        CDP_PORT=9583 node scripts/demo/store-shots.mjs <outDir> [yt|week|all]
//        then node scripts/demo/store-frame.mjs <outDir> docs/store/screenshots (adds the headline frame)
// YouTube is shown in its dark theme (2026-12-08, Rachel's pick). Each page is also kept at full 2× size in
// <outDir>/raw/, which store-frame.mjs uses so the framed picture stays sharp.
// Headless Chrome for Testing from start.sh only (muted, fresh profile, own port), never Rachel's Chrome. Every
// <video> is muted too. The class is Action Jacquelyn's "30 Min Intense Full Body Strength - HIIT Workout" (CC BY;
// Rachel 2026-12-08: a HIIT class rather than the yoga one); its cut comes from
// scripts/evals/fixtures/cut-jacquelyn-G06CplT0MO8-2026-12-08.json, so no cut server call is made. My Week is seeded
// in chrome.storage.local with that class and Action Jacquelyn's "12 Min Daily Stretch Routine" (CC BY) only.
// Pages are drawn at 2× device scale and saved downscaled to 1280×800 RGB PNG (no alpha).
import { readFile, mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { attach, newTab, closeTab, sleep, targets } from "../evals/lib.mjs";

const OUT = process.argv[2] ?? "docs/store/screenshots";
const PHASE = process.argv[3] ?? "all";
await mkdir(OUT, { recursive: true });
const W = 1280, H = 800;
const A = "G06CplT0MO8"; // Action Jacquelyn, HIIT, CC BY
const TITLE = "30 Min Intense Full Body Strength - HIIT Workout (No Equipment + No Repeats)", CHANNEL = "Action Jacquelyn", SECS = 1838;
const B = "JhzUnwii3MU"; // Action Jacquelyn, CC BY
const cuts = JSON.parse(await readFile(new URL("../evals/fixtures/cut-jacquelyn-G06CplT0MO8-2026-12-08.json", import.meta.url), "utf8"));
// The moves the shots edit: 1 is slowed and copied, 2 skipped, 3 dragged to the top (and starts My version).
const MV = cuts[`ownPace.cut.${A}`].moves, [M1, M2, M3] = [MV[1].name, MV[2].name, MV[3].name];
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
// YouTube kept to the player, title and channel line: no recommendations, comments, description or watermark.
const HIDE = (await readFile(new URL("hide.css", import.meta.url), "utf8")) +
  "\nytd-watch-metadata #description, ytd-watch-metadata #bottom-row, .ytp-watermark, .iv-branding, .annotation, .ytp-pause-overlay, .ytp-chrome-top, ytd-mealbar-promo-renderer, tp-yt-paper-dialog, tp-yt-iron-overlay-backdrop { display: none !important; }";

async function save(p, name) {
  const r = await p.send("Page.captureScreenshot", { format: "png" });
  const tmp = `${OUT}/.${name}.raw.png`;
  const { writeFile } = await import("node:fs/promises");
  await writeFile(tmp, Buffer.from(r.result.data, "base64"));
  await mkdir(`${OUT}/raw`, { recursive: true });
  await writeFile(`${OUT}/raw/${name}.png`, Buffer.from(r.result.data, "base64"));
  execFileSync("python3", ["-c", `import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGB")\nim = im.resize((${W}, ${H}), Image.LANCZOS)\nim.save(sys.argv[2], optimize=True)`, tmp, `${OUT}/${name}.png`]);
  await rm(tmp);
  console.log("saved", `${OUT}/${name}.png`);
}
const until = async (fn, ms = 30000, every = 300) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(every); } return null; };

async function youtube() {
  let t, y;
  const freshTab = async () => {
    if (y) { y.close(); await closeTab(t.id); }
    t = await newTab("about:blank");
    y = await attach((x) => x.id === t.id);
    await y.send("Page.enable");
    await y.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
    // YouTube follows the device theme when signed out: ask for dark. FitQ's card keeps its own white look.
    await y.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await y.send("Page.addScriptToEvaluateOnNewDocument", { source: `;(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(HIDE)}; const add = () => (document.head || document.documentElement).appendChild(s); if (document.documentElement) add(); else addEventListener("DOMContentLoaded", add); })();` });
  };
  await freshTab();
  const mute = () => y.ev(`(() => { document.querySelectorAll("video").forEach(v => v.muted = true); return 1; })()`);
  const tap = async (label) => {
    const b = await y.ev(`(() => { const e = [...${R}.querySelectorAll("button, a, [role=button], [role=switch]")].filter(e => e.getClientRects().length).find(e => (e.getAttribute("aria-label") || e.textContent).trim().startsWith(${JSON.stringify(label)})); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    if (!b) throw new Error("not on the card: " + label);
    await y.click(b[0], b[1]); await sleep(700);
  };
  const open = async (START) => {
    await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${A}&t=${START}s` });
    await sleep(6000);
    for (let i = 0; i < 120; i++) {
      await mute();
      if (!(await y.ev(`!!document.querySelector("#movie_player.ad-showing")`))) break;
      const s = await y.ev(`(() => { const b = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button"); if (!b) return null; const r = b.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`);
      if (s) await y.click(s[0], s[1]);
      await sleep(1000);
    }
    await mute();
    const ok = await until(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (!v) return false; v.muted = true; if (v.paused) v.play(); return v.readyState >= 3 && v.currentTime > ${START} && !document.querySelector(".ytp-error"); })()`), 30000);
    // YouTube's header and button icons sometimes arrive late: wait until every one has its drawing.
    const icons = await until(() => y.ev(`(() => { const all = [...document.querySelectorAll("ytd-masthead yt-icon, ytd-watch-metadata yt-icon, ytd-watch-metadata .yt-spec-button-shape-next__icon")].filter(e => e.getClientRects().length); return all.length > 4 && all.every(e => e.querySelector("svg, img")); })()`), 20000);
    console.log("opened at", START, { ok: !!ok, icons: !!icons });
    return ok && icons;
  };
  // Fresh storage with the class's cut remembered (no cut server call) and the edit tip already seen.
  await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${A}` });
  await sleep(5000);
  await y.xev(`chrome.storage.local.get(null).then(s => chrome.storage.local.remove(Object.keys(s).filter(k => k !== "ownPace.installId"))).then(() => chrome.storage.local.set(${JSON.stringify({ ...cuts, "ownPace.editTipSeen": true })}))`);
  let played = false;
  for (let i = 0; i < 3 && !played; i++) { if (i) await freshTab(); played = !!(await open(Math.round(MV[3].start) + 10)); } // inside move 3
  if (!played) throw new Error("the video did not play");
  await sleep(2500);
  await y.ev(`document.querySelector("#movie_player video").pause()`);
  await y.ev(`scrollTo(0, 0)`);
  const sw = await until(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
  if (/off$/.test(sw ?? "")) await y.ev(`${R}.querySelector('[role="switch"]').click()`);
  await until(async () => (await y.card())?.rows?.length > 0, 60000);
  await sleep(2500);
  await y.move(640, 760); await sleep(3500);
  await y.move(450, 300); await sleep(700); // over the player, so YouTube's controls show and it reads as YouTube
  console.log("ready:", JSON.stringify(await y.card()).slice(0, 300));
  await save(y, "1-split-into-moves");

  // 2. Edit moves: 0.75× and a copy of move 1, move 2 skipped, move 3 dragged to the top.
  await tap("Edit moves");
  await y.ev(`${R}.querySelector(".hint-close")?.click()`);
  await tap(`Speed, duplicate or skip ${M1}`);
  await tap(`Speed for this move: ${M1}`);
  await tap("0.75×");
  await y.key("Escape", "Escape", 27); await sleep(400);
  await tap(`Duplicate move: ${M1}`); await sleep(600);
  await tap(`Speed, duplicate or skip ${M2}`);
  await tap(`Skip move: ${M2}`); await sleep(600);
  // Let the "skipped · Undo" note fade, so it does not lie over Start in the picture.
  await until(async () => { const c = await y.card(); return !c.notice && !c.ack; }, 15000);
  await sleep(600);
  // the copy's own ⋯ open, so its speed chip and Duplicate show
  await tap(`Speed, duplicate or skip ${M1}`);
  const grip = (id) => y.ev(`(() => { const e = ${R}.querySelector('li.erow[data-id="${id}"] .grip'); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  const [gx, gy] = await grip("s3");
  const [, ty] = await grip("s0");
  await y.move(gx, gy); await sleep(100); await y.down(gx, gy);
  const ey = ty - 10;
  for (let i = 1; i <= 16; i++) { await y.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: gx + 2, y: gy + ((ey - gy) * i) / 16, button: "left", buttons: 1 }); await sleep(40); }
  await sleep(500);
  await save(y, "2-edit-moves");
  await y.up(gx + 2, ey); await sleep(900);
  console.log("edited:", JSON.stringify((await y.card()).rows.slice(0, 6).map((r) => `${r.name} ${r.tags} ${r.st}`)));

  // 3. Saved as My version, with Pause after each move, Music and the on-screen timer on; then it plays.
  await tap("Done editing");
  await y.clickSel(".pref-save"); await sleep(1200);
  await y.clickSel(".prefs-btn"); await sleep(800);
  for (const n of ["Pause after each move", "Music instead", "On-screen timer"]) await tap(n);
  await tap("Back to the moves");
  // A long pause breaks YouTube's stream in this browser, and a second load in the same tab leaves YouTube's icons
  // blank: open the class again in a new tab, at the move My version starts with.
  played = false;
  for (let i = 0; i < 3 && !played; i++) { await freshTab(); played = !!(await open(Math.round(MV[3].start) + 1)); }
  if (!played) throw new Error("the video did not play again");
  const sw2 = await until(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
  if (/off$/.test(sw2 ?? "")) await y.ev(`${R}.querySelector('[role="switch"]').click()`);
  await until(async () => (await y.card())?.rows?.length > 0, 30000);
  console.log("reopened:", JSON.stringify(await y.card()).slice(0, 300));
  // It plays My version from its first move on its own; Playback settings open beside it, the timer on the video.
  await y.ev(`scrollTo(0, 0)`);
  await until(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); v.muted = true; return !v.paused && v.readyState >= 3; })()`), 20000);
  // Sometimes the card opens Ready instead of playing on its own: then press Start, as a person would.
  if ((await y.card())?.primary) {
    await y.clickSel(".action.primary");
    await sleep(2500);
  }
  await until(async () => (await y.card())?.rows?.some((r) => r.st === "current"), 15000);
  console.log("now:", JSON.stringify(await y.card()).slice(0, 200));
  await y.clickSel(".prefs-btn");
  await mute();
  await y.move(640, 760); await sleep(3000);
  await y.move(450, 300); await sleep(700); // YouTube's controls showing
  console.log("playing:", JSON.stringify(await y.card()).slice(0, 400));
  await save(y, "3-my-version-playing");
  y.close();
  await closeTab(t.id);
}

async function week() {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const monday = new Date(); monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7)); // the coming Monday
  const day = (n) => { const d = new Date(monday); d.setDate(d.getDate() + n); return iso(d); };
  const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  const src = (id, title, channel, secs) => ({ videoId: id, title, channel, durationSeconds: secs, thumbnailUrl: thumb(id), cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
  const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });
  const wk = {
    format: 1, unscheduled: [], playlists: {}, goals: {},
    sources: { [A]: src(A, TITLE, CHANNEL, SECS), [B]: src(B, "12 Min Daily Stretch Routine (Improve Full Body Flexibility)", "Action Jacquelyn", 732) },
    sessions: { s1: S("s1", TITLE, [A]), s2: S("s2", "12 Min Daily Stretch Routine (Improve Full Body Flexibility)", [B]), s3: S("s3", "Morning routine", [B, A]) },
    occurrences: [
      { id: "o1", sessionId: "s3", date: day(0), startTime: "07:30" },
      { id: "o2", sessionId: "s1", date: day(2), startTime: "18:00" },
      { id: "o5", sessionId: "s2", date: day(3), startTime: "07:30" },
      { id: "o3", sessionId: "s2", date: day(4), startTime: "07:30" },
      { id: "o4", sessionId: "s1", date: day(5), startTime: "10:00" },
    ],
  };
  // The saved version: the same edits as the YouTube shots (move 3 first, move 1 at 0.75× twice, move 2
  // skipped).
  const m = cuts[`ownPace.cut.${A}`].moves;
  const steps = m.map((move, i) => ({ id: `s${i}`, move, removed: i === 2, speed: i === 1 ? 0.75 : 1, copyOf: null }));
  steps.splice(2, 0, { id: "s31", move: m[1], removed: false, speed: 0.75, copyOf: "s1" });
  const lunge = steps.splice(steps.findIndex((s) => s.id === "s3"), 1)[0];
  steps.unshift(lunge);
  const stored = { "unrush.week": wk, ...cuts, [`ownPace.version.${A}`]: { format: 2, videoId: A, steps } };

  let extId = "";
  for (const s of (await targets()).filter((t) => t.type === "service_worker" || t.url.startsWith("chrome-extension://"))) {
    const x = s.url.split("/")[2];
    const r = await newTab(`chrome-extension://${x}/week.html`); await sleep(800);
    const p = await attach((t) => t.id === r.id);
    const ok = await p.ev(`!!document.getElementById("my-week")`).catch(() => false);
    p.close(); await closeTab(r.id);
    if (ok) { extId = x; break; }
  }
  if (!extId) { // its service worker is asleep: ask chrome://extensions
    const r = await newTab("chrome://extensions"); await sleep(1200);
    const p = await attach((t) => t.id === r.id);
    extId = await p.ev(`chrome.developerPrivate.getExtensionsInfo().then(l => l.find(e => e.name === "FitQ")?.id ?? "")`);
    p.close(); await closeTab(r.id);
  }
  if (!extId) throw new Error("extension not found");
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
  await p.send("Page.enable");
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` }); await sleep(900);
  await p.ev(`chrome.storage.local.get(null).then(s => chrome.storage.local.remove(Object.keys(s).filter(k => k !== "ownPace.installId"))).then(() => chrome.storage.local.set(${JSON.stringify(stored)}))`);
  await sleep(400);
  await p.ev(`localStorage.clear(); localStorage.setItem("unrush.calendarOpen", "1"); localStorage.setItem("unrush.libraryOpen", "1"); true`);
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html#my-week&date=${day(0)}` }); await sleep(2500);
  await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);
  const rect = (sel) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[0]; if (!e) return null; e.scrollIntoView({block:"nearest"}); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  const press = async (sel) => { const b = await rect(sel); if (!b) throw new Error("nothing at " + sel); await p.click(b.x, b.y); await sleep(800); };
  // 4. The week with the Library pane beside it, showing the Wednesday class's details: My version and its edits.
  await press('.wk-card[data-id="o2"] .wk-version-pill');
  await p.move(1270, 790); await sleep(600);
  await save(p, "4-my-week");
  // 5. Open on phone: the QR code of that workout's phone link.
  await press(".mw-open-phone"); await sleep(800);
  await p.move(1270, 790); await sleep(400);
  await save(p, "5-open-on-phone");
  p.close(); await closeTab(r.id);
}

if (PHASE === "yt" || PHASE === "all") await youtube();
if (PHASE === "week" || PHASE === "all") await week();
process.exit(0);
