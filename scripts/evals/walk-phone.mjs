// Persona walks for the phone play page (2026-12-05), on the deployed page (https://unrush-play.vercel.app), as an
// emulated phone with touch. Needs headless Chrome from start.sh (CDP on 9371, muted). Read-only: it never changes
// the play page's code. Usage: node scripts/evals/walk-phone.mjs <outDir> [journeyId...]
import { writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, closeTab, sleep } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/evals/2026-12-05-calendar/phone";
const only = new Set(process.argv.slice(3));
await mkdir(`${OUT}/shots`, { recursive: true });
const BASE = process.env.PLAY_BASE ?? "https://unrush-play.vercel.app";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

async function phone(url, { width = 390, height = 844 } = {}) {
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  await p.send("Network.enable");
  await p.send("Network.setUserAgentOverride", { userAgent: IPHONE, platform: "iPhone" });
  await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: width > height ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
  await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await p.send("Page.enable");
  await p.send("Page.navigate", { url });
  await sleep(4000);
  const rotate = async (w, h) => {
    await p.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: true, screenOrientation: w > h ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
    await sleep(900);
  };
  const box = (sel) => p.ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, r: b.right, t: b.y, b: b.bottom, w: b.width, h: b.height }; })()`);
  const tapAt = async (x, y) => {
    await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await sleep(70);
    await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(500);
  };
  const tap = async (sel) => { const b = await box(sel); if (!b) return false; await tapAt(b.x, b.y); return true; };
  const state = () => p.ev(`({ view: document.querySelector(".page")?.dataset.view, yt: document.querySelector(".page")?.dataset.state, idx: document.querySelector(".page")?.dataset.index, time: document.querySelector(".page")?.dataset.time, err: document.querySelector(".page")?.dataset.error, timer: document.querySelector(".page")?.dataset.timer, w: innerWidth, h: innerHeight, scrollW: document.documentElement.scrollWidth })`);
  const visible = (sel) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).opacity !== "0").map(e => e.textContent.trim().replace(/\\s+/g, " ")).filter(Boolean)`);
  return { p, r, rotate, box, tap, tapAt, state, visible };
}

const results = [];
async function journey(id, persona, dims, url, size, fn) {
  if (only.size && !only.has(id)) return;
  const steps = [];
  const c = await phone(url, size);
  const step = async (action, expected, check) => {
    let observed = "", ok = false;
    try { const v = await check(); observed = v.observed; ok = v.ok; } catch (e) { observed = "error: " + e.message; }
    const n = steps.length + 1;
    const shot = `${OUT}/shots/${id}-${n}.jpg`;
    await c.p.shot(shot, null, 900).catch(() => undefined);
    steps.push({ n, action, expected, observed, ok, shot: shot.split("/").slice(-2).join("/") });
  };
  try { await fn(c, step); } catch (e) { steps.push({ n: steps.length + 1, action: "journey crashed", observed: e.message, ok: false }); }
  c.p.close(); await closeTab(c.r.id);
  const ff = steps.find((s) => !s.ok);
  results.push({ id, persona, dims, firstFail: ff ? `${ff.n}. ${ff.action}: ${ff.observed}` : null });
  await writeFile(`${OUT}/${id}.json`, JSON.stringify({ id, persona, dims, url, steps }, null, 1));
  console.log(id, ff ? `FAIL at ${ff.n}: ${ff.observed.slice(0, 160)}` : "ok");
}

const T = `${BASE}/t/`;

await journey("P01", "Priya, opens the calendar link on her iPhone, portrait", { device: "iPhone 390×844", orientation: "portrait" }, T, {}, async (c, step) => {
  await step("Look at the page after the link opens", "Ready: title, what it is, one Start", async () => {
    const s = await c.state();
    const v = await c.visible(".title, .meta, .start");
    return { observed: `${s.view}; ${v.join(" | ")}`, ok: s.view === "ready" && v.some((x) => /Start/.test(x)) };
  });
  await step("Tap Start", "the video plays as My version; current move and time left shown", async () => {
    await c.tap(".start");
    await sleep(5000);
    const s = await c.state();
    const v = await c.visible(".move, .clock");
    return { observed: `${s.view} yt=${s.yt} t=${s.time}; ${v.join(" | ")}`, ok: s.view === "playing" && v.length >= 2 };
  });
  await step("Check nothing scrolls sideways", "page fits the screen width", async () => {
    const s = await c.state();
    return { observed: `scrollWidth ${s.scrollW} vs ${s.w}`, ok: s.scrollW <= s.w };
  });
  await step("Tap My version", "a sheet explains what this version changes", async () => {
    await c.tap(".badge");
    await sleep(600);
    const v = await c.visible(".sheet-title, .changes");
    return { observed: v.join(" | ").slice(0, 200), ok: v.length > 0 };
  });
  await step("Close the sheet", "back to playing", async () => {
    await c.tap(".close");
    await sleep(400);
    const v = await c.visible(".sheet-title");
    return { observed: `sheet visible: ${v.length > 0}`, ok: v.length === 0 };
  });
});

