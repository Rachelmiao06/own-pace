// For the video without chapters that was hand-checked on a sample (truth/<id>.sample.json): how many of the
// sampled true cut points each method found within 10 s and within 3 s, and how many parts it made.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadResults } from "./lib/store.mjs";
import { ROOT } from "./lib/youtube.mjs";

const id = process.argv[2] ?? "OMu6OKF5Z1k";
const { starts } = JSON.parse(await readFile(join(ROOT, "truth", `${id}.sample.json`), "utf8"));
const rows = (await loadResults()).filter((r) => r.videoId === id && r.moves.length).sort((a, b) => a.method.localeCompare(b.method) || a.run - b.run);
console.log(`| Method | Run | Parts | Found within 10 s | Within 3 s |\n|---|---|---|---|---|`);
for (const r of rows) {
  const cuts = r.moves.filter((m) => m.kind !== "rest").map((m) => m.start);
  const near = (limit) => starts.filter((t) => cuts.some((c) => Math.abs(c - t) <= limit)).length;
  console.log(`| ${r.method} | ${r.run} | ${r.moves.length} | ${near(10)} of ${starts.length} | ${near(3)} of ${starts.length} |`);
}
