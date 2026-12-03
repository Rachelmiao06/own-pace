// Runs the cut without a key (the extension's own code, see lib/product.mjs) on every sample.
// Saves results/nokey/<id>.json and prints one line per video.   node cut-nokey.mjs [videoId ...]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, noKeyCut, product } from "./lib/product.mjs";
import { readVideo } from "./lib/read.mjs";
import { samples } from "./samples.src.mjs";

const p = await product();
const dir = join(ROOT, "results", "nokey");
mkdirSync(dir, { recursive: true });
const only = process.argv.slice(2);
for (const sample of samples) {
  if (only.length && !only.includes(sample.id)) continue;
  const v = await readVideo(sample.id);
  const t0 = performance.now();
  const cut = noKeyCut(p, v);
  const ms = Math.round(performance.now() - t0);
  const moves = cut.moves.map((m) => ({ start: Math.round(m.start), end: Math.round(m.end), name: m.name, ...(m.kind ? { kind: m.kind } : {}) }));
  const real = moves.filter((m) => m.kind !== "talk");
  const longest = real.length ? Math.max(...real.map((m) => m.end - m.start)) : 0;
  const result = {
    videoId: sample.id, type: sample.type, seconds: v.duration, source: cut.source, why: cut.why ?? null,
    chaptersBeforeCutAgain: cut.plainChapters ?? null, parts: moves.length, talkParts: moves.length - real.length,
    averagePartSeconds: moves.length ? Math.round(v.duration / moves.length) : 0, longestPartSeconds: longest, cutMs: ms, moves,
  };
  writeFileSync(join(dir, `${sample.id}.json`), JSON.stringify(result, null, 1) + "\n");
  console.log(sample.id, sample.type.padEnd(20), `${Math.round(v.duration / 60)}m`.padStart(4), cut.source.padEnd(8), `${moves.length} parts`.padStart(9), cut.plainChapters ? `(from ${cut.plainChapters} chapters)` : "", `avg ${result.averagePartSeconds}s longest ${longest}s`, cut.why ?? "", "|", moves.slice(1, 5).map((m) => m.name).join(" · ").slice(0, 90));
}