await journey("P02", "Priya, props the phone sideways after Start", { device: "iPhone", orientation: "portrait → landscape" }, T, {}, async (c, step) => {
  await c.tap(".start");
  await sleep(4500);
  await c.rotate(844, 390);
  await step("Rotate to landscape", "the video fills the height, keeps its ratio; a small timer floats", async () => {
    const f = await c.box("#player, .frame iframe");
    const chip = await c.visible(".chip");
    const s = await c.state();
    return { observed: `video ${Math.round(f?.w)}×${Math.round(f?.h)} in ${s.w}×${s.h}; chip "${chip.join("")}" (${s.timer})`, ok: !!f && f.h >= s.h - 2 && chip.length > 0 };
  });
  await step("Glance at the timer", "move name and seconds readable at a glance (not cut to nothing)", async () => {
    const n = await c.visible(".chip-name"), t = await c.visible(".chip-time");
    return { observed: `name "${n}" time "${t}"`, ok: n.join("").length >= 3 && /\d:\d\d/.test(t.join("")) };
  });
  await step("Tap the middle of the picture", "controls or a way to see where you are in the workout appear", async () => {
    const s = await c.state();
    await c.tapAt(s.w / 2, s.h / 2);
    await sleep(500);
    const v = await c.visible(".chip, .hint, .badge, .title");
    return { observed: v.join(" | ").slice(0, 200), ok: v.length > 1 };
  });
  await c.rotate(390, 844);
  await step("Rotate back to portrait", "the page comes back as it was, still playing", async () => {
    const s = await c.state();
    return { observed: `${s.view} yt=${s.yt}`, ok: s.view === "playing" };
  });
});

await journey("P03", "Lin, small iPhone SE", { device: "iPhone SE 375×667" }, T, { width: 375, height: 667 }, async (c, step) => {
  await step("Ready screen", "Start visible without scrolling", async () => {
    const b = await c.box(".start");
    const s = await c.state();
    return { observed: `Start bottom ${Math.round(b?.b)} of ${s.h}`, ok: !!b && b.b <= s.h };
  });
  await c.tap(".start");
  await sleep(4500);
  await step("Playing", "move, time and the bar all on screen", async () => {
    const m = await c.box(".move"), b = await c.box(".bar");
    const s = await c.state();
    return { observed: `move ${Math.round(m?.b)} bar ${Math.round(b?.b)} of ${s.h}`, ok: !!m && !!b && b.b <= s.h };
  });
});

await journey("P04", "Sam, impatient tapper", { device: "iPhone", input: "many fast taps" }, T, {}, async (c, step) => {
  await step("Tap Start three times fast", "it starts once and keeps playing", async () => {
    const b = await c.box(".start");
    for (let i = 0; i < 3; i++) await c.tapAt(b.x, b.y);
    await sleep(4500);
    const s = await c.state();
    return { observed: `${s.view} yt=${s.yt} t=${s.time}`, ok: s.view === "playing" && s.yt === "1" };
  });
  await step("Tap the time and the move line", "nothing breaks; still playing", async () => {
    await c.tap(".clock"); await c.tap(".move");
    await sleep(800);
    const s = await c.state();
    return { observed: `${s.view} yt=${s.yt}`, ok: s.view === "playing" };
  });
});

await journey("P05", "Omar, an old or broken link", { device: "iPhone", data: "cut-off link" }, `${BASE}/play/#p=1&v=n0ovhBPs_iM&t=Tai&s=ci-iw:Part+the`, {}, async (c, step) => {
  await step("Open a link cut off by a messaging app", "plays what it can, or says clearly the link is broken and what to do", async () => {
    const s = await c.state();
    const v = await c.visible(".bad-title, .bad-note, .title, .start");
    return { observed: `${s.view}; ${v.join(" | ")}`, ok: /bad/.test(s.view ?? "") || s.view === "ready" };
  });
});

await journey("P06", "Omar, a link with no fragment at all", { device: "iPhone", data: "bare address" }, `${BASE}/play/`, {}, async (c, step) => {
  await step("Open the bare page", "a calm explanation, not a blank page", async () => {
    const s = await c.state();
    const v = await c.visible(".bad-title, .bad-note");
    return { observed: `${s.view}; ${v.join(" | ")}`, ok: /bad/.test(s.view ?? "") && v.length > 0 };
  });
});

await journey("P07", "Grace, landscape from the start (phone on a stand)", { device: "iPhone", orientation: "landscape" }, T, { width: 844, height: 390 }, async (c, step) => {
  await step("Ready in landscape", "Start reachable without scrolling", async () => {
    const b = await c.box(".start"); const s = await c.state();
    return { observed: `Start ${b ? Math.round(b.b) : "none"} of ${s.h}`, ok: !!b && b.b <= s.h };
  });
  await c.tap(".start");
  await sleep(4500);
  await step("Playing in landscape", "video full height, timer visible", async () => {
    const f = await c.box("#player, .frame iframe"); const s = await c.state();
    return { observed: `video h ${Math.round(f?.h)} of ${s.h}; view ${s.view}`, ok: !!f && f.h >= s.h - 2 };
  });
});

await writeFile(`${OUT}/summary.json`, JSON.stringify(results, null, 1));
process.exit(0);
