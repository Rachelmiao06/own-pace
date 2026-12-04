// summarize.mjs [ids…] — prints each trace as plain lines for reading (open coding): steps, verdicts, cut, ads, notes.
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "docs", "evals", "traces");
const want = process.argv.slice(2);
for (const f of (await readdir(DIR)).filter((f) => f.endsWith(".json")).sort()) {
  const d = JSON.parse(await readFile(join(DIR, f), "utf8"));
  if (want.length && !want.includes(d.tuple.id)) continue;
  const t = d.tuple;
  console.log(`\n=== ${t.id} ${t.profile} · ${t.intent} · ${t.type} · ${t.video}${t.video2 ? "+" + t.video2 : ""} · key ${t.key} · ${t.width}px · ${d.seconds}s · ads ${d.ads.length} · first fail ${d.firstFail}`);
  for (const s of d.steps) {
    const v = s.ok === true ? "ok  " : s.ok === false ? "FAIL" : "look";
    console.log(`  ${s.n}. [${v}] ${s.action}`);
    if (s.ok !== true) console.log(`       expected: ${s.expected}`);
    console.log(`       observed: ${s.error ? "ERROR " + s.error : JSON.stringify(s.observed)?.slice(0, 900)}`);
    if (s.ok === false && s.card) console.log(`       card: ${s.card.text?.slice(0, 300)}`);
  }
  if (d.notes.length) console.log(`  notes: ${d.notes.join(" | ").slice(0, 600)}`);
  if (d.errors.length) console.log(`  errors: ${JSON.stringify(d.errors).slice(0, 600)}`);
  const cons = d.console.map((c) => c.text).filter((x) => /moves:|gemini|chapters:|captions: .*gave|fail|error/i.test(x));
  if (cons.length) console.log(`  trace: ${cons.slice(0, 12).join(" | ").slice(0, 1200)}`);
}
