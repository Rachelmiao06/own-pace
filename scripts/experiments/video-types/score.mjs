// Scores each cut against the ground truth, the way docs/experiments/segmentation.md and the QA run did.
// Truth: truth/<id>.json (hand labels) or, where the creator typed one chapter per move, the creator's chapters.
// Methods: "nokey" (as the product does it), "nokey-hidden" (the same with the chapters hidden, so it shows what
// the captions alone give), "gemini" (results/gemini, when it ran).
// "found" = real starts with a cut within 10 s ("within 3 s" the same at 3 s); a cut inside the rest just before a
// start also counts. "on target" = the method's cuts within 10 s of a real start. "names" = the method's parts whose
// name shares a word with the real part at that time (strict; a reader would accept more).
//   node score.mjs [-v videoId]      writes results/scores.json
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, noKeyCut, product } from "./lib/product.mjs";
import { readVideo } from "./lib/read.mjs";
import { samples } from "./samples.src.mjs";

// Videos whose creator chapters are one per move: those chapters are the truth.
const CREATOR_TRUTH = ["ZKG3fSS3688", "vqD4rgKDMDc", "dcKwz_C8pkg", "Y346900i9qE", "f3EiRou9p3o", "laFWlJllfn8"];
const p = await product();
const verbose = process.argv[2] === "-v" ? process.argv[3] : null;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const STOP = new Set("pose the and with your left right side talk leg legs body full exercise standing seated stretch".split(" "));
const words = (n) => String(n).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, "").slice(0, 5));

async function truthFor(id) {
  const file = join(ROOT, "truth", `${id}.json`);
  if (existsSync(file)) {
    const t = JSON.parse(readFileSync(file, "utf8"));
    return { source: "hand", parts: t.parts.map((x) => ({ start: x.start, name: x.name, kind: x.kind ?? (/^intro talk$/i.test(x.name) ? "talk" : "move") })) };
  }
  if (CREATOR_TRUTH.includes(id)) {
    const v = await readVideo(id);
    return { source: "creator chapters", parts: v.chapters.map((c) => ({ start: Math.round(c.start), name: c.title, kind: "move" })) };
  }
  return null;
}

function score(truth, moves, duration) {
  // Real starts: every part after the first that is not a rest; each remembers the rest just before it.
  const real = [];
  truth.forEach((t, i) => {
    if (i === 0 || t.kind === "rest") return;
    const prev = truth[i - 1];
    real.push({ start: t.start, from: prev.kind === "rest" ? prev.start : t.start, name: t.name });
  });
  const cuts = moves.slice(1).map((m) => m.start);
  const dist = (c, r) => (c >= r.from - 10 && c <= r.start + 10 ? 0 : Math.min(Math.abs(c - r.start), Math.abs(c - r.from)));
  const offsets = [];
  let found = 0, within3 = 0;
  for (const r of real) {
    const best = cuts.reduce((b, c) => (Math.abs(c - r.start) < Math.abs(b - r.start) ? c : b), Infinity);
    const near = cuts.filter((c) => dist(c, r) === 0 || Math.abs(c - r.start) <= 10);
    if (near.length) {
      found += 1;
      const c = near.reduce((b, x) => (Math.abs(x - r.start) < Math.abs(b - r.start) ? x : b));
      offsets.push(c - r.start);
      if (Math.abs(c - r.start) <= 3) within3 += 1;
    } else if (Number.isFinite(best) && Math.abs(best - r.start) <= 3) within3 += 1;
  }
  const onTarget = cuts.filter((c) => real.some((r) => dist(c, r) === 0 || Math.abs(c - r.start) <= 10)).length;
  let named = 0;
  const lines = [];
  for (const m of moves) {
    const here = truth.filter((t, i) => {
      const end = i + 1 < truth.length ? truth[i + 1].start : duration;
      return Math.abs(t.start - m.start) <= 12 || (t.start <= m.start + 8 && end > m.start + 8);
    });
    const mw = words(m.name);
    const ok = here.some((t) => words(t.name).some((w) => mw.includes(w)) || (t.kind === "talk" && m.kind === "talk"));
    if (ok) named += 1;
    lines.push(`${ok ? "✓" : "✗"} ${clock(m.start)} ${m.name}${m.kind === "talk" ? " [talk]" : ""}   ← ${here.map((t) => `${clock(t.start)} ${t.name}`).join(" / ").slice(0, 90)}`);
  }
  const abs = offsets.map(Math.abs).sort((a, b) => a - b);
  const median = abs.length ? abs[Math.floor(abs.length / 2)] : null;
  const meanSigned = offsets.length ? Math.round((offsets.reduce((a, b) => a + b, 0) / offsets.length) * 10) / 10 : null;
  return { parts: moves.length, realParts: truth.filter((t) => t.kind !== "rest").length, realStarts: real.length, found, within3, cuts: cuts.length, onTarget, medianSecondsOff: median, meanSecondsLate: meanSigned, named, lines };
}

const out = [];
for (const sample of samples) {
  const truth = await truthFor(sample.id);
  if (!truth) continue;
  const v = await readVideo(sample.id);
  const rows = {};
  const nokeyFile = join(ROOT, "results", "nokey", `${sample.id}.json`);
  if (existsSync(nokeyFile)) {
    const r = JSON.parse(readFileSync(nokeyFile, "utf8"));
    rows.nokey = { source: r.source, ...score(truth.parts, r.moves, v.duration) };
  }
  if (v.chapters.length) {
    const hidden = noKeyCut(p, { ...v, chapters: [] });
    rows["nokey-hidden"] = { source: hidden.source, ...score(truth.parts, hidden.moves.map((m) => ({ ...m, start: Math.round(m.start) })), v.duration) };
  }
  const gFile = join(ROOT, "results", "gemini", `${sample.id}.json`);
  if (existsSync(gFile)) {
    const g = JSON.parse(readFileSync(gFile, "utf8"));
    if (g.outcome === "cut") rows.gemini = { source: "gemini", ...score(truth.parts, g.moves, v.duration) };
  }
  const g35 = join(ROOT, "results", "gemini-gemini-3.5-flash-lite", `${sample.id}.json`);
  if (existsSync(g35)) {
    const g = JSON.parse(readFileSync(g35, "utf8"));
    if (g.outcome === "cut") rows["gemini-3.5"] = { source: "gemini", ...score(truth.parts, g.moves, v.duration) };
  }
  out.push({ videoId: sample.id, type: sample.type, truth: truth.source, rows });
  for (const [method, r] of Object.entries(rows)) {
    console.log(sample.id, sample.type.padEnd(20), truth.source.padEnd(16), method.padEnd(12), r.source.padEnd(9), `parts ${r.parts} (real ${r.realParts})`.padEnd(20), `found ${r.found}/${r.realStarts}`.padEnd(13), `3s ${r.within3}`.padEnd(6), `on-target ${r.onTarget}/${r.cuts}`.padEnd(16), `median ${r.medianSecondsOff ?? "-"}s late ${r.meanSecondsLate ?? "-"}s`.padEnd(24), `names ${r.named}/${r.parts}`);
    if (verbose === sample.id) console.log(r.lines.join("\n"));
  }
}
writeFileSync(join(ROOT, "results", "scores.json"), JSON.stringify(out.map((o) => ({ ...o, rows: Object.fromEntries(Object.entries(o.rows).map(([k, r]) => [k, { ...r, lines: undefined }])) })), null, 1) + "\n");
