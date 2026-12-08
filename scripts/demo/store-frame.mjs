// Frames the store screenshots (2026-12-08). Look: Unhook's listing (Rachel's pick over rendered, ad-like pictures):
// a soft colour band, a big headline, the feature named below, real screenshots. Content: written for the reader, the
// person doing a YouTube workout at home, in the order of what they want: keep up at their pace, the video waits,
// make it theirs, stick with it, take it along. Whole pages, YouTube in its dark theme like Unhook's (Rachel: "premium,
// black"), one page per slide (a collage of four was "messy"), with FitQ's card enlarged over the page.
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
// FitQ's card on a 1280×800 YouTube page, in its CSS pixels.
const CARD = { x: 904, y: 72, w: 360, h: 690 };

const tokens = await readFile(new URL("../../src/shared/tokens.css", import.meta.url), "utf8");
const tok = (n) => tokens.match(new RegExp(`--${n}:\\s*([^;]+);`))[1].trim();
const PINK = tok("op-current-icon"), TEXT = tok("op-text");
const BANDS = ["#f9dce8", "#e2e6f9"]; // soft tints of the timeline's pink and blue, one per slide in turn

// Each slide shows whole pages (the dark YouTube page, or My Week), so the flow stays readable. pages: the page shots,
// back to front, stacked like cards. card: FitQ's card (or the part `cardFrom`) drawn again 1.18× over the front page,
// on top of its own card (the small one is painted over in YouTube's dark page colour), so FitQ is what you see first. marks: pink boxes, in page pixels; on the card when there is
// one, else on the front page. strip: the HIIT class's moves drawn as a strip under the video in the timeline's
// gradient, one piece per move, so you see at a glance that FitQ cut the YouTube video (an illustration of the cut
// FitQ really made, from the fixture; YouTube's own bar is left as it is). Slide 1 stacks three whole dark
// YouTube pages (dance, pilates, the HIIT class in front): Rachel liked both the stack and the YouTube page frame.
// (`videos`, video pictures only, is the earlier stack without the page.)
const SLIDES = [
  { name: "1-any-video", title: "Follow along at your own pace", label: "Any workout video, split into moves",
    pages: ["mix-1oQ6Ce080dk", "mix-QwrpxRJqdWE", "1-split-into-moves"], strip: true, card: true, cardFrom: { x: 904, y: 72, w: 360, h: 470 } },
  { name: "2-edit-moves", title: "Make the workout yours", label: "Slow down, repeat, skip or reorder",
    pages: ["2-edit-moves"], strip: true, card: true, cardFrom: { x: 904, y: 222, w: 360 }, marks: [{ x: 916, y: 454, w: 338, h: 94 }] },
  { name: "3-keep-up", title: "Everything to keep up", label: "Pause after each move, music and more",
    pages: ["3-my-version-playing"], strip: true, card: true, cardFrom: { x: 904, y: 72, w: 360, h: 490 } },
  { name: "4-my-week", title: "Stick with it", label: "Plan your week, add it to your calendar",
    pages: ["4-my-week"], marks: [{ x: 312, y: 80, w: 152, h: 38 }, { x: 272, y: 214, w: 107, h: 169 }] },
  { name: "5-open-on-phone", title: "Take it with you", label: "Scan to open today's workout on your phone",
    pages: ["5-open-on-phone"], marks: [{ x: 470, y: 193, w: 340, h: 413 }, { x: 904, y: 670, w: 130, h: 30 }] },
].filter((s) => !only.length || only.includes(s.name));

const b64 = async (u) => (await readFile(u)).toString("base64");
const bold = await b64(new URL("../../public/fonts/geist-latin-700-normal.woff2", import.meta.url));
const icon = await b64(new URL("../../public/icons/icon-128.png", import.meta.url));
const cut = JSON.parse(await readFile(new URL("../evals/fixtures/cut-jacquelyn-G06CplT0MO8-2026-12-08.json", import.meta.url), "utf8"))["ownPace.cut.G06CplT0MO8"].moves;
const raw = {};
const shot = async (n) => (raw[n] ??= await b64(`${SHOTS}/raw/${n}.png`));

// A piece of a page: box `r` of screenshot `img`, drawn `k` times bigger.
const piece = (img, r, k) => `<div style="position:absolute;left:0;top:0;width:${r.w * k}px;height:${r.h * k}px;overflow:hidden">
  <div style="position:absolute;left:${-r.x * k}px;top:${-r.y * k}px;width:${1280 * k}px;height:${800 * k}px;background:url(data:image/png;base64,${img}) 0 0/100% 100%"></div></div>`;
// Pink boxes over a piece drawn at (left, top), scale k, of page box r.
const marks = (s, r, k, left, top) => (s.marks ?? []).map((m) =>
  `<div class="mark" style="left:${left + (m.x - r.x) * k - 7}px;top:${top + (m.y - r.y) * k - 7}px;width:${m.w * k + 14}px;height:${m.h * k + 14}px"></div>`).join("");

const PLAYER = { x: 16, y: 68, w: 880, h: 495 };
function stripAt(sx, sy, sw, sh) {
  const total = cut[cut.length - 1].end;
  return cut.map((m) => { const x = (m.start / total) * sw, w = ((m.end - m.start) / total) * sw - 3;
    return `<div style="position:absolute;left:${sx + x}px;top:${sy}px;width:${w}px;height:${sh}px;border-radius:${sh / 2}px;background:${tok("op-played")};background-size:${sw}px 100%;background-position:${-x}px 0"></div>`; }).join("");
}

