// My Week resize polish (2026-12-06, Rachel: "the calendar doesn't feel smooth while I drag the divider, the text
// spills out of the boxes", "the details panel looks cut off, a block of background floating out").
// Headless Chrome from start.sh (muted, fresh profile, own CDP port), never Rachel's Chrome.
// Usage: CDP_PORT=<port> node scripts/evals/walk-week-resize.mjs <outDir> <prefix> [gif]
// Seeds a week like hers (a one-video card with a version and a long title, a routine with a version, a plain card),
// puts the divider at its narrowest, middle and widest place, and at each one saves a 900 px screenshot and measures
// whether anything leaves a card. Also the details pane (one video, a routine) and the Library at both extremes, and
// how long the frames take while the divider is dragged. With "gif", also frames of a slow drag for a GIF.
import { mkdir, readFile } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/screenshots/week-resize-polish";
const PREFIX = process.argv[3] ?? "after";
const GIF = process.argv[4] === "gif";
await mkdir(OUT, { recursive: true });
const cuts = JSON.parse(await readFile(new URL("./fixtures/cuts-2026-12-06.json", import.meta.url), "utf8"));

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const base = new Date();
base.setDate(base.getDate() + ((8 - base.getDay()) % 7 || 7)); // next Monday
const day = (n) => { const d = new Date(base); d.setDate(d.getDate() + n); return iso(d); };

const A = "Ef6LwAaB3_E";
const B = "inL-zRXWpkk";
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const src = (id, title, secs) => ({ videoId: id, title, channel: "Teacher", durationSeconds: secs, thumbnailUrl: thumb(id), cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });
const week = {
  format: 1, unscheduled: [], playlists: {}, goals: {},
  sources: { [A]: src(A, "How To Bulgarian Split Squat (Without Knee Pain)", 660), [B]: src(B, "Notational Intelligence, a 17 Minute Full Body Pilates", 1020) },
  sessions: { s1: S("s1", "How To Bulgarian Split Squat (Without Knee Pain)", [A]), s2: S("s2", "HOW TO GET YOUR FIRST PULL UP", [A, B]), s3: S("s3", "Notational Intelligence, a 17 Minute Full Body Pilates", [B]) },
  occurrences: [{ id: "o3", sessionId: "s3", date: day(2) }, { id: "o1", sessionId: "s1", date: day(4) }, { id: "o2", sessionId: "s2", date: day(5) }],
};
const cutA = cuts[`ownPace.cut.${A}`];
const steps = cutA.moves.map((move, i) => ({ id: `s${i}`, move, removed: i === 0, speed: i === 2 ? 0.75 : 1, copyOf: null }));
steps.splice(2, 0, { id: "s99", move: cutA.moves[1], removed: false, speed: 1, copyOf: "s1" });
const stored = { "unrush.week": week, [`ownPace.cut.${A}`]: cutA, [`ownPace.cut.${B}`]: cuts[`ownPace.cut.${B}`], [`ownPace.version.${A}`]: { format: 2, videoId: A, steps } };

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
// No service worker listed yet (it sleeps): an unpacked extension's id is the hash of its folder (EXT_DIR).
if (!extId && process.env.EXT_DIR) {
  const { createHash } = await import("node:crypto");
  extId = [...createHash("sha256").update(process.env.EXT_DIR).digest("hex").slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
}
if (!extId) throw new Error("extension not found");

const W = 1600, H = 1000;
const r = await newTab("about:blank");
const p = await attach((t) => t.id === r.id);
await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await p.send("Page.enable");
await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
await sleep(900);
await p.ev(`localStorage.clear(); chrome.storage.local.clear().then(() => chrome.storage.local.set(${JSON.stringify(stored)}))`);
await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html?walk=1#my-week&date=${day(0)}` });
await sleep(1800);
await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);

const rect = (sel) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length)[0]; if (!e) return null; e.scrollIntoView({block:"nearest"}); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
const press = async (sel) => { const b = await rect(sel); if (!b) throw new Error("nothing at " + sel); await p.click(b.x, b.y); await sleep(600); };
const shot = (name) => p.shot(`${OUT}/${PREFIX}-${name}.jpg`, undefined, 900);

