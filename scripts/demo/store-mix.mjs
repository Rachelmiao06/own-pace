// FitQ on several kinds of workout video, for the store's "works on any workout video" collage (2026-12-08).
// usage: CDP_PORT=9583 node scripts/demo/store-mix.mjs <outDir> [videoId ...]
// Same headless, muted Chrome for Testing as store-shots.mjs (dark YouTube, 2× scale). For each video: open it, skip
// any ad, pause at about a third in, switch FitQ on, wait for the cut from FitQ's server (one call per video) and keep
// the full 2× page as <outDir>/raw/mix-<id>.png. Only Creative Commons Attribution videos (checked on their pages
// 2026-12-08; credited in docs/store/screenshots/README.md).
import { mkdir, writeFile } from "node:fs/promises";
import { attach, newTab, closeTab, sleep } from "../evals/lib.mjs";

const [OUT, ...ids] = process.argv.slice(2);
const VIDEOS = ids.length ? ids : ["G06CplT0MO8", "QwrpxRJqdWE", "1oQ6Ce080dk"]; // HIIT, pilates, dance
const W = 1280, H = 800;
const R = `document.getElementById("own-pace-panel")?.shadowRoot`;
const HIDE = (await (await import("node:fs/promises")).readFile(new URL("hide.css", import.meta.url), "utf8")) +
  "\nytd-watch-metadata #description, ytd-watch-metadata #bottom-row, .ytp-watermark, .iv-branding, .annotation, .ytp-pause-overlay, .ytp-chrome-top, .ytp-chrome-bottom, .ytp-gradient-bottom, ytd-mealbar-promo-renderer, tp-yt-paper-dialog, tp-yt-iron-overlay-backdrop { display: none !important; }";
await mkdir(`${OUT}/raw`, { recursive: true });
const until = async (fn, ms = 30000, every = 400) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch { /* not yet */ } await sleep(every); } return null; };

for (const id of VIDEOS) {
  const t = await newTab("about:blank");
  const y = await attach((x) => x.id === t.id);
  await y.send("Page.enable");
  await y.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
  await y.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
  await y.send("Page.addScriptToEvaluateOnNewDocument", { source: `;(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(HIDE)}; const add = () => (document.head || document.documentElement).appendChild(s); if (document.documentElement) add(); else addEventListener("DOMContentLoaded", add); })();` });
  await y.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${id}` });
  await sleep(6000);
  for (let i = 0; i < 120; i++) {
    await y.ev(`document.querySelectorAll("video").forEach(v => v.muted = true)`);
    if (!(await y.ev(`!!document.querySelector("#movie_player.ad-showing")`))) break;
    const s = await y.ev(`(() => { const b = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button"); if (!b) return null; const r = b.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`);
    if (s) await y.click(s[0], s[1]);
    await sleep(1000);
  }
  await until(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); if (!v || !v.duration) return false; v.muted = true; v.currentTime = v.duration / 3; return true; })()`));
  await until(() => y.ev(`(() => { const v = document.querySelector("#movie_player video"); v.muted = true; if (v.paused) v.play(); return v.readyState >= 3; })()`));
  await sleep(1500);
  await y.ev(`document.querySelector("#movie_player video").pause()`);
  await y.ev(`scrollTo(0, 0)`);
  const sw = await until(() => y.ev(`${R}?.querySelector('[role="switch"]')?.getAttribute("aria-label") ?? null`), 30000);
  if (/off$/.test(sw ?? "")) await y.ev(`${R}.querySelector('[role="switch"]').click()`);
  await until(async () => (await y.card())?.rows?.length > 0, 90000);
  await sleep(25000); // the quick cut shows first; FitQ's server cut replaces it after 10 to 20 seconds
  await y.move(640, 790);
  await sleep(1500);
  const c = await y.card();
  console.log(id, c?.rows?.length, "moves:", c?.rows?.slice(0, 5).map((r) => r.name).join(", "));
  const r = await y.send("Page.captureScreenshot", { format: "png" });
  await writeFile(`${OUT}/raw/mix-${id}.png`, Buffer.from(r.result.data, "base64"));
  y.close();
  await closeTab(t.id);
}
process.exit(0);
