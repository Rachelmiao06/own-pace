// Method a: the extension's own keyword cut, run on the same captions. Two versions:
//   keywords-main  = src/features/moves/heuristic.ts on main ("next", "other side" cue phrases)
//   keywords-pr41  = the same file on the open fast-start branch (pose-name matching)
// The TypeScript is bundled on the fly with esbuild (already a dev dependency); nothing in src/ is touched.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { CACHE, ROOT, transcript, videoInfo } from "./lib/youtube.mjs";
import { cleanMoves, saveResult } from "./lib/store.mjs";
import { videos } from "./videos.mjs";

const refs = { "keywords-main": "origin/main", "keywords-pr41": process.env.PR41_REF ?? "b11017f" };

async function loadCut(method, ref) {
  const dir = join(CACHE, "src", method);
  mkdirSync(dir, { recursive: true });
  const tar = execFileSync("git", ["archive", ref, "src/features/moves", "src/shared"], { maxBuffer: 1e8, cwd: join(ROOT, "../../..") });
  execFileSync("tar", ["-x", "-C", dir], { input: tar });
  const outfile = join(dir, "heuristic.mjs");
  await build({ entryPoints: [join(dir, "src/features/moves/heuristic.ts")], bundle: true, format: "esm", outfile, logLevel: "silent" });
  return (await import(pathToFileURL(outfile).href)).movesFromCaptions;
}

for (const [method, ref] of Object.entries(refs)) {
  const movesFromCaptions = await loadCut(method, ref);
  for (const video of videos) {
    const info = await videoInfo(video.id);
    const { lines } = await transcript(video.id);
    const captions = lines.map((line, index) => ({ index, start: line.start, text: line.text }));
    const t0 = performance.now();
    const moves = movesFromCaptions(captions, info.duration);
    const seconds = (performance.now() - t0) / 1000;
    const result = {
      method, model: "none", videoId: video.id, run: 1, seconds, usage: null, costUsd: 0,
      moves: cleanMoves(moves, info.duration),
      ...(captions.length === 0 ? { error: "no captions, so nothing to cut" } : {}),
    };
    await saveResult(result);
    console.log(method, video.id, `${result.moves.length} moves`, result.error ?? "");
  }
}
