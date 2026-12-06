// Motion clips (2026-12-06, the motion pass): records the key moments as GIFs at real speed — the card opening, a
// press on "Skip the talking" and its swap to "✓ Talking skipped", the settings view opening from the gear, My Week's ⋯ menu opening from its
// trigger, and the My version list opening.
// How: CDP's Animation.setPlaybackRate slows every CSS animation and transition 10×, a screenshot is taken as fast as
// the page allows, and each frame is shown for a tenth of the real time between shots, so the GIF plays at true speed.
// usage: CDP_PORT=<port> node scripts/evals/walk-motion.mjs <outdir> <prefix> [videoId]
// Run against a headless Chrome from start.sh (muted, fresh profile, own CDP port), never Rachel's Chrome.
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/screenshots/motion-polish";
const PREFIX = process.argv[3] ?? "after";
const VIDEO = process.argv[4] ?? "vNyJuQuuMC8";
const ONLY = process.argv[5] ? process.argv[5].split(",") : null; // record only these clips (names), optional
const SLOW = 0.1;
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
await mkdir(OUT, { recursive: true });
const seen = {};

async function waitFor(fn, ms = 20000, every = 300) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(every); }
  return null;
}

/** Records `clip` while `act` runs (its own waits are in real, slowed time), plus `tail` ms after; writes <name>.gif. */
async function record(p, name, clip, act, tail = 2500, width = 480) {
  if (ONLY && !ONLY.includes(name)) { await act(); await sleep(800); return null; }
  const dir = `${OUT}/.frames-${PREFIX}-${name}`;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await p.send("Animation.enable");
  await p.send("Animation.setPlaybackRate", { playbackRate: SLOW });
  const frames = [];
  let done = false;
  const grab = (async () => {
    while (!done) {
      const r = await p.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } });
      const at = Date.now();
      const file = `${dir}/${String(frames.length).padStart(4, "0")}.png`;
      await writeFile(file, Buffer.from(r.result.data, "base64"));
      frames.push({ file, at });
    }
  })();
  await sleep(600);
  await act();
  await sleep(tail);
  done = true;
  await grab;
  await p.send("Animation.setPlaybackRate", { playbackRate: 1 });
  // Each frame lasts a tenth of the real gap to the next one; the last one holds a moment.
  const lines = [];
  frames.forEach((f, i) => {
    const next = frames[i + 1];
    const secs = next ? ((next.at - f.at) * SLOW) / 1000 : 0.8;
    lines.push(`file '${f.file.split("/").pop()}'`, `duration ${secs.toFixed(4)}`);
  });
  lines.push(`file '${frames.at(-1).file.split("/").pop()}'`);
  await writeFile(`${dir}/list.txt`, lines.join("\n"));
  const gif = `${OUT}/${PREFIX}-${name}.gif`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`,
    "-vf", `fps=50,scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`,
    "-loop", "0", gif]);
  await rm(dir, { recursive: true, force: true });
  seen[name] = { frames: frames.length };
  return gif;
}
const around = (b, padX = 24, padY = 24) => ({ x: Math.max(0, Math.round(b.l - padX)), y: Math.max(0, Math.round(b.t - padY)), width: Math.round(b.w + 2 * padX), height: Math.round(b.h + 2 * padY) });

// ---------- My Week (no YouTube: seeded storage, chrome.tabs.create recorded) ----------
const cuts = JSON.parse(await readFile(new URL("./fixtures/cuts-2026-12-06.json", import.meta.url), "utf8"));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const base = new Date();
base.setDate(base.getDate() + ((8 - base.getDay()) % 7 || 7) + 2); // next Wednesday
const day = (n) => { const d = new Date(base); d.setDate(d.getDate() + n); return iso(d); };
const A = "Ef6LwAaB3_E";
const src = (id, title, secs) => ({ videoId: id, title, channel: "Teacher", durationSeconds: secs, thumbnailUrl: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const week = {
  format: 1, unscheduled: [], playlists: {}, goals: {},
  sources: { [A]: src(A, "5 Min Daily Stretch", 407) },
  sessions: { s1: { id: "s1", name: "5 Min Daily Stretch", sourceIds: [A], updatedAt: "2026-12-04T10:00:00Z" } },
  occurrences: [{ id: "o1", sessionId: "s1", date: day(0) }],
};
const cutA = cuts[`ownPace.cut.${A}`];
const steps = cutA.moves.map((move, i) => ({ id: `s${i}`, move, removed: i === 0, speed: i === 2 ? 0.75 : 1, copyOf: null }));
const stored = { "unrush.week": week, [`ownPace.cut.${A}`]: cutA, [`ownPace.version.${A}`]: { format: 2, videoId: A, steps } };

let extId = "";
for (const s of (await targets()).filter((t) => t.type === "service_worker" || t.url.startsWith("chrome-extension://"))) {
  const x = s.url.split("/")[2];
  const r = await newTab(`chrome-extension://${x}/week.html`);
  await sleep(700);
  const p = await attach((t) => t.id === r.id);
  const ok = await p.ev(`!!document.getElementById("my-week")`).catch(() => false);
  p.close(); await closeTab(r.id);
  if (ok) { extId = x; break; }
}
if (!extId) throw new Error("extension not found");

