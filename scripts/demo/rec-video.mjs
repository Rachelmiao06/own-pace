// Records a YouTube video's picture for given stretches: the watch page in theater mode (muted browser), ads waited
// out or skipped, captions and player controls hidden, then cropped to the video.  node rec-video.mjs <out> <id> <from-to>...
import * as L from "./lib.mjs";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const args = process.argv.slice(2); const PAGE = args.includes("--page"); const [out, id, ...spans] = args.filter((a) => a !== "--page");
await mkdir(out, { recursive: true });
const t = await L.newTab("about:blank");
const p = await L.attach((x) => x.id === t.id);
await p.send("Page.enable");
const W = 1600, H = PAGE ? 900 : 1000, DPR = PAGE ? 2 : 1.5;
await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${id}` }); await L.sleep(8000);
const key = async (k, code, vk) => { await p.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, text: k, windowsVirtualKeyCode: vk }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk }); };
const adsGone = async () => {
  for (let i = 0; i < 120; i++) {
    const s = await p.ev(`(() => { const ad = !!document.querySelector("#movie_player.ad-showing"); const b = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern"); if (b) { const r = b.getBoundingClientRect(); return { ad, skip: [r.x + r.width / 2, r.y + r.height / 2] }; } return { ad }; })()`);
    if (!s.ad) return;
    if (s.skip) { await p.send("Input.dispatchMouseEvent", { type: "mousePressed", x: s.skip[0], y: s.skip[1], button: "left", clickCount: 1 }); await p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: s.skip[0], y: s.skip[1], button: "left", clickCount: 1 }); }
    await L.sleep(1000);
  }
};
await adsGone();
const bx0 = await p.ev(`(() => { const r = document.querySelector("#movie_player").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: bx0[0], y: bx0[1] });
if (!PAGE) { await key("t", "KeyT", 84); await L.sleep(1500); }
await p.ev(`(() => { try { document.querySelector("#movie_player").unloadModule("captions"); } catch {} const s = document.createElement("style"); s.textContent = ".ytp-chrome-top,.ytp-chrome-bottom,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-pause-overlay,.ytp-caption-window-container,.ytp-ce-element,.ytp-iv-player-content,.ytp-cards-teaser,.ytp-paid-content-overlay,.ytp-spinner,#own-pace-panel{display:none!important}"; document.head.appendChild(s); window.scrollTo(0, 0); })()`);
let frames = [], on = false;
p.on((m) => { if (m.method !== "Page.screencastFrame") return; p.send("Page.screencastFrameAck", { sessionId: m.params.sessionId }); if (on) frames.push({ ts: m.params.metadata.timestamp, data: m.params.data }); });
for (const span of spans) {
  const [a, b] = span.split("-").map(Number);
  await p.ev(`(() => { const v = document.querySelector("#movie_player video"); v.muted = true; v.currentTime = ${a - 0.3}; v.play(); })()`);
  await L.sleep(800); await adsGone();
  await p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: W - 2, y: H - 2 }); await L.sleep(1500);
  const r = await p.ev(`(() => { const v = document.querySelector("#movie_player video").getBoundingClientRect(); return [v.x, v.y, v.width, v.height]; })()`);
  frames = []; on = true;
  await p.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });
  const vt0 = await p.ev(`document.querySelector("#movie_player video").currentTime`);
  await L.sleep((b - a) * 1000);
  await p.send("Page.stopScreencast"); on = false;
  const adAfter = await p.ev(`!!document.querySelector("#movie_player.ad-showing")`);
  const dir = `${out}/f-${span}`; await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
  let list = "";
  frames.forEach((f, i) => { const name = `${String(i).padStart(5, "0")}.jpg`; writeFile(`${dir}/${name}`, Buffer.from(f.data, "base64")); const d = i + 1 < frames.length ? frames[i + 1].ts - f.ts : 1 / 30; list += `file '${name}'\nduration ${d.toFixed(4)}\n`; });
  await writeFile(`${dir}/list.txt`, list); await L.sleep(2000);
  const crop = PAGE ? [0, 0, W * DPR, H * DPR] : r.map((v) => Math.round(v * DPR / 2) * 2);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-vf", `crop=${crop[2]}:${crop[3]}:${crop[0]}:${crop[1]},fps=30,format=yuv420p`, "-c:v", "libx264", "-crf", "16", `${out}/${span}.mp4`]);
  console.log(span, "frames", frames.length, "from", vt0.toFixed(2), "crop", crop.join(","), adAfter ? "AD AFTER" : "");
}
await L.closeTab(t.id); process.exit(0);
