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

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "assets-src/stretch");
const OUT = join(ROOT, "public/art");
const FFMPEG = existsSync("/Users/mac/.local/bin/ffmpeg") ? "/Users/mac/.local/bin/ffmpeg" : "ffmpeg";
const API = "https://api.openai.com/v1";

/** The loading slot is 72 px; the animation is made at 2x for sharpness. */
const SLOT_PX = 72;
const ANIM_PX = SLOT_PX * 2;

const STYLE = [
  "Minimal hand-drawn fine-liner ink line drawing, a single continuous-feeling dark brown-black line (#2D1C19),",
  "even line weight, no shading, no hatching, no fills except one small hot-pink (#E8457A) accent: the woman's fitted crop top.",
  "Simple head with a small neat bun, no face details at all. Calm, grown-up, editorial illustration, not cartoonish.",
  "Plain flat warm cream-rose background (#F3E3D8) filling the whole square, nothing else: no floor texture, no shadow,",
  "no text, no border. The full figure is centred, head to feet visible, with generous even margin on every side.",
].join(" ");

const HERO_POSE =
  "A slim woman in leggings and the pink crop top doing a deep standing side stretch: feet together, both arms reaching " +
  "high overhead with palms together, her whole body arcing to her left in one long smooth curve from feet to fingertips.";

/** About 3 s per loop; the deepest stretches hold a little longer. `mirror` flips an existing frame instead of a call. */
const FRAMES = [
  { id: "01", ms: 360, pose: "standing tall and relaxed, feet together, arms resting by her sides" },
  { id: "02", ms: 260, pose: "standing tall, both arms rising out to the sides at shoulder height" },
  { id: "03", ms: 300, pose: "standing tall, both arms straight overhead, palms together, body perfectly upright" },
  { id: "04", ms: 260, pose: "arms overhead, palms together, body beginning to arc gently to her left, a slight curve" },
  { id: "05", ms: 520, pose: "arms overhead, palms together, the deepest side stretch arcing to her left in one long curve" },
  { id: "06", ms: 260, pose: "arms overhead, palms together, coming back up, a slight curve to her left" },
  { id: "07", ms: 260, pose: "arms overhead, palms together, body beginning to arc gently to her right, a slight curve", mirror: "04" },
  { id: "08", ms: 520, pose: "arms overhead, palms together, the deepest side stretch arcing to her right in one long curve", mirror: "05" },
  { id: "09", ms: 260, pose: "arms overhead, palms together, coming back up, a slight curve to her right", mirror: "06" },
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
  form.append("input_fidelity", "high");
  form.append("image[]", new Blob([readFileSync(refFile)], { type: "image/png" }), basename(refFile));
  const body = await api("/images/edits", { method: "POST", body: form });
  log({ call: "edits", model, ref: basename(refFile), quality: "high", usage: body.usage ?? null });
  return body;
}

function ffmpeg(args) {
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });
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
  const body = await generate(model, `${HERO_POSE} ${STYLE}`, n);
  body.data.forEach((d, i) => save(d.b64_json, join(SRC, `hero-${"abcdefgh"[i]}.png`)));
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
    if (f.mirror) {
      ffmpeg(["-i", join(SRC, `frame-${f.mirror}.png`), "-vf", "hflip", file]);
      console.log("mirrored", `frame-${f.mirror}.png ->`, basename(file));
      continue;
    }
    const prompt =
      `Redraw this exact same woman, same drawing, same line weight, same pink top, same framing and size in the square, ` +
      `same plain cream-rose background, only the pose changes. New pose: ${f.pose}. ${STYLE}`;
    const body = await edit(model, ref, prompt);
    save(body.data[0].b64_json, file);
  }
} else if (cmd === "animate") {
  const missing = FRAMES.filter((f) => !existsSync(join(SRC, `frame-${f.id}.png`))).map((f) => f.id);
  if (missing.length) throw new Error(`Missing frames ${missing.join(", ")}; run "frames <hero.png>" first.`);
  // A concat list gives each frame its own hold time; the last entry is repeated so its duration is honoured.
  const list = FRAMES.map((f) => `file '${join(SRC, `frame-${f.id}.png`)}'\nduration ${f.ms / 1000}`).join("\n");
  const listFile = join(SRC, ".concat.txt");
  writeFileSync(listFile, `${list}\nfile '${join(SRC, `frame-${FRAMES.at(-1).id}.png`)}'\n`);
  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, "stretch.webp");
  const total = FRAMES.reduce((s, f) => s + f.ms, 0);
  ffmpeg([
    "-f", "concat", "-safe", "0", "-i", listFile,
    "-vf", `scale=${ANIM_PX}:${ANIM_PX}:flags=lanczos,fps=25`,
    "-c:v", "libwebp", "-lossless", "0", "-quality", "80", "-compression_level", "6", "-loop", "0", "-an", out,
  ]);
  ffmpeg(["-i", join(SRC, "frame-05.png"), "-vf", `scale=${ANIM_PX}:${ANIM_PX}:flags=lanczos`, "-quality", "85", join(OUT, "stretch-still.webp")]);
  const kb = (f) => (readFileSync(f).length / 1024).toFixed(1);
  console.log(`saved public/art/stretch.webp (${kb(out)} KB, ${total} ms per loop, ${ANIM_PX}px)`);
  console.log(`saved public/art/stretch-still.webp (${kb(join(OUT, "stretch-still.webp"))} KB)`);
} else if (cmd === "sheet") {
  const hero = resolve(args[0] ?? join(SRC, "hero-a.png"));
  const files = [hero, ...FRAMES.map((f) => join(SRC, `frame-${f.id}.png`))].filter(existsSync);
  const inputs = files.flatMap((f) => ["-i", f]);
  const cols = 5, rows = Math.ceil(files.length / cols);
  const scaled = files.map((_, i) => `[${i}:v]scale=320:320,pad=340:340:10:10:color=0xF3E3D8[s${i}]`).join(";");
  const layout = files.map((_, i) => `${(i % cols) * 340}_${Math.floor(i / cols) * 340}`).join("|");
  const stack = files.map((_, i) => `[s${i}]`).join("") + `xstack=inputs=${files.length}:layout=${layout}:fill=0xF3E3D8`;
  ffmpeg([...inputs, "-filter_complex", `${scaled};${stack}`, "-frames:v", "1", join(SRC, "contact-sheet.png")]);
  console.log(`saved assets-src/stretch/contact-sheet.png (${files.length} images, ${cols}x${rows}: hero, then frames 01-09)`);
} else {
  console.log("usage: node scripts/make-stretch-art.mjs model | hero [n] | frames <hero.png> [ids] | animate | sheet <hero.png>");
  process.exit(cmd ? 1 : 0);
}

if (calls) console.log(`API calls this run: ${calls}`);
