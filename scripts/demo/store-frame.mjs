// Frames the store screenshots (2026-12-08). Look: Unhook's listing (Rachel's pick over rendered, ad-like pictures):
// a soft colour band, a big headline, the feature named below, real screenshots. Content: written for the reader, the
// person doing a YouTube workout at home, in the order of what they want: keep up at their pace, the video waits,
// make it theirs, stick with it, take it along. Clean on purpose (Rachel: four full YouTube pages were "messy, not
// premium"): no YouTube header or page edges, only the video picture, FitQ's card or the part of a page that matters.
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
// The area between the headline and the label.
const BOX = { x: 40, y: 100, w: 1200, h: 604 };
// Parts of a 1280×800 YouTube page, in its CSS pixels: the video picture and FitQ's card.
const PLAYER = { x: 16, y: 68, w: 880, h: 495 };
const CARD = { x: 904, y: 72, w: 360, h: 690 };

const tokens = await readFile(new URL("../../src/shared/tokens.css", import.meta.url), "utf8");
const tok = (n) => tokens.match(new RegExp(`--${n}:\\s*([^;]+);`))[1].trim();
const PINK = tok("op-current-icon"), TEXT = tok("op-text");
const BANDS = ["#f9dce8", "#e2e6f9"]; // soft tints of the timeline's pink and blue, one per slide in turn

// pair: the video picture (one, or a stack back to front) on the left and FitQ's card on the right.
// cardFrom: show only that part of the card (the edit list). panel: one part of a page (`from`), as big as fits. marks: pink boxes, in page pixels.
const SLIDES = [
  { name: "1-any-video", title: "Follow along at your own pace", label: "Any workout video, split into moves",
    videos: ["mix-1oQ6Ce080dk", "mix-QwrpxRJqdWE", "mix-G06CplT0MO8", "1-split-into-moves"], card: "1-split-into-moves" },
  { name: "2-waits-for-you", title: "The video waits for you", label: "It pauses after each move until you're ready",
    videos: ["3-my-version-playing"], card: "3-my-version-playing", marks: [{ x: 912, y: 142, w: 344, h: 64 }] },
  { name: "3-edit-moves", title: "Make the workout yours", label: "Slow down, repeat, skip or reorder",
    videos: ["2-edit-moves"], card: "2-edit-moves", cardFrom: { x: 904, y: 334, w: 360, h: 402 }, marks: [{ x: 916, y: 470, w: 338, h: 88 }] },
  { name: "4-my-week", title: "Stick with it", label: "Plan your week, add it to your calendar",
    panel: "4-my-week", from: { x: 24, y: 76, w: 842, h: 330 }, marks: [{ x: 312, y: 80, w: 152, h: 38 }, { x: 272, y: 214, w: 107, h: 169 }] },
  { name: "5-open-on-phone", title: "Take it with you", label: "Scan to open today's workout on your phone",
    panel: "5-open-on-phone", from: { x: 470, y: 193, w: 340, h: 413 } },
].filter((s) => !only.length || only.includes(s.name));

const b64 = async (u) => (await readFile(u)).toString("base64");
const bold = await b64(new URL("../../public/fonts/geist-latin-700-normal.woff2", import.meta.url));
const icon = await b64(new URL("../../public/icons/icon-128.png", import.meta.url));
const raw = {};
const shot = async (n) => (raw[n] ??= await b64(`${SHOTS}/raw/${n}.png`));

// A piece of a page: box `r` of screenshot `img`, drawn `k` times bigger.
const piece = (img, r, k) => `<div style="position:absolute;left:0;top:0;width:${r.w * k}px;height:${r.h * k}px;overflow:hidden">
  <div style="position:absolute;left:${-r.x * k}px;top:${-r.y * k}px;width:${1280 * k}px;height:${800 * k}px;background:url(data:image/png;base64,${img}) 0 0/100% 100%"></div></div>`;
// Pink boxes over a piece drawn at (left, top), scale k, of page box r.
const marks = (s, r, k, left, top) => (s.marks ?? []).map((m) =>
  `<div class="mark" style="left:${left + (m.x - r.x) * k - 7}px;top:${top + (m.y - r.y) * k - 7}px;width:${m.w * k + 14}px;height:${m.h * k + 14}px"></div>`).join("");

async function body(s) {
  if (s.panel) {
    const r = s.from, k = Math.min(BOX.w / r.w, (BOX.h - 16) / r.h, 1.45);
    const left = BOX.x + (BOX.w - r.w * k) / 2, top = BOX.y + (BOX.h - r.h * k) / 2;
    return `<div class="card" style="left:${left}px;top:${top}px;width:${r.w * k}px;height:${r.h * k}px">${piece(await shot(s.panel), r, k)}</div>` + marks(s, r, k, left, top);
  }
  // The card, 1.18× and cut off where the label begins; the video picture(s) centred in the space to its left.
  const C = s.cardFrom ?? CARD, ck = 1.18, cw = C.w * ck, cl = W - 64 - cw;
  const ct = s.cardFrom ? BOX.y + (BOX.h - C.h * ck) / 2 : BOX.y + 8, ch = Math.min(C.h * ck, BOX.y + BOX.h - ct);
  let h = `<div class="card" style="left:${cl}px;top:${ct}px;width:${cw}px;height:${ch}px">${piece(await shot(s.card), C, ck)}</div>`;
  h += marks(s, C, ck, cl, ct);
  const n = s.videos.length, step = 40, room = cl - 40 - BOX.x;
  const vw = room - (n - 1) * step, vk = vw / PLAYER.w, vh = PLAYER.h * vk;
  const top0 = BOX.y + (BOX.h - vh - (n - 1) * step) / 2;
  const vids = await Promise.all(s.videos.map(async (v, j) =>
    `<div class="vid" style="left:${BOX.x + j * step}px;top:${top0 + j * step}px;width:${vw}px;height:${vh}px">${piece(await shot(v), PLAYER, vk)}</div>`));
  return vids.join("") + h;
}

const html = async (s, i) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Geist; font-weight: 700; src: url(data:font/woff2;base64,${bold}) format("woff2"); }
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: ${BANDS[i % 2]}; font-family: Geist, sans-serif; color: ${TEXT}; }
h1 { position: absolute; top: 14px; left: 44px; right: 44px; margin: 0; font-weight: 700; font-size: 58px; line-height: 72px;
  letter-spacing: -0.02em; text-align: ${i % 2 ? "right" : "left"}; white-space: nowrap; }
.label { position: absolute; left: 44px; bottom: 16px; font-weight: 700; font-size: 46px; line-height: 64px; letter-spacing: -0.02em; }
.logo { position: absolute; right: 44px; bottom: 20px; width: 56px; height: 56px; border-radius: 14px; }
.vid, .card { position: absolute; overflow: hidden; border-radius: 16px; box-shadow: 0 22px 56px rgb(32 32 36 / 0.22), 0 3px 10px rgb(32 32 36 / 0.1); }
.vid { border-radius: 14px; }
.mark { position: absolute; border: 5px solid ${PINK}; border-radius: 16px; box-sizing: border-box; }
</style></head><body><h1>${s.title}</h1>${await body(s)}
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
