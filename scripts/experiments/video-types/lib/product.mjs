// Loads the extension's own code (read-only, from src/ of this checkout) so the catalogue measures what the
// product really does. Nothing in src/ is changed; esbuild (already a dev dependency) bundles it into .cache/.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = join(ROOT, "../../..");
export const CACHE = join(ROOT, ".cache");

const entry = `
export { captionTracks, pickCaptionTrack, parseTimedText, needsPoToken } from "${REPO}/src/features/captions/timedtext";
export { parseChapters, parseVideoDetails, parseTranscriptPanel, buildTranscriptParams } from "${REPO}/src/features/captions/parse";
export { parseDescriptionChapters, descriptionFromPlayer } from "${REPO}/src/features/captions/description-chapters";
export { captionsContent } from "${REPO}/src/features/captions/content";
export { movesFromChapters } from "${REPO}/src/features/moves/chapters";
export { captionParts, movesFromCaptions, goodEnough } from "${REPO}/src/features/moves/heuristic";
export { refineChapters } from "${REPO}/src/features/moves/refine";
export { movesSettings, geminiSettings } from "${REPO}/src/features/moves/content";
export { cutWithGemini, piecesOf } from "${REPO}/src/features/moves/gemini-cut";
export { askGemini, buildGeminiRequest, readGeminiReply, GeminiError, GEMINI_MODEL, GEMINI_PRICE } from "${REPO}/src/lib/gemini";
`;

let loaded;
export async function product() {
  if (loaded) return loaded;
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, "product-entry.ts");
  writeFileSync(file, entry);
  const outfile = join(CACHE, "product.mjs");
  await build({ entryPoints: [file], bundle: true, format: "esm", platform: "node", outfile, logLevel: "silent" });
  loaded = await import(pathToFileURL(outfile).href + `?t=${Date.now()}`);
  return loaded;
}

/** fineChapters() from src/features/moves/moves.ts, copied (that file pulls in chrome storage, so it is not bundled). */
export function fineChapters(chapters, duration, p) {
  return chapters.length >= 3 && duration > 0 && duration / chapters.length <= p.geminiSettings.fineChapterSeconds;
}

/**
 * The cut without a key, the same steps as cutVideo() in src/features/moves/moves.ts:
 * 3 or more chapters -> chapters, cut again inside with the captions; otherwise the caption guess; otherwise nothing.
 */
export function noKeyCut(p, { chapters, captions, duration }) {
  if (duration > p.movesSettings.maxVideoSeconds) return { source: "none", moves: [], why: "longer than 3 hours" };
  const fromChapters = p.movesFromChapters(chapters, duration);
  if (fromChapters) return { source: "chapters", moves: p.refineChapters(fromChapters, p.captionParts(captions, duration), duration), plainChapters: fromChapters.length };
  const guess = captions.length ? p.movesFromCaptions(captions, duration) : [];
  if (guess.length) return { source: "captions", moves: guess };
  return { source: "none", moves: [], why: captions.length ? "captions did not name enough moves" : "no captions and fewer than 3 chapters" };
}