// Whatever pokes out of a card (more than half a pixel past its border box), and each day's width.
const spills = () => p.ev(`(() => {
  const out = [];
  for (const c of document.querySelectorAll(".wk-card")) {
    const cb = c.getBoundingClientRect();
    for (const e of c.querySelectorAll("*")) {
      if (!e.getClientRects().length || getComputedStyle(e).visibility === "hidden") continue;
      const b = e.getBoundingClientRect();
      // Text that runs past its own box (a title wider than the card) counts too.
      const over = e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === "visible" && e.children.length === 0;
      if (b.right > cb.right + 0.5 || b.left < cb.left - 0.5 || over)
        out.push({ card: c.dataset.id, el: e.className?.baseVal ?? e.className ?? e.tagName, by: Math.round(Math.max(b.right - cb.right, cb.left - b.left, over ? e.scrollWidth - e.clientWidth : 0)) });
    }
  }
  const days = [...document.querySelectorAll(".wk-col")].map((d) => Math.round(d.getBoundingClientRect().width));
  const lib = Math.round(document.getElementById("mw-drawer").getBoundingClientRect().width);
  return { day: days[0], lib, spills: out };
})()`);

// The right pane: its box, its background, the inner padding (content's distance to each edge).
const pane = () => p.ev(`(() => {
  const d = document.getElementById("mw-drawer"); const b = d.getBoundingClientRect();
  const kids = [...d.querySelectorAll("*")].filter((e) => e.getClientRects().length && !e.closest("[hidden]") && e.children.length === 0 && (e.textContent.trim() || e.tagName === "IMG"));
  const left = Math.min(...kids.map((e) => e.getBoundingClientRect().left)) - b.left;
  const right = b.right - Math.max(...kids.map((e) => e.getBoundingClientRect().right));
  const surf = [d, ...d.querySelectorAll("*")].filter((e) => e.getClientRects().length && getComputedStyle(e).boxShadow !== "none" && e.getBoundingClientRect().width > b.width * 0.8).map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className, top: Math.round(r.top), bottom: Math.round(r.bottom), bg: getComputedStyle(e).backgroundColor }; });
  const far = kids.reduce((a, e) => (e.getBoundingClientRect().right > a.getBoundingClientRect().right ? e : a), kids[0]);
  return { rightmost: far?.className?.baseVal ?? far?.className, top: Math.round(b.top), bottom: Math.round(b.bottom), viewport: innerHeight, padLeft: Math.round(left), padRight: Math.round(right), bg: getComputedStyle(d).backgroundColor, shadow: getComputedStyle(d).boxShadow, surfaces: surf };
})()`);

const focusSplit = () => p.ev(`document.getElementById("wk-split").focus(); true`);
const seen = { [PREFIX]: {} };
const at = async (name, how) => {
  await focusSplit();
  await how();
  await sleep(400);
  await p.ev(`document.activeElement.blur(); true`);
  await p.move(5, H - 5);
  await sleep(200);
  seen[PREFIX][name] = await spills();
  await shot(`${name}`);
};
const splitX = async () => (await p.ev(`(() => { const b = document.getElementById("wk-split").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 200 }; })()`));

// The divider at its three places: Home = the Library at its widest (the days narrowest), End = the Library narrowest.
await at("1-days-narrowest", () => p.key("Home", "Home", 36));
await at("3-days-widest", () => p.key("End", "End", 35));
await at("2-days-middle", async () => { const s = await splitX(); await p.ev(`document.activeElement.blur(); true`); await p.drag(s.x, s.y, s.x - 300, s.y, 20); });

