// The store's small promo tile (440×280), 2026-12-08. Few words and strong contrast, so it still reads at half size
// (Chrome's guide), in the screenshots' colours.
// usage: CDP_PORT=9583 node scripts/demo/store-tile.mjs <shotsDir> <outDir>   (writes promo-tile-a.png, promo-tile-b.png)
import { readFile, writeFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { attach, newTab, closeTab, sleep } from "../evals/lib.mjs";

const [, OUT] = process.argv.slice(2);
const W = 440, H = 280;
const b64 = async (u) => (await readFile(u)).toString("base64");
const bold = await b64(new URL("../../public/fonts/geist-latin-700-normal.woff2", import.meta.url));
const icon = await b64(new URL("../../public/icons/icon-128.png", import.meta.url));
const tokens = await readFile(new URL("../../src/shared/tokens.css", import.meta.url), "utf8");
const tok = (n) => tokens.match(new RegExp(`--${n}:\\s*([^;]+);`))[1].trim();
// What real promo tiles do (Enhancer for YouTube, Glasp, TimeTags, Adblock for YouTube in the store's search,
// 2026-12-08): no interface, just one big logo or name and at most one short line, on a plain background, so it still
// reads when the store shows it small.
const head = `<meta charset="utf-8"><style>@font-face { font-family: Geist; font-weight: 700; src: url(data:font/woff2;base64,${bold}) format("woff2"); }
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; font-family: Geist, sans-serif; color: ${tok("op-text")}; }
.c { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
</style>`;
// a (Rachel's pick, saved as docs/store/promo-tile-440x280.png): pink band (the screenshots' colour), the logo and name big in one line, the line under it.
const A = `<!doctype html><html><head>${head}<style>body { background: #f9dce8; }
.row { display: flex; align-items: center; gap: 16px; } .row img { width: 84px; height: 84px; border-radius: 20px; }
.name { font-weight: 700; font-size: 76px; letter-spacing: -0.03em; } .line { margin-top: 18px; font-weight: 700; font-size: 26px; letter-spacing: -0.01em; }</style></head><body>
<div class="c"><div class="row"><img src="data:image/png;base64,${icon}"><span class="name">FitQ</span></div><div class="line">Workouts at your own pace</div></div></body></html>`;
// b: like TimeTags: the logo on a white card in the middle of a soft pink-to-blue band, the name and line below.
const B = `<!doctype html><html><head>${head}<style>body { background: linear-gradient(120deg, #f9dce8, #e2e6f9); }
.tile { width: 112px; height: 112px; border-radius: 28px; background: #fff; display: grid; place-items: center; box-shadow: 0 10px 30px rgb(32 32 36 / 0.12); }
.tile img { width: 72px; height: 72px; } .name { margin-top: 18px; font-weight: 700; font-size: 40px; letter-spacing: -0.02em; }
.line { margin-top: 4px; font-weight: 700; font-size: 20px; opacity: 0.7; }</style></head><body>
<div class="c"><div class="tile"><img src="data:image/png;base64,${icon}"></div><div class="name">FitQ</div><div class="line">Workouts at your own pace</div></div></body></html>`;

const t = await newTab("about:blank");
const p = await attach((x) => x.id === t.id);
await p.send("Page.enable");
await p.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
for (const [name, html] of [["promo-tile-a", A], ["promo-tile-b", B]]) {
  const f = await p.send("Page.getFrameTree");
  await p.send("Page.setDocumentContent", { frameId: f.result.frameTree.frame.id, html });
  await p.ev(`document.fonts.ready.then(() => 1)`); await sleep(1000);
  const r = await p.send("Page.captureScreenshot", { format: "png" });
  const tmp = `${OUT}/.${name}.png`;
  await writeFile(tmp, Buffer.from(r.result.data, "base64"));
  execFileSync("python3", ["-c", `import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert("RGB").resize((${W}, ${H}), Image.LANCZOS)\nim.save(sys.argv[2], optimize=True)`, tmp, `${OUT}/${name}.png`]);
  await rm(tmp);
  console.log("saved", `${OUT}/${name}.png`);
}
p.close(); await closeTab(t.id); process.exit(0);
