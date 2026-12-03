// Build-time only: makes the card's loading animation (a hand-drawn woman in a slow standing side stretch)
// with the OpenAI image API. Never imported by the extension and never copied into dist/.
//
// The key is read from OPENAI_API_KEY in .env.local (this checkout, then the main checkout). It is never printed,
// written to a file or bundled.
//
//   node scripts/make-stretch-art.mjs model              which image model will be used
//   node scripts/make-stretch-art.mjs hero [n]           hero frame (deepest stretch) + variants -> hero-a.png, hero-b.png…
//   node scripts/make-stretch-art.mjs frames <hero.png> [1,4]   frames from the approved hero (optionally only some)
//   node scripts/make-stretch-art.mjs animate            frames -> public/art/stretch.webp (looping)
//   node scripts/make-stretch-art.mjs sheet <hero.png>   contact sheet of hero + frames -> assets-src/stretch/contact-sheet.png
//
// Every API call is appended to assets-src/stretch/log.jsonl (model, size, quality, usage; no key).

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, copyFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "assets-src/stretch");
const OUT = join(ROOT, "public/art");
const FFMPEG = existsSync("/Users/mac/.local/bin/ffmpeg") ? "/Users/mac/.local/bin/ffmpeg" : "ffmpeg";
const API = "https://api.openai.com/v1";

/** The loading slot is 72 px; the animation is made at 2x for sharpness. */
const SLOT_PX = 72;
const ANIM_PX = SLOT_PX * 2;

const LINE =
  "Minimal hand-drawn fine-liner ink line drawing, a single continuous-feeling dark brown-black line (#2D1C19), " +
  "even line weight, no shading, no hatching. Simple head with a small neat bun, no face details at all. Calm, " +
  "grown-up, editorial illustration, not cartoonish. Plain flat warm cream-rose background (#F3E3D8) filling the whole " +
  "square. No ground line, no floor, no shadow, no background shapes, no props, no text, no border. Lots of empty space.";
const SPOT =
  "At the bottom centre, one small flat filled raspberry-red circle (#D32E6D), like a little spot or mat, seen flat-on as " +
  "a perfect round disc about a fifth of the figure's height wide; the woman stands with both feet on its centre.";

/**
 * Looks (Rachel's composition, 2026-12-03): "spot" = the red spot is the only colour, the figure is ink line only;
 * "touch" = the spot plus one tiny raspberry touch on the figure (her hair tie). "top" was the first round
 * (pink crop top, no spot), kept for the record.
 */
const LOOKS = {
  spot: `${SPOT} The woman is ink line only, wearing a plain fitted top and leggings, no colour on her at all. ${LINE}`,
  touch: `${SPOT} The woman is ink line only, wearing a plain fitted top and leggings; the only colour on her is a tiny ` +
    `raspberry-red (#D32E6D) hair tie on her bun. ${LINE}`,
  top: `No fills except one small hot-pink (#E8457A) accent: the woman's fitted crop top. ${LINE}`,
};
const lookOf = (file) => (/hero-spot/.test(file) ? "spot" : /hero-touch/.test(file) ? "touch" : "top");

const HERO_POSE =
  "A slim woman doing a deep standing side stretch: feet together, both arms reaching high overhead with palms " +
  "together, her whole body arcing to one side in one long smooth curve from feet to fingertips. The figure fills " +
  "about 70% of the image height, centred, with the spot below her feet.";

/**
 * About 3.2 s per loop; the deepest stretches hold a little longer. Holds are multiples of 40 ms (the concat input's
 * step); the last one is 40 ms short because the encoder adds one 40 ms repeat of the last frame. The approved hero is itself the deepest stretch
 * (`hero`), a frame can reuse another (`copy`) or flip one (`mirror`) instead of an API call, so both sides match.
 * Only the first four frames are generated.
 */