// Frames while the divider is dragged back and forth (CDP mouse events, one per 16 ms).
// Headless frames are paced by the harness, so the time spent restyling and laying out is the telling number.
await p.send("Performance.enable");
const metrics = async () => Object.fromEntries((await p.send("Performance.getMetrics")).result.metrics.map((m) => [m.name, m.value]));
const m0 = await metrics();
await p.ev(`window.__frames = []; (function tick(t){ window.__frames.push(t); if (window.__frames.length < 2000) requestAnimationFrame(tick); })(performance.now()); true`);
{
  const s = await splitX();
  await p.move(s.x, s.y); await sleep(60); await p.down(s.x, s.y);
  for (let i = 0; i <= 120; i++) { const x = s.x + Math.round(Math.sin((i / 120) * Math.PI * 2) * 300); await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y: s.y, button: "left", buttons: 1 }); await sleep(16); }
  await p.up(s.x, s.y);
}
{
  const m1 = await metrics();
  const ms = (k) => Math.round((m1[k] - m0[k]) * 1000);
  seen[PREFIX].dragCostMs = { recalcStyle: ms("RecalcStyleDuration"), layout: ms("LayoutDuration"), styleCount: m1.RecalcStyleCount - m0.RecalcStyleCount, layoutCount: m1.LayoutCount - m0.LayoutCount };
}
seen[PREFIX].frames = await p.ev(`(() => { const f = window.__frames; const d = f.slice(1).map((t, i) => t - f[i]).filter((x) => x < 1000); d.sort((a, b) => a - b); return { n: d.length, median: Math.round(d[d.length >> 1]), p95: Math.round(d[Math.floor(d.length * 0.95)]), max: Math.round(d[d.length - 1]) }; })()`);
seen[PREFIX].transitionsWhileDragging = await p.ev(`(() => { document.body.classList.add("is-resizing"); const n = [...document.querySelectorAll("#my-week *")].filter((e) => { const s = getComputedStyle(e); return s.transitionDuration.split(",").some((d) => parseFloat(d) > 0) && /width|grid|all|flex|scale|transform|height/.test(s.transitionProperty); }).map((e) => e.className); document.body.classList.remove("is-resizing"); return n; })()`);

// The details pane: one video (the pill opens it), at both extremes; then a routine; then the Library.
for (const [name, key, code, kc] of [["narrowest", "Home", "Home", 36], ["widest", "End", "End", 35]]) {
  await focusSplit(); await p.key(key, code, kc); await sleep(300);
  await press('.wk-card[data-id="o1"] .wk-card-open');
  await p.move(5, H - 5); await sleep(300);
  seen[PREFIX][`details-${name}`] = await pane();
  await shot(`4-details-one-video-days-${name}`);
  await press('.wk-card[data-id="o2"] .wk-card-open');
  await p.move(5, H - 5); await sleep(300);
  seen[PREFIX][`routine-${name}`] = await pane();
  await shot(`5-details-routine-days-${name}`);
  await press(".mw-detail-back");
  await p.move(5, H - 5); await sleep(300);
  seen[PREFIX][`library-${name}`] = await pane();
  await shot(`6-library-days-${name}`);
}

// A narrow window (just over the one-pane limit): the days can be squeezed under the divider's minimum here.
await p.send("Emulation.setDeviceMetricsOverride", { width: 1070, height: H, deviceScaleFactor: 1, mobile: false });
await sleep(600);
seen[PREFIX]["7-narrow-window"] = await spills();
await shot("7-narrow-window-1070");
await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await sleep(600);

if (GIF) {
  // Back to the details, the divider moved slowly from the widest Library to the narrowest and back; one frame per step.
  await focusSplit(); await p.key("Home", "Home", 36); await sleep(300);
  await press('.wk-card[data-id="o1"] .wk-card-open');
  const s = await splitX();
  await p.move(s.x, s.y); await sleep(60); await p.down(s.x, s.y);
  const lo = s.x, hi = s.x + 620; let i = 0;
  for (const x of [...Array(24).keys()].map((k) => lo + ((hi - lo) * k) / 23).concat([...Array(24).keys()].map((k) => hi - ((hi - lo) * k) / 23))) {
    await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y: s.y, button: "left", buttons: 1 });
    await sleep(120);
    await p.shot(`${process.env.GIF_DIR ?? OUT + "/gif-frames"}/f${String(i++).padStart(3, "0")}.jpg`, undefined, 900);
  }
  await p.up(lo, s.y);
}

console.log(JSON.stringify(seen, null, 1));
p.close(); await closeTab(r.id);
