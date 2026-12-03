// Where results live: results/<method>/<videoId>.run<N>.json, each
// { method, model, videoId, run, seconds, usage, costUsd, moves: [{start, end, name, kind}], error? }.
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ROOT } from "./youtube.mjs";

export const RESULTS = join(ROOT, "results");

export async function saveResult(result) {
  const dir = join(RESULTS, result.method);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${result.videoId}.run${result.run}.json`), JSON.stringify(result, null, 1) + "\n");
}

export async function loadResults() {
  const out = [];
  for (const method of await readdir(RESULTS).catch(() => [])) {
    if (method.startsWith(".") || method.endsWith(".md") || method.endsWith(".json")) continue;
    for (const file of await readdir(join(RESULTS, method))) {
      if (file.endsWith(".json")) out.push(JSON.parse(await readFile(join(RESULTS, method, file), "utf8")));
    }
  }
  return out;
}

/** Tidies a model's list: numbers, in order, inside the video, ends filled from the next start. */
export function cleanMoves(list, duration) {
  const rows = (Array.isArray(list) ? list : [])
    .map((m) => ({ start: Number(m?.start), end: Number(m?.end), name: String(m?.name ?? "").trim(), kind: m?.kind }))
    .filter((m) => Number.isFinite(m.start) && m.start >= 0 && m.start < duration && m.name)
    .sort((a, b) => a.start - b.start);
  return rows.map((m, i) => ({
    start: Math.round(m.start),
    end: Math.round(i + 1 < rows.length ? rows[i + 1].start : duration),
    name: m.name,
    kind: ["move", "talk", "rest"].includes(m.kind) ? m.kind : "move",
  }));
}
