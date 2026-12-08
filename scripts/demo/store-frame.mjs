// Frames the store screenshots (2026-12-08) the way Unhook's listing does, which Rachel picked over rendered,
// ad-like pictures: a soft colour band, a big headline above a real screenshot, the feature named below it, and pink
// boxes and enlarged call-outs on the part of FitQ the slide is about, so FitQ, not the video, is what you see.
// Slide 1 is a collage of FitQ on four kinds of workout video, so no single video takes over.
// usage: CDP_PORT=9583 node scripts/demo/store-frame.mjs <shotsDir> <outDir> [name ...]
// Reads <shotsDir>/raw/<name>.png (full 2× screenshots from store-shots.mjs and store-mix.mjs), draws each slide in
// the same headless Chrome at 2× and saves it downscaled to 1280×800 RGB PNG (no alpha), as the store asks.
// Colours: text, the current-move pink and the timeline's pink and blue from src/shared/tokens.css; font Geist.
import { readFile, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { attach, newTab, closeTab, sleep } from "../evals/lib.mjs";

const [SHOTS, OUT, ...only] = process.argv.slice(2);
if (!SHOTS || !OUT) throw new Error("usage: store-frame.mjs <shotsDir> <outDir> [name ...]");
const W = 1280, H = 800;
// The screenshot area between the headline and the label, and the part of a 1280×800 page shown in it.
const BOX = { x: 40, y: 100, w: 1200, h: 604 };
const VIEW = { x: 0, y: 0, w: 1280, h: Math.round(1280 * BOX.h / BOX.w) };

const tokens = await readFile(new URL("../../src/shared/tokens.css", import.meta.url), "utf8");
const tok = (n) => tokens.match(new RegExp(`--${n}:\\s*([^;]+);`))[1].trim();
const PINK = tok("op-current-icon"), TEXT = tok("op-text");
const BANDS = ["#f9dce8", "#e2e6f9"]; // soft tints of the timeline's pink and blue, one per slide in turn

// Boxes are in the page's CSS pixels (the 1280×800 screenshot). A call-out shows box `from` again, `zoom` times
// bigger, at `at` inside the screenshot area.
const SLIDES = [
  { name: "1-any-video", title: "Any workout video, split into moves", label: "Yoga · HIIT · Pilates · Dance",
    tiles: [
      { shot: "1-split-into-moves", chip: "Yoga · 31 moves" },
      { shot: "mix-G06CplT0MO8", chip: "HIIT · 20 moves" },
      { shot: "mix-QwrpxRJqdWE", chip: "Pilates · 19 moves" },
      { shot: "mix-1oQ6Ce080dk", chip: "Dance · 12 moves" },
    ] },
  { name: "2-edit-moves", shot: "2-edit-moves", title: "Make the workout yours", label: "Reorder, slow down or skip",
    marks: [{ x: 914, y: 378, w: 342, h: 184 }], callout: { from: { x: 914, y: 378, w: 342, h: 184 }, zoom: 1.75, at: [36, 132] } },
  { name: "3-waits-for-you", shot: "3-my-version-playing", title: "It waits for you", label: "Pause after each move, add calm music",
    marks: [{ x: 910, y: 140, w: 348, h: 262 }], callout: { from: { x: 910, y: 140, w: 348, h: 262 }, zoom: 1.55, at: [36, 70] } },
  { name: "4-my-week", shot: "4-my-week", title: "Plan your week", label: "Schedule it, add it to your calendar",
    marks: [{ x: 310, y: 78, w: 156, h: 42 }, { x: 268, y: 210, w: 115, h: 177 }, { x: 31, y: 210, w: 111, h: 192 }] },
  { name: "5-open-on-phone", shot: "5-open-on-phone", title: "Take it to your phone", label: "Scan the code, follow along anywhere",
    marks: [{ x: 466, y: 189, w: 348, h: 421 }] },
].filter((s) => !only.length || only.includes(s.name));

const b64 = async (u) => (await readFile(u)).toString("base64");
const bold = await b64(new URL("../../public/fonts/geist-latin-700-normal.woff2", import.meta.url));
const icon = await b64(new URL("../../public/icons/icon-128.png", import.meta.url));
const raw = {};
const shot = async (n) => (raw[n] ??= await b64(`${SHOTS}/raw/${n}.png`));

// A piece of a page: box `r` of screenshot `img`, drawn `k` times bigger.
const piece = (img, r, k, style = "") => `<div style="position:absolute;${style};width:${r.w * k}px;height:${r.h * k}px;overflow:hidden">
  <div style="position:absolute;left:${-r.x * k}px;top:${-r.y * k}px;width:${1280 * k}px;height:${800 * k}px;background:url(data:image/png;base64,${img}) 0 0/100% 100%"></div></div>`;

async function body(s, i) {
  const k = BOX.w / VIEW.w; // page px → slide px
  if (s.tiles) {
    const gap = 16, tw = (BOX.w - gap) / 2, th = (BOX.h - gap) / 2, tk = tw / VIEW.w;
    const tiles = await Promise.all(s.tiles.map(async (t, j) => {
      const x = BOX.x + (j % 2) * (tw + gap), y = BOX.y + Math.floor(j / 2) * (th + gap);
      return `<div class="tile" style="left:${x}px;top:${y}px;width:${tw}px;height:${th}px">${piece(await shot(t.shot), { ...VIEW, h: th / tk }, tk, "left:0;top:0")}
        <span class="chip">${t.chip}</span></div>`;
    }));
    return tiles.join("");
  }
  const img = await shot(s.shot);
  let h = `<div class="shot">${piece(img, VIEW, k, "left:0;top:0")}</div>`;
  for (const m of s.marks ?? []) h += `<div class="mark" style="left:${BOX.x + (m.x - VIEW.x) * k - 6}px;top:${BOX.y + (m.y - VIEW.y) * k - 6}px;width:${m.w * k + 12}px;height:${m.h * k + 12}px"></div>`;
  if (s.callout) {
    const c = s.callout;
    h += `<div class="callout" style="left:${BOX.x + c.at[0]}px;top:${BOX.y + c.at[1]}px;width:${c.from.w * c.zoom}px;height:${c.from.h * c.zoom}px">${piece(img, c.from, c.zoom, "left:0;top:0")}</div>`;
  }
  return h;
}

const html = async (s, i) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Geist; font-weight: 700; src: url(data:font/woff2;base64,${bold}) format("woff2"); }
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: ${BANDS[i % 2]}; font-family: Geist, sans-serif; color: ${TEXT}; }
h1 { position: absolute; top: 14px; left: 44px; right: 44px; margin: 0; font-weight: 700; font-size: 58px; line-height: 72px;
  letter-spacing: -0.02em; text-align: ${i % 2 ? "right" : "left"}; white-space: nowrap; }
