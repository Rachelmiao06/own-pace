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

/**
 * The art sits above the card's loading ring (drawn in CSS, not here) in a 128 x 80 px slot; it is made at 2x.
 * The frames are generated landscape (1536 x 1024) because the figure lies on the floor.
 */
const ART_W = 256, ART_H = 160;
const GEN_SIZE = "1536x1024";

const LINE =
  "Very minimal hand-drawn fine-liner drawing: one thin, even, dark brown-black ink line (#2D1C19) only. No filled " +
  "shapes at all, no solid colour anywhere, no shading, no hatching; even the hair bun is an outline. Simple head with " +
  "a small neat bun, no face details. A slim woman in a plain fitted top and leggings, drawn as outlines. Calm, " +
  "grown-up, editorial illustration, not cartoonish. Seen from the side, facing the right side of the image. Plain " +
  "flat warm cream-rose background (#F3E3D8) filling the whole image. No floor line, no mat, no shadow, no circles, " +
  "no background shapes, no props, no text, no border. The figure is centred and small, about half the image width, " +
  "with lots of empty space around her; the floor she lies on is invisible, at about two thirds of the image height.";

/** Rachel's pick (2026-12-03): floor stretches, the deepest one (the hero) is a long cobra. */
const HERO_POSE =
  "A woman in a full cobra, an upward-facing stretch on the floor: lying face-down with her legs long behind her and " +
  "the tops of her feet on the floor, hands under her shoulders, arms nearly straight, chest lifted high and open, one " +
  "long smooth arch from her toes through her back to the crown of her head, shoulders relaxed, a real, satisfying stretch.";

/**
 * About 3.7 s per loop: child's pose (rest) -> glide forward -> lie flat -> cobra (held) -> back. Holds are multiples
 * of 40 ms (the concat input's step); the last is 40 ms short because the encoder repeats the last frame for 40 ms.
 * The hero is itself the cobra (`hero`); a frame can reuse another (`copy`) instead of an API call. Only 01-04 are
 * generated, with the hero as the reference image.
 */
const FRAMES = [
  { id: "01", ms: 720, pose: "child's pose: kneeling, sitting back on her heels, torso folded forward over her thighs, forehead resting on the floor, both arms stretched long forward on the floor, palms down" },
  { id: "02", ms: 320, pose: "gliding forward out of child's pose: knees still on the floor, hips lifting and travelling forward, chest low and sliding forward close to the floor, hands on the floor ahead of her" },
  { id: "03", ms: 400, pose: "lying flat face-down on the floor, legs long behind her, hands on the floor beside her chest, elbows bent and close to her body, forehead just above the floor" },
  { id: "04", ms: 320, pose: "a low cobra: lying face-down, legs long, hands under her shoulders, elbows bent, chest lifted a little off the floor, gaze forward" },
  { id: "05", ms: 920, hero: true },
  { id: "06", ms: 320, copy: "04" },
  { id: "07", ms: 400, copy: "03" },
  { id: "08", ms: 280, copy: "02" },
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
    body: JSON.stringify({ model, prompt, n, size: GEN_SIZE, quality: "high", background: "opaque", output_format: "png" }),
  });
  log({ call: "generations", model, n, quality: "high", usage: body.usage ?? null });
  return body;
}

async function edit(model, refFile, prompt) {
  calls++;
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", prompt);
  form.append("size", GEN_SIZE);
  form.append("quality", "high");
  form.append("image[]", new Blob([readFileSync(refFile)], { type: "image/png" }), basename(refFile));
  const body = await api("/images/edits", { method: "POST", body: form });
  log({ call: "edits", model, ref: basename(refFile), quality: "high", usage: body.usage ?? null });
  return body;
}

function ffmpeg(args) {
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
}


// The art's page is pure white and the card draws it with mix-blend-mode: multiply, so white becomes exactly the
// card's colour under any colour handling (a cream page showed as a faint box: lossy WebP and the browser's colour
// handling put an image's cream a few units off the CSS one). Opaque, because ffmpeg's animated WebP keeps earlier
// frames under transparent pixels.
const BG = { r: 0xff, g: 0xff, b: 0xff };