const FRAMES = [
  { id: "01", ms: 320, pose: "standing tall and relaxed, feet together, both arms resting down by her sides" },
  { id: "02", ms: 200, pose: "standing tall, feet together, both arms raised straight out to the sides at shoulder height, body upright" },
  { id: "03", ms: 240, pose: "standing tall, feet together, both arms straight up overhead with palms together, body perfectly upright and straight, no lean" },
  { id: "04", ms: 200, pose: "arms straight up overhead with palms together, body leaning only slightly toward the left side of the image, a gentle shallow curve, about a third of the reference's lean" },
  { id: "05", ms: 520, hero: true },
  { id: "06", ms: 200, copy: "04" },
  { id: "07", ms: 240, copy: "03" },
  { id: "08", ms: 200, mirror: "04" },
  { id: "09", ms: 520, mirror: "05" },
  { id: "10", ms: 200, mirror: "04" },
  { id: "11", ms: 240, copy: "03" },
  { id: "12", ms: 160, copy: "02" },
];

// ---------------------------------------------------------------------------------------------------------------

function readKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  const candidates = [join(ROOT, ".env.local"), "/Users/mac/dev/own-pace/.env.local"];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const line = readFileSync(file, "utf8").split("\n").find((l) => l.startsWith("OPENAI_API_KEY="));
    const value = line?.slice("OPENAI_API_KEY=".length).trim().replace(/^["']|["']$/g, "");
    if (value) return value;
  }
  console.error("OPENAI_API_KEY is missing. Add a line OPENAI_API_KEY=... to /Users/mac/dev/own-pace/.env.local.");
  process.exit(1);
}

let KEY;
let calls = 0;

async function api(path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${(KEY ??= readKey())}`, ...init.headers } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} ${res.status}: ${body?.error?.message ?? "unknown error"}`);
  return body;
}

function log(entry) {
  mkdirSync(SRC, { recursive: true });
  appendFileSync(join(SRC, "log.jsonl"), JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
}

/** Newest top image model on this account: gpt-image-* (not mini) beats dall-e; newest `created` wins. */
async function pickModel() {
  const { data } = await api("/models");
  const image = data.filter((m) => /^(gpt-image|chatgpt-image|dall-e)/.test(m.id));
  const rank = (m) => [
    /^dall-e/.test(m.id) ? 0 : 1,
    /mini|nano/.test(m.id) ? 0 : 1,
    /\d{4}-\d{2}-\d{2}$/.test(m.id) ? 0 : 1, // prefer the alias over a dated snapshot of the same model
    m.created,
  ];
  image.sort((a, b) => {
    const ra = rank(a), rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return rb[i] - ra[i];
    return 0;
  });
  if (!image.length) throw new Error("No image model on this account.");
  return { model: image[0].id, all: image.map((m) => `${m.id} (${new Date(m.created * 1000).toISOString().slice(0, 10)})`) };
}

function save(b64, file) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(b64, "base64"));
  console.log("saved", file.replace(ROOT + "/", ""));
}

async function generate(model, prompt, n) {
  calls++;
  const body = await api("/images/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, n, size: "1024x1024", quality: "high", background: "opaque", output_format: "png" }),
  });
  log({ call: "generations", model, n, quality: "high", usage: body.usage ?? null });
  return body;
}

async function edit(model, refFile, prompt) {
  calls++;
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", prompt);
  form.append("size", "1024x1024");
  form.append("quality", "high");
  form.append("image[]", new Blob([readFileSync(refFile)], { type: "image/png" }), basename(refFile));
  const body = await api("/images/edits", { method: "POST", body: form });
  log({ call: "edits", model, ref: basename(refFile), quality: "high", usage: body.usage ?? null });
  return body;
}

function ffmpeg(args) {
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
}


// --op-surface in src/shared/tokens.css: the loading slot's circle. The art is opaque (ffmpeg's animated WebP keeps
// earlier frames under transparent pixels), so its page is the circle's colour and the circle crop hides the corners.
const BG = { r: 0xe8, g: 0xd3, b: 0xca };

/** Raw RGB pixels of an image scaled to size x size. */
function pixels(file, size) {
  return execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", file, "-vf", `scale=${size}:${size}`,
    "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 64 * 1024 * 1024 });
}

const ACCENT = { r: 0xd3, g: 0x2e, b: 0x6d }; // --op-accent: the spot the figure stands on

