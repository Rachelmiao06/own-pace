// Measures the cut without a key on a fixed set of real videos, offline, with this checkout's own code.
// Video data is read (and cached) by scripts/experiments/video-types/lib/read.mjs: the same requests the extension
// makes, signed out, no browser, no sound. Captions stay in that git-ignored cache; only counts and move names are
// written here.
//   node docs/experiments/quick-cut-languages/measure.mjs before|after|rough
// "rough" (issue 108): chapters that fail the check are still used when the captions give nothing.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { readVideo } from "../../../scripts/experiments/video-types/lib/read.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "../../..");
const label = process.argv[2] ?? "after";

export const videos = [
  // Not English, no chapters: the caption cut is the only quick source.
  { id: "a376zRhSXXI", group: "not English", note: "Spanish yoga, Xuan Lan" },
  { id: "5RlayY0zT-E", group: "not English", note: "Spanish pilates, Move With Nicole en Español (auto chapters)" },
  { id: "e01Lfv0CD6k", group: "not English", note: "German yoga flow, Mady Morrison" },
  { id: "UErN1VLCXC0", group: "not English", note: "German beginner yoga, Mady Morrison" },
  { id: "SMz1dHXI-1w", group: "not English", note: "French beginner yoga, Yoga avec Joëlle (also an English dub track)" },
  { id: "MhXgVY8wlbE", group: "not English", note: "French yoga flow, Marine" },
  { id: "Wg8VnUkFkcM", group: "not English", note: "Korean yoga stretch, 에일린 mind yoga" },
  { id: "moYiLzcj89U", group: "not English", note: "Chinese Baduanjin, written Chinese captions" },
  // Junk chapters.
  { id: "VdOwkFOCExg", group: "junk chapters", note: "Japanese yoga: 動画紹介 / レッスン / レッスン解説 / 告知" },
  { id: "Z46Q04AfAWQ", group: "junk chapters", note: "Pilates: intro / warm up / main workout / cool down" },
  { id: "_1vWvGfR0yc", group: "junk chapters", note: "Eleni Fit HIIT: Warm Up / Workout (27 min) / Cool Down" },
  { id: "3qiBpMkaAMw", group: "junk chapters", note: "Juice & Toya: Introduction and warm up / Circuit one / Intermission / Circuit two / Cool down" },
  { id: "BwKKhqZWkEQ", group: "junk chapters", note: "MadFit HIIT: Introduction / Warm-up / Standing HIIT Workout / Cool down" },
  // Controls that must not get worse.
  { id: "OMu6OKF5Z1k", group: "control", note: "English talky yoga, no chapters" },
  { id: "vNyJuQuuMC8", group: "control", note: "English yoga, YouTube's 12 auto chapters" },
  { id: "L0Ji6oTAovo", group: "control", note: "English HIIT, 6 coarse auto chapters" },
  { id: "L_xrDAtykMI", group: "control", note: "Tom Merrick, creator chapters one per move" },
  { id: "f3EiRou9p3o", group: "control", note: "Korean HIIT, 25 bilingual creator chapters" },
  { id: "-Lqg9xZU9CA", group: "control", note: "Chinese stretch, 25 bilingual creator chapters" },
];

async function product() {
  const cache = join(REPO, "scripts/experiments/video-types/.cache");
  mkdirSync(cache, { recursive: true });
  const entry = join(cache, `quick-cut-entry-${label}.ts`);
  // Only names that exist on both sides of the change are required; the new ones are optional.
  writeFileSync(entry, `export * from "${REPO}/src/features/moves/heuristic";
export * from "${REPO}/src/features/moves/chapters";
export * from "${REPO}/src/features/moves/language";
export { refineChapters } from "${REPO}/src/features/moves/refine";
export { movesSettings } from "${REPO}/src/features/moves/content";
`);
  const outfile = join(cache, `quick-cut-${label}.mjs`);
  await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile, logLevel: "silent" });
  return import(pathToFileURL(outfile).href + `?t=${Date.now()}`);
}

/** The cut without a key, the same steps as cutVideo() in src/features/moves/moves.ts. */
function quickCut(p, { chapters, captions, duration }) {
  if (duration > p.movesSettings.maxVideoSeconds) return { source: "none", moves: [], why: "longer than 3 hours" };
  const parts = p.captionParts(captions, duration);
  const doubt = p.chapterDoubt?.(chapters, duration) ?? null;
  const plain = doubt ? null : p.movesFromChapters(chapters, duration);
  if (plain) {
    const finer = p.refineChapters(plain, parts, duration);
    const long = p.tooLongPart?.(finer) ?? null;
    if (!long) return { source: "chapters", moves: finer, plainChapters: plain.length };
    return fromCaptions(p, captions, duration, `chapters not used: ${long}`, finer);
  }
  const rough = doubt ? p.movesFromChapters(chapters, duration) : null;
  return fromCaptions(p, captions, duration, doubt ? `chapters not used: ${doubt}` : null, rough);
}

function fromCaptions(p, captions, duration, chapterWhy, rough = null) {
  const guess = captions.length ? p.movesFromCaptions(captions, duration) : [];
  if (guess.length) return { source: "captions", moves: guess, why: chapterWhy };
  if (label === "rough" && rough?.length) return { source: "rough", moves: rough, why: `rough chapters (${chapterWhy})` };
  return { source: "none", moves: [], why: [chapterWhy, captions.length ? "captions did not name enough moves" : "no captions"].filter(Boolean).join("; ") };
}

const p = await product();
const out = [];
for (const video of videos) {
  const v = await readVideo(video.id);
  const cut = quickCut(p, v);
  const moves = cut.moves.map((m) => ({ start: Math.round(m.start), end: Math.round(m.end), name: m.name, ...(m.kind ? { kind: m.kind } : {}) }));
  const real = moves.filter((m) => m.kind !== "talk");
  const longest = real.length ? Math.max(...real.map((m) => m.end - m.start)) : 0;
  const language = p.captionLanguage?.(v.captions) ?? "en (only English known)";
  out.push({ ...video, title: v.title, seconds: v.duration, chapters: v.chapters.length, chapterSource: v.chapterSource, captionLines: v.captions.length, language, source: cut.source, why: cut.why ?? null, parts: moves.length, moveParts: real.length, longestPartSeconds: longest, moves });
  console.log(video.id.padEnd(12), video.group.padEnd(14), String(language).slice(0, 3).padEnd(4), cut.source.padEnd(9), `${real.length} moves`.padStart(9), `longest ${longest}s`.padStart(13), cut.why ?? "", "|", real.slice(0, 6).map((m) => m.name).join(" · ").slice(0, 110));
}
writeFileSync(join(HERE, `${label}.json`), JSON.stringify(out, null, 1) + "\n");