async function body(s) {
  if (s.videos) {
    const C = s.cardFrom, ck = 1.18, cw = C.w * ck, cl = W - 64 - cw, ct = BOX.y + 8, ch = Math.min(C.h * ck, BOX.y + BOX.h - ct);
    const card = `<div class="card" style="left:${cl}px;top:${ct}px;width:${cw}px;height:${ch}px">${piece(await shot(s.videos[s.videos.length - 1]), C, ck)}</div>`;
    const n = s.videos.length, step = 40, vw = cl - 40 - BOX.x - (n - 1) * step, vk = vw / PLAYER.w, vh = PLAYER.h * vk;
    const top0 = BOX.y + (BOX.h - vh - (n - 1) * step - 20) / 2;
    const vids = await Promise.all(s.videos.map(async (v, j) =>
      `<div class="page" style="left:${BOX.x + j * step}px;top:${top0 + j * step}px;width:${vw}px;height:${vh}px">${piece(await shot(v), PLAYER, vk)}</div>`));
    const fx = BOX.x + (n - 1) * step, fy = top0 + (n - 1) * step;
    return vids.join("") + stripAt(fx, fy + vh + 10, vw, 9) + card;
  }
  const n = s.pages.length, step = 30, k = (BOX.h - (n - 1) * step) / 800, pw = 1280 * k, ph = 800 * k;
  // With a card the pages sit to the left, so the enlarged card fits beside the label; without one they are centred.
  const x0 = s.card ? BOX.x : BOX.x + (BOX.w - pw - (n - 1) * step) / 2;
  const pages = await Promise.all(s.pages.map(async (v, j) =>
    `<div class="page" style="left:${x0 + j * step}px;top:${BOX.y + j * step}px;width:${pw}px;height:${ph}px">${piece(await shot(v), { x: 0, y: 0, w: 1280, h: 800 }, k)}</div>`));
  const fx = x0 + (n - 1) * step, fy = BOX.y + (n - 1) * step; // the front page
  // The strip: under the video picture (page x 16 to 896, just below its bottom edge at y 563).
  const strip = s.strip ? stripAt(fx + 16 * k, fy + 567 * k, 880 * k, 9 * k) : "";
  if (!s.card) return pages.join("") + marks(s, { x: 0, y: 0 }, k, fx, fy);
  // The big card runs the full height of the front page, so it covers the page's right side (Rachel: the bit of page
  // showing above and below it was distracting). cardFrom gives where on the card it starts.
  const ck = 1.18, C = { ...s.cardFrom, h: Math.min(ph / ck, 800 - s.cardFrom.y) }, cw = C.w * ck, chh = C.h * ck;
  // The card overlaps the video a little and the YouTube pages are dimmed, so the white card is the brightest thing
  // and the eye lands on it first (Rachel: the video was brighter than the card, no focus).
  const cl = Math.min(fx + CARD.x * k, W - 48 - cw) - 56, ct = fy;
  const dim = s.pages.map((_, j) => `<div style="position:absolute;left:${x0 + j * step}px;top:${BOX.y + j * step}px;width:${pw}px;height:${ph}px;border-radius:12px;background:rgb(0 0 0 / 0.5)"></div>`);
  const layered = s.pages.map((_, j) => pages[j] + dim[j]).join("");
  // Paint the page's own card over in YouTube's dark background, so only the big one shows.
  const cover = `<div style="position:absolute;left:${fx + (CARD.x - 4) * k}px;top:${fy + (CARD.y - 4) * k}px;width:${(1280 - CARD.x + 4) * k - 1}px;height:${(CARD.h + 8) * k}px;background:#0f0f0f"></div>`;
  return layered + strip + cover + `<div class="card" style="left:${cl}px;top:${ct}px;width:${cw}px;height:${chh}px">${piece(await shot(s.pages[n - 1]), C, ck)}</div>` + marks(s, C, ck, cl, ct);
}

const html = async (s, i) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Geist; font-weight: 700; src: url(data:font/woff2;base64,${bold}) format("woff2"); }
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: ${BANDS[i % 2]}; font-family: Geist, sans-serif; color: ${TEXT}; }
h1 { position: absolute; top: 14px; left: 44px; right: 44px; margin: 0; font-weight: 700; font-size: 58px; line-height: 72px;
  letter-spacing: -0.02em; text-align: ${i % 2 ? "right" : "left"}; white-space: nowrap; }
.label { position: absolute; left: 44px; bottom: 16px; font-weight: 700; font-size: 46px; line-height: 64px; letter-spacing: -0.02em; }
.logo { position: absolute; right: 44px; bottom: 20px; width: 56px; height: 56px; border-radius: 14px; }
.page, .card { position: absolute; overflow: hidden; border-radius: 12px; box-shadow: 0 18px 44px rgb(32 32 36 / 0.22), 0 2px 8px rgb(32 32 36 / 0.1); }
.card { border-radius: 16px; box-shadow: 0 28px 70px rgb(0 0 0 / 0.45), 0 4px 14px rgb(0 0 0 / 0.25); }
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