/**
 * The page colour (mean of the four corners), the feet (centre x and lowest y of the ink in the bottom of the figure)
 * and the model's red spot (its box), all in 1024 px units. Ink is dark in every channel; the spot is saturated red.
 */
function measure(file) {
  const n = 256, k = 1024 / n, px = pixels(file, n);
  const at = (x, y) => { const i = (y * n + x) * 3; return [px[i], px[i + 1], px[i + 2]]; };
  const corners = [[4, 4], [n - 5, 4], [4, n - 5], [n - 5, n - 5]].map(([x, y]) => at(x, y));
  const bg = [0, 1, 2].map((c) => corners.reduce((sum, p) => sum + p[c], 0) / 4);
  const ink = (x, y) => Math.max(...at(x, y)) < 110;
  const red = (x, y) => { const [r, g] = at(x, y); return r - g > 60; };
  let bottom = n - 1;
  while (bottom > 0 && ![...Array(n).keys()].some((x) => ink(x, bottom))) bottom--;
  let sum = 0, count = 0;
  for (let y = bottom - 8; y <= bottom; y++) for (let x = 0; x < n; x++) if (ink(x, y)) { sum += x; count++; }
  let spot = null;
  for (let y = Math.floor(n * 0.6); y < n; y++) for (let x = 0; x < n; x++) if (red(x, y)) {
    spot ??= { x0: x, x1: x, y0: y, y1: y };
    spot.x0 = Math.min(spot.x0, x); spot.x1 = Math.max(spot.x1, x); spot.y0 = Math.min(spot.y0, y); spot.y1 = Math.max(spot.y1, y);
  }
  return {
    bg, feetX: (sum / count) * k, feetY: (bottom + 0.5) * k,
    spot: spot && { cx: ((spot.x0 + spot.x1 + 1) / 2) * k, cy: ((spot.y0 + spot.y1 + 1) / 2) * k,
      rx: ((spot.x1 - spot.x0 + 1) / 2) * k, ry: ((spot.y1 - spot.y0 + 1) / 2) * k },
  };
}

/**
 * One frame, normalised: the model's spot erased, the page mapped to --op-surface, the ink thickened a touch, the
 * feet moved to `anchor` (so the figure never slides), then `spot` painted at the same place in every frame (under the
 * ink, so the feet stay drawn on it), then margin so the 72 px circle never clips a fingertip.
 */
function normalise(src, dest, anchor, spot) {
  const { bg, feetX, feetY } = measure(src);
  const dx = Math.round(feetX - anchor.x), dy = Math.round(feetY - anchor.y);
  const lut = ["r", "g", "b"].map((c, i) => `${c}='clip(val*${BG[c]}/${bg[i].toFixed(1)},0,255)'`).join(":");
  const hex = "0x" + [BG.r, BG.g, BG.b].map((v) => v.toString(16).padStart(2, "0")).join("");
  const page = (c) => Math.round([BG.r, BG.g, BG.b][c]);
  // Erase the model's spot: saturated red becomes the page (its soft rim is covered by the painted spot).
  const erase = ["r", "g", "b"].map((c, i) => `${c}='if(gt(r(X,Y)-g(X,Y),45),${Math.round(bg[i])},${c}(X,Y))'`).join(":");
  const M = 240, PAD = 1200;
  const filters = ["scale=1024:1024", "format=rgb24", `geq=${erase}`, `lutrgb=${lut}`, "erosion", "erosion",
    `pad=${1024 + 2 * M}:${1024 + 2 * M}:${M}:${M}:color=${hex}`, `crop=1024:1024:${M + dx}:${M + dy}`];
  if (spot) {
    // Inside the ellipse, page-coloured pixels take the accent and ink stays ink (t = how much "page" a pixel is).
    const inside = `lte(pow((X-${spot.cx.toFixed(1)})/${spot.rx.toFixed(1)},2)+pow((Y-${spot.cy.toFixed(1)})/${spot.ry.toFixed(1)},2),1)`;
    const t = `clip(((r(X,Y)+g(X,Y)+b(X,Y))/3-60)/${((page(0) + page(1) + page(2)) / 3 - 60).toFixed(1)},0,1)`;
    const paint = ["r", "g", "b"].map((c) => `${c}='if(${inside},${t}*${ACCENT[c]}+(1-${t})*${c}(X,Y),${c}(X,Y))'`).join(":");
    filters.push(`geq=${paint}`);
  }
  filters.push(`pad=${PAD}:${PAD}:${(PAD - 1024) / 2}:${(PAD - 1024) / 2}:color=${hex}`, `scale=${ANIM_PX}:${ANIM_PX}:flags=lanczos`);
  ffmpeg(["-i", src, "-vf", filters.join(","), dest]);
}

