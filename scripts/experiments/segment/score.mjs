// Scores every saved result and writes results/summary.md.
//   node score.mjs            the summary tables
//   node score.mjs <videoId>  also prints, per method, each true chapter next to the part that covers it
// A cut point counts as right when it is within 10 seconds of a true chapter start (each true start can be
// matched once). Precision = share of the method's cut points that are right; recall = share of true chapter
// starts that were found. The 0:00 start is not counted for either side. "Within 3 s" is the share of true starts
// with a cut 3 seconds away or less; "typical miss" is the median distance of the cuts that counted as right.
// For the 5-minute-chunk method, "seconds" is the slowest single piece (the pieces can be sent at the same time).
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { descriptionChapters } from "./lib/chapters.mjs";
import { RESULTS, loadResults } from "./lib/store.mjs";
import { ROOT, clock, videoInfo } from "./lib/youtube.mjs";
import { videos } from "./videos.mjs";

const WINDOW = 10;

/** One-to-one matching of two lists of times, nearest first, within WINDOW seconds. */
export function match(predicted, truth) {
  const pairs = [];
  for (const p of predicted) for (const t of truth) if (Math.abs(p - t) <= WINDOW) pairs.push({ p, t, gap: Math.abs(p - t) });
  pairs.sort((a, b) => a.gap - b.gap);
  const usedP = new Set();
  const usedT = new Set();
  const kept = [];
  for (const pair of pairs) {
    if (usedP.has(pair.p) || usedT.has(pair.t)) continue;
    usedP.add(pair.p);
    usedT.add(pair.t);
    kept.push(pair);
  }
  return kept;
}

// A "rest" (a get-ready break) counts as the tail of the part before it, the way creators' chapters treat it,
// so the start of a rest is not a cut point.
const cuts = (parts) => parts.filter((part) => part.kind !== "rest").map((part) => part.start).filter((start) => start > 0);
/**
 * The same cut points after a tidy-up the product would do anyway: a part shorter than 20 seconds (rests already
 * folded away) is joined to the part before it.
 */
function tidyCuts(parts, duration) {
  const starts = [0, ...cuts(parts)];
  const kept = [0];
  starts.slice(1).forEach((start, i) => {
    const end = starts[i + 2] ?? duration;
    if (end - start >= 20) kept.push(start);
  });
  return kept.slice(1);
}

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : "–");

async function truthFor(video) {
  const info = await videoInfo(video.id);
  if (video.truth === "chapters") return descriptionChapters(info.description, info.duration);
  try {
    return JSON.parse(await readFile(join(ROOT, "truth", `${video.id}.json`), "utf8")).parts;
  } catch {
    return null;
  }
}

const results = await loadResults();
const methods = [...new Set(results.map((r) => r.method))].sort();
const detail = process.argv[2];
const out = [];
const perMethod = new Map(methods.map((m) => [m, { right: 0, predicted: 0, truth: 0, found: 0, gaps: [], within3: 0, tidyRight: 0, tidyPredicted: 0, parts: 0, truthParts: 0, seconds: [], cost: [], failed: 0, calls: 0, stable: [] }]));