/** Raw RGB pixels of an image scaled to w x h. */
function pixels(file, w, h) {
  return execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", file, "-vf", `scale=${w}:${h}`,
    "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 64 * 1024 * 1024 });
}

/** The page colour (mean of the four corners) and the ink's box, in source pixels (1536 x 1024). */
function measure(file) {
  const w = 768, h = 512, k = 2, px = pixels(file, w, h);
  const at = (x, y) => { const i = (y * w + x) * 3; return [px[i], px[i + 1], px[i + 2]]; };
  const corners = [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]].map(([x, y]) => at(x, y));
  const bg = [0, 1, 2].map((c) => corners.reduce((sum, p) => sum + p[c], 0) / 4);
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.max(...at(x, y)) < 150) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { bg, box: { x0: x0 * k, x1: (x1 + 1) * k, y0: y0 * k, y1: (y1 + 1) * k } };
}

/**
 * One frame, normalised: the page mapped to pure white (see BG), the ink thickened so it survives the shrink, the floor
 * (lowest ink) pinned to the same height and the crop `view` (fixed for every frame) cut out, then scaled to the slot.
 */
function normalise(src, dest, view, floorY) {
  const { bg, box } = measure(src);
  const dy = Math.round(box.y1 - floorY);
  const lut = ["r", "g", "b"].map((c, i) => `${c}='clip(val*${BG[c]}*1.07/${bg[i].toFixed(1)},0,255)'`).join(":"); // 7% over: paper noise becomes pure white
  const hex = "0x" + [BG.r, BG.g, BG.b].map((v) => v.toString(16).padStart(2, "0")).join("");
  const M = 400;
  ffmpeg(["-i", src, "-vf", [
    "scale=1536:1024", "format=rgb24", `lutrgb=${lut}`, "erosion",
    `pad=${1536 + 2 * M}:${1024 + 2 * M}:${M}:${M}:color=${hex}`,
    `crop=${view.w}:${view.h}:${M + view.x}:${M + view.y + dy}`,
    `scale=${ART_W}:${ART_H}:flags=lanczos`,
  ].join(","), dest]);
}

// ---------------------------------------------------------------------------------------------------------------

const [cmd, ...args] = process.argv.slice(2);