// ---------------------------------------------------------------------------------------------------------------

const [cmd, ...args] = process.argv.slice(2);

if (cmd === "model") {
  const { model, all } = await pickModel();
  console.log("image models on this account:\n  " + all.join("\n  "));
  console.log("using:", model);
} else if (cmd === "hero") {
  const n = Number(args[0] ?? 3);
  const look = args[1] ?? "spot";
  const { model } = await pickModel();
  console.log("model:", model, "quality: high", "look:", look);
  const body = await generate(model, `${HERO_POSE} ${LOOKS[look]}`, n);
  const prefix = look === "top" ? "hero" : `hero-${look}`;
  body.data.forEach((d, i) => save(d.b64_json, join(SRC, `${prefix}-${"abcdefgh"[i]}.png`)));
  console.log("usage:", JSON.stringify(body.usage ?? null));
} else if (cmd === "frames") {
  const ref = resolve(args[0] ?? "");
  if (!existsSync(ref)) throw new Error("Pass the approved hero frame, e.g. assets-src/stretch/hero-a.png");
  const only = args[1]?.split(",").map((s) => s.padStart(2, "0"));
  const { model } = await pickModel();
  console.log("model:", model, "reference:", basename(ref));
  for (const f of FRAMES) {
    if (only && !only.includes(f.id)) continue;
    const file = join(SRC, `frame-${f.id}.png`);
    if (f.hero || f.copy) {
      copyFileSync(f.hero ? ref : join(SRC, `frame-${f.copy}.png`), file);
      console.log("copied", f.hero ? basename(ref) : `frame-${f.copy}.png`, "->", basename(file));
      continue;
    }
    if (f.mirror) {
      ffmpeg(["-i", join(SRC, `frame-${f.mirror}.png`), "-vf", "hflip", file]);
      console.log("mirrored", `frame-${f.mirror}.png ->`, basename(file));
      continue;
    }
    const prompt =
      `Redraw this exact same woman, same drawing, same line weight, same clothes and colours, same framing and size in ` +
      `the square, same red spot in exactly the same place and size, feet in the same place on it, same plain ` +
      `cream-rose background; only the pose changes. New pose: ${f.pose}. ${LOOKS[lookOf(ref)]}`;
    const body = await edit(model, ref, prompt);
    save(body.data[0].b64_json, file);
  }
} else if (cmd === "animate") {
  const missing = FRAMES.filter((f) => !existsSync(join(SRC, `frame-${f.id}.png`))).map((f) => f.id);
  if (missing.length) throw new Error(`Missing frames ${missing.join(", ")}; run "frames <hero.png>" first.`);
  // Every frame is normalised first: feet on the centre line (so mirrored frames don't jump), the background mapped
  // to exactly the slot circle's --op-surface, the ink thickened a touch so it survives the shrink, and margin all round so the
  // 72 px circle never clips a fingertip.
  const NORM = join(tmpdir(), "unrush-stretch-norm"); // working files, not committed
  mkdirSync(NORM, { recursive: true });
  // The hero sets the anchor: its feet stay where they are, and its spot (grown 6% to cover the model's soft rim) is
  // painted, centred under the feet, in every frame.
  const hero = measure(join(SRC, `frame-${FRAMES.find((f) => f.hero).id}.png`));
  const anchor = { x: 512, y: hero.feetY };
  const spot = hero.spot && { cx: 512, cy: hero.spot.cy, rx: hero.spot.rx * 1.06, ry: hero.spot.ry * 1.06 };
  console.log("spot:", spot ? `${Math.round(spot.rx * 2)} x ${Math.round(spot.ry * 2)} px at ${Math.round(spot.cx)}, ${Math.round(spot.cy)}` : "none (first-round look)");
  for (const f of FRAMES) normalise(join(SRC, `frame-${f.id}.png`), join(NORM, `frame-${f.id}.png`), anchor, spot);
  // A concat list gives each frame its own hold time; the last entry is repeated so its duration is honoured.
  const list = FRAMES.map((f) => `file '${join(NORM, `frame-${f.id}.png`)}'\nduration ${f.ms / 1000}`).join("\n");
  const listFile = join(NORM, "concat.txt");
  writeFileSync(listFile, `${list}\nfile '${join(NORM, `frame-${FRAMES.at(-1).id}.png`)}'\n`);
  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, "stretch.webp");
  const still = join(OUT, "stretch-still.webp");
  const total = FRAMES.reduce((sum, f) => sum + f.ms, 0);
  ffmpeg(["-f", "concat", "-safe", "0", "-i", listFile, "-fps_mode", "passthrough", "-enc_time_base", "1:1000",
    "-c:v", "libwebp", "-lossless", "0", "-quality", "82", "-compression_level", "6", "-loop", "0", "-an", out]);
  ffmpeg(["-i", join(NORM, `frame-${FRAMES.find((f) => f.hero).id}.png`), "-c:v", "libwebp", "-quality", "88", still]);
  const kb = (file) => (readFileSync(file).length / 1024).toFixed(1);
  console.log(`saved public/art/stretch.webp (${kb(out)} KB, ${total} ms per loop, ${ANIM_PX}px)`);
  console.log(`saved public/art/stretch-still.webp (${kb(still)} KB)`);
} else if (cmd === "sheet") {
  // Every hero option (the chosen one marked), then the frames in loop order, each labelled.
  const chosen = basename(args[0] ?? "hero-spot-a.png");
  const heroes = readdirSync(SRC).filter((f) => /^hero-.*\.png$/.test(f)).sort();
  const items = [
    ...heroes.map((f) => ({ file: join(SRC, f), label: f === chosen ? `${f} (chosen)` : f })),
    ...FRAMES.map((f) => ({
      file: join(SRC, `frame-${f.id}.png`),
      label: `${f.id} · ${f.ms} ms${f.hero ? " · hero" : f.copy ? ` · = ${f.copy}` : f.mirror ? ` · mirror ${f.mirror}` : ""}`,
    })),
  ].filter((i) => existsSync(i.file));
  const font = "/System/Library/Fonts/Supplemental/Arial.ttf";
  const cols = 5, cell = 340, rows = Math.ceil(items.length / cols);
  const parts = items.map((it, i) =>
    `[${i}:v]scale=300:300,pad=${cell}:${cell + 30}:20:10:color=0xF3E3D8,` +
    `drawtext=fontfile=${font}:text='${it.label.replace(/[:']/g, "")}':x=(w-tw)/2:y=${cell - 10}:fontsize=18:fontcolor=0x2D1C19[s${i}]`);
  const layout = items.map((_, i) => `${(i % cols) * cell}_${Math.floor(i / cols) * (cell + 30)}`).join("|");
  const stack = items.map((_, i) => `[s${i}]`).join("") + `xstack=inputs=${items.length}:layout=${layout}:fill=0xF3E3D8`;
  ffmpeg([...items.flatMap((it) => ["-i", it.file]), "-filter_complex", `${parts.join(";")};${stack}`,
    "-frames:v", "1", join(SRC, "contact-sheet.png")]);
  console.log(`saved assets-src/stretch/contact-sheet.png (${items.length} images, ${cols} x ${rows})`);
} else {
  console.log("usage: node scripts/make-stretch-art.mjs model | hero [n] | frames <hero.png> [ids] | animate | sheet <hero.png>");
  process.exit(cmd ? 1 : 0);
}

if (calls) console.log(`API calls this run: ${calls}`);