{
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  await p.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await p.send("Page.enable");
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
  await sleep(900);
  await p.ev(`localStorage.clear(); chrome.storage.local.clear().then(() => chrome.storage.local.set(${JSON.stringify(stored)}))`);
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html?walk=1#my-week&date=${day(0)}` });
  await sleep(1800);
  await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);
  const rect = (sel) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[0]; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, t: b.y, w: b.width, h: b.height }; })()`);

  // ⋯ on the day card: the menu grows from the ⋯ it came from.
  const card = await rect('.wk-card[data-id="o1"]');
  await p.move(card.x, card.y);
  await sleep(500);
  const more = await rect('.wk-card[data-id="o1"] .wk-more');
  seen.weekMore = !!more;
  await record(p, "week-menu", { x: Math.max(0, Math.round(more.x - 400)), y: Math.max(0, Math.round(card.t - 16)), width: 440, height: 260 }, async () => {
    await p.move(more.x, more.y); await p.down(more.x, more.y); await sleep(1500); await p.up(more.x, more.y);
  }, 4000, 440);
  seen.menuItems = await p.ev(`[...document.querySelectorAll("#mw-menu [role=menuitem], #mw-menu .mw-menu-item")].map(e => e.textContent.trim())`);
  await p.key("Escape", "Escape", 27);
  await sleep(400);

  // My version: the pill opens the details; the chevron then opens and closes the list of changes.
  const pill = await rect('.wk-card[data-id="o1"] .wk-version-pill');
  if (pill) {
    await p.click(pill.x, pill.y);
    await sleep(900);
    const chev = await rect(".mw-version-chevron");
    if (chev) {
      if ((await p.ev(`document.querySelector(".mw-version-chevron").getAttribute("aria-expanded")`)) === "true") { await p.click(chev.x, chev.y); await sleep(800); }
      const facts = await rect(".mw-detail-facts");
      await record(p, "week-version", { x: Math.max(0, Math.round(facts.l - 16)), y: Math.max(0, Math.round(facts.t - 16)), width: 480, height: 240 }, async () => {
        await p.move(chev.x, chev.y); await p.down(chev.x, chev.y); await sleep(1200); await p.up(chev.x, chev.y);
      }, 4000);
      seen.versionOpen = await p.ev(`document.querySelector(".mw-version-chevron").getAttribute("aria-expanded")`);
    }
  }
  p.close(); await closeTab(r.id);
}

// ---------- The card on YouTube ----------
{
  const t = await newTab(`https://www.youtube.com/watch?v=${VIDEO}`);
  const y = await waitFor(() => attach((x) => x.id === t.id), 10000);
  await y.send("Page.enable");
  await y.send("Page.bringToFront");
  await y.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const sw = await waitFor(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
  await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) { v.muted = true; v.pause(); } return true; })()`);
  seen.switchBefore = sw;
  // The card opening: switch on once to learn where the card stands, off again, then record switching on.
  const flip = () => y.ev(`${R}.querySelector('[role="switch"]').click()`);
  if (sw === "FlowQ off") await flip();
  seen.ready = !!(await waitFor(() => y.ev(`(() => { const b = ${R}?.querySelector(".edit-moves-btn"); return !!b && !b.hidden && b.getClientRects().length > 0; })()`), 60000));
  await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) { v.muted = true; v.pause(); } return true; })()`);
  await sleep(1200);
  const cardBox = await y.box(".card");
  if (cardBox) {
    await flip();
    await sleep(1200);
    await record(y, "card-open", around(cardBox, 16, 16), async () => { await flip(); }, 3500, 420);
    await sleep(1500);
    await y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (v) { v.muted = true; v.pause(); } return true; })()`);
  }
  if (seen.ready) {
    // Press and hold "Skip the talking", release: it gives under the finger, then its words swap to "✓ Talking skipped".
    const b = await y.box(".talk-chip");
    const h = (await y.box(".list-head")) ?? b;
    await record(y, "card-talk-swap", { x: Math.round(h.l - 16), y: Math.round(h.t - 12), width: Math.round(h.w + 32), height: Math.round(h.h + 24) }, async () => {
      await y.move(b.x, b.y); await y.down(b.x, b.y); await sleep(1800); await y.up(b.x, b.y);
    }, 3500, 420);
    seen.talkLabel = await y.ev(`${R}.querySelector(".talk-chip").textContent.trim()`);
    // The gear: the card turns into its settings view, growing from the gear's corner.
    await sleep(800);
    const cardNow = await y.box(".card");
    const gear = await y.box(".prefs-btn");
    if (gear) {
      await record(y, "card-settings", around(cardNow, 16, 16), async () => { await y.click(gear.x, gear.y); }, 3500, 420);
      seen.settings = await y.ev(`!${R}.querySelector(".settings-view").hidden`);
    }
  }
  y.close(); await closeTab(t.id);
}
console.log(JSON.stringify(seen, null, 1));
