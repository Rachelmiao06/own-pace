// run-all.mjs [ids…] — runs every tuple (or the given ones) one after another with walk.mjs.
// A tuple with key: true is skipped when its trace already exists (each Gemini cut costs money; at most 5).
import { readFile, access } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const { tuples } = JSON.parse(await readFile(join(HERE, "tuples.json"), "utf8"));
const want = process.argv.slice(2);
for (const t of tuples) {
  if (want.length && !want.includes(t.id)) continue;
  const trace = join(HERE, "..", "..", "docs", "evals", "traces", `${t.id}.json`);
  if (t.key && !process.env.FORCE_KEY) { try { await access(trace); console.error(`${t.id}: key tuple already traced, skipped`); continue; } catch {} }
  try { execFileSync("node", [join(HERE, "walk.mjs"), t.id], { stdio: "inherit", timeout: 9 * 60 * 1000 }); } catch (e) { console.error(`${t.id}: walker died`, e.message); }
}