if (cmd === "model") {
  const { model, all } = await pickModel();
  console.log("image models on this account:\n  " + all.join("\n  "));
  console.log("using:", model);
} else if (cmd === "hero") {
  const n = Number(args[0] ?? 3);
  const { model } = await pickModel();
  console.log("model:", model, "quality: high");
  const body = await generate(model, `${HERO_POSE} ${LINE}`, n);
  body.data.forEach((d, i) => save(d.b64_json, join(SRC, `hero-floor-${"abcdefgh"[i]}.png`)));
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
    const prompt =
      `Redraw this exact same woman, same drawing, same thin line, same clothes, same size and the same invisible floor ` +
      `height in the image, same plain cream-rose background; only the pose changes. Her hands stay in about the same ` +
      `place on the floor. New pose: ${f.pose}. ${LINE}`;
    const body = await edit(model, ref, prompt);
    save(body.data[0].b64_json, file);
  }
} else if (cmd === "animate") {
  const missing = FRAMES.filter((f) => !existsSync(join(SRC, `frame-${f.id}.png`))).map((f) => f.id);
  if (missing.length) throw new Error(`Missing frames ${missing.join(", ")}; run "frames <hero.png>" first.`);
  // The crop is one box for every frame: around the union of all frames' ink (floors pinned to the hero's), 8:5,
  // with a margin, so nothing moves but the figure and every pose fits.
  const NORM = join(tmpdir(), "unrush-stretch-norm"); // working files, not committed
  mkdirSync(NORM, { recursive: true });
  const hero = measure(join(SRC, `frame-${FRAMES.find((f) => f.hero).id}.png`));
  const floorY = hero.box.y1;
  const boxes = FRAMES.map((f) => measure(join(SRC, `frame-${f.id}.png`)).box);
  const u = { x0: Math.min(...boxes.map((b) => b.x0)), x1: Math.max(...boxes.map((b) => b.x1)),
    y0: Math.min(...boxes.map((b) => b.y0 - (b.y1 - floorY))), y1: floorY };
  const vw = Math.round(Math.max(u.x1 - u.x0, ((u.y1 - u.y0) * ART_W) / ART_H) * 1.4);
  const vh = Math.round((vw * ART_H) / ART_W);
  const view = { w: vw, h: vh, x: Math.round((u.x0 + u.x1 - vw) / 2), y: Math.round((u.y0 + u.y1 - vh) / 2) };
  console.log("crop:", JSON.stringify(view), "floor:", floorY);
  for (const f of FRAMES) normalise(join(SRC, `frame-${f.id}.png`), join(NORM, `frame-${f.id}.png`), view, floorY);
  // A concat list gives each frame its own hold time; the last entry is repeated so its duration is honoured.
  const list = FRAMES.map((f) => `file '${join(NORM, `frame-${f.id}.png`)}'\nduration ${f.ms / 1000}`).join("\n");
  const listFile = join(NORM, "concat.txt");
  writeFileSync(listFile, `${list}\nfile '${join(NORM, `frame-${FRAMES.at(-1).id}.png`)}'\n`);
  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, "stretch.webp");
  const still = join(OUT, "stretch-still.webp");
  const total = FRAMES.reduce((sum, f) => sum + f.ms, 0);
  ffmpeg(["-f", "concat", "-safe", "0", "-i", listFile, "-fps_mode", "passthrough", "-enc_time_base", "1:1000",
    "-c:v", "libwebp", "-lossless", "1", "-quality", "100", "-compression_level", "6", "-loop", "0", "-an", out]);
  ffmpeg(["-i", join(NORM, `frame-${FRAMES.find((f) => f.hero).id}.png`), "-c:v", "libwebp", "-lossless", "1", "-quality", "100", still]);
  const kb = (file) => (readFileSync(file).length / 1024).toFixed(1);
  console.log(`saved public/art/stretch.webp (${kb(out)} KB, ${total} ms per loop, ${ART_W} x ${ART_H} px)`);
  console.log(`saved public/art/stretch-still.webp (${kb(still)} KB)`);
} else if (cmd === "sheet") {
  // Every hero take (the chosen one marked), then the frames in loop order, each labelled.
  const chosen = basename(args[0] ?? "hero-floor-a.png");
  const heroes = readdirSync(SRC).filter((f) => /^hero-.*\.png$/.test(f)).sort();
  const items = [
    ...heroes.map((f) => ({ file: join(SRC, f), label: f === chosen ? `${f} (chosen)` : f })),
    ...FRAMES.map((f) => ({
      file: join(SRC, `frame-${f.id}.png`),
      label: `${f.id} · ${f.ms} ms${f.hero ? " · hero" : f.copy ? ` · = ${f.copy}` : ""}`,
    })),
  ].filter((i) => existsSync(i.file));
  const font = "/System/Library/Fonts/Supplemental/Arial.ttf";
  const cols = 4, cellW = 400, cellH = 300, rows = Math.ceil(items.length / cols);
  const parts = items.map((it, i) =>
    `[${i}:v]scale=360:240,pad=${cellW}:${cellH}:20:10:color=0xF3E3D8,` +
    `drawtext=fontfile=${font}:text='${it.label.replace(/[:']/g, "")}':x=(w-tw)/2:y=${cellH - 40}:fontsize=18:fontcolor=0x2D1C19[s${i}]`);
  const layout = items.map((_, i) => `${(i % cols) * cellW}_${Math.floor(i / cols) * cellH}`).join("|");
  const stack = items.map((_, i) => `[s${i}]`).join("") + `xstack=inputs=${items.length}:layout=${layout}:fill=0xF3E3D8`;
  ffmpeg([...items.flatMap((it) => ["-i", it.file]), "-filter_complex", `${parts.join(";")};${stack}`,
    "-frames:v", "1", join(SRC, "contact-sheet.png")]);
  console.log(`saved assets-src/stretch/contact-sheet.png (${items.length} images, ${cols} x ${rows})`);
} else {
  console.log("usage: node scripts/make-stretch-art.mjs model | hero [n] | frames <hero.png> [ids] | animate | sheet <hero.png>");
  process.exit(cmd ? 1 : 0);
}

if (calls) console.log(`API calls this run: ${calls}`);