.label { position: absolute; left: 44px; bottom: 16px; font-weight: 700; font-size: 46px; line-height: 64px; letter-spacing: -0.02em; }
.logo { position: absolute; right: 44px; bottom: 20px; width: 56px; height: 56px; border-radius: 14px; }
.shot, .tile { position: absolute; overflow: hidden; border-radius: 6px; box-shadow: 0 2px 10px rgb(32 32 36 / 0.12); }
.shot { left: ${BOX.x}px; top: ${BOX.y}px; width: ${BOX.w}px; height: ${BOX.h}px; }
.mark { position: absolute; border: 5px solid ${PINK}; border-radius: 16px; box-sizing: border-box; }
.callout { position: absolute; overflow: hidden; border-radius: 18px; background: #fff; outline: 5px solid ${PINK};
  box-shadow: 0 24px 60px rgb(0 0 0 / 0.45), 0 4px 14px rgb(0 0 0 / 0.25); }
.chip { position: absolute; left: 14px; top: 44px; background: #fff; color: ${PINK}; font-weight: 700; font-size: 22px; line-height: 30px;
  padding: 6px 14px; border-radius: 999px; box-shadow: 0 4px 14px rgb(0 0 0 / 0.3); }
</style></head><body><h1>${s.title}</h1>${await body(s, i)}
<div class="label">${s.label}</div><img class="logo" src="data:image/png;base64,${icon}"></body></html>`;

const t = await newTab("about:blank");
const p = await attach((x) => x.id === t.id);
await p.send("Page.enable");
await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
for (const [i, s] of SLIDES.entries()) {
  const f = await p.send("Page.getFrameTree");
  await p.send("Page.setDocumentContent", { frameId: f.result.frameTree.frame.id, html: await html(s, i) });
  await p.ev(`document.fonts.ready.then(() => 1)`);
  await sleep(1200); // the screenshots are CSS backgrounds, not <img>: give them a moment to decode
  const r = await p.send("Page.captureScreenshot", { format: "png" });
  const tmp = `${OUT}/.${s.name}.raw.png`;
  await writeFile(tmp, Buffer.from(r.result.data, "base64"));
  execFileSync("python3", ["-c", `import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGB")\nim = im.resize((${W}, ${H}), Image.LANCZOS)\nim.save(sys.argv[2], optimize=True)`, tmp, `${OUT}/${s.name}.png`]);
  await rm(tmp);
  console.log("framed", `${OUT}/${s.name}.png`);
}
p.close();
await closeTab(t.id);
process.exit(0);