out.push("## Per video", "", "Cells: parts found (truth has N) · precision / recall at ±10 s. Two runs are shown as run 1 | run 2.", "");
out.push(`| Video | Truth | ${methods.join(" | ")} |`, `|---|---|${methods.map(() => "---").join("|")}|`);
for (const video of videos) {
  const truth = await truthFor(video);
  const info = await videoInfo(video.id);
  const truthCuts = truth ? cuts(truth) : [];
  const row = [];
  for (const method of methods) {
    const runs = results.filter((r) => r.method === method && r.videoId === video.id).sort((a, b) => a.run - b.run);
    const total = perMethod.get(method);
    const cells = runs.map((r) => {
      total.calls += 1;
      if (r.seconds) total.seconds.push(r.slowestCallSeconds ?? r.seconds);
      if (r.costUsd != null && r.usage) total.cost.push(r.costUsd);
      if (r.error || r.moves.length === 0) {
        total.failed += 1;
        if (truth) total.truth += truthCuts.length;
        return "failed";
      }
      if (!truth) return `${r.moves.length} parts`;
      const mine = cuts(r.moves);
      const pairs = match(mine, truthCuts);
      const hit = pairs.length;
      total.gaps.push(...pairs.map((pair) => pair.gap));
      total.within3 += pairs.filter((pair) => pair.gap <= 3).length;
      const tidy = tidyCuts(r.moves, info.duration);
      total.tidyRight += match(tidy, truthCuts).length;
      total.tidyPredicted += tidy.length;
      total.parts += mine.length + 1;
      total.truthParts += truthCuts.length + 1;
      total.right += hit;
      total.predicted += mine.length;
      total.found += hit;
      total.truth += truthCuts.length;
      return `${r.moves.length} · ${pct(hit, mine.length)} / ${pct(hit, truthCuts.length)}`;
    });
    if (runs.length === 2 && runs.every((r) => r.moves.length > 0)) {
      const a = cuts(runs[0].moves);
      const b = cuts(runs[1].moves);
      total.stable.push((2 * match(a, b).length) / (a.length + b.length || 1));
    }
    row.push(cells.join(" \\| ") || "not run");
  }
  out.push(`| ${video.id} ${video.kind} | ${truth ? `${truth.length} parts (${video.truth})` : "hand-checked sample"} | ${row.join(" | ")} |`);

  if (detail === video.id && truth) {
    for (const method of methods) {
      for (const r of results.filter((x) => x.method === method && x.videoId === video.id)) {
        console.log(`\n### ${method} run ${r.run}`);
        for (const [i, chapter] of truth.entries()) {
          const end = truth[i + 1]?.start ?? Infinity;
          const inside = r.moves.filter((m) => m.start < end - 5 && m.end > chapter.start + 5);
          console.log(`${clock(chapter.start)} ${chapter.title ?? chapter.name}  ⇐  ${inside.map((m) => `${clock(m.start)} ${m.name}${m.kind === "move" ? "" : ` (${m.kind})`}`).join(" · ") || "nothing"}`);
        }
      }
    }
  }
  if (detail === video.id && !truth) {
    for (const r of results.filter((x) => x.videoId === video.id)) {
      console.log(`\n### ${r.method} run ${r.run}\n${r.moves.map((m) => `${clock(m.start)} ${m.name}${m.kind === "move" ? "" : ` (${m.kind})`}`).join(" · ")}`);
    }
  }
}

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
out.push("", "## Per method (videos with ground truth only for precision and recall)", "");
out.push("| Method | Precision | Recall | After joining parts under 20 s: precision / recall | Parts vs truth | Within 3 s | Typical miss (s) | Failed calls | Same cuts in both runs | Seconds per video | Cost per video |", "|---|---|---|---|---|---|---|---|---|---|---|");
for (const method of methods) {
  const t = perMethod.get(method);
  const seconds = mean(t.seconds);
  const dollars = mean(t.cost);
  out.push(
    `| ${method} | ${pct(t.right, t.predicted)} | ${pct(t.found, t.truth)} | ${pct(t.tidyRight, t.tidyPredicted)} / ${pct(t.tidyRight, t.truth)} | ${t.truthParts ? (t.parts / t.truthParts).toFixed(1) + "×" : "–"} | ${pct(t.within3, t.truth)} | ${t.gaps.length ? [...t.gaps].sort((a, b) => a - b)[Math.floor(t.gaps.length / 2)] : "–"} | ${t.failed} of ${t.calls} | ${t.stable.length ? pct(mean(t.stable), 1) : "one run"} | ${seconds == null ? "–" : seconds < 1 ? "under 1" : seconds.toFixed(0)} | ${dollars == null ? "$0" : `$${dollars.toFixed(4)}`} |`,
  );
}
await writeFile(join(RESULTS, "summary.md"), out.join("\n") + "\n");
if (!detail) console.log(out.join("\n"));
