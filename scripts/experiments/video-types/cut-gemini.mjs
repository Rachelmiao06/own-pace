// Runs the product's own Gemini cut (src/features/moves/gemini-cut.ts) on chosen samples, one video at a time,
// and stops for the day the moment Google says the daily free limit is used up. Nothing is retried in a loop:
// the only repeats are the product's own (at most two more tries for a "busy" or per-minute answer).
//   node cut-gemini.mjs [--again] [--model gemini-3.5-flash-lite] <videoId> [<videoId> ...]
// --model swaps only the model name in the product's request (the product uses GEMINI_MODEL in src/lib/gemini.ts);
// used on 2026-12-03 because Google answered "high demand" (503) for the product's model all morning.
// Videos already cut (or not asked) are skipped. A video whose earlier try failed is tried again only with
// --again, by hand, on a later run; the earlier tries are kept in the file under `earlierTries`.
// Needs GEMINI_API_KEY in .env.local (see .env.example). The key is sent in a header and never printed or saved.
// The thumbnails fallback is switched off here (it needs a browser), so a refused video link counts as a failure.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { key } from "../segment/lib/env.mjs";
import { ROOT, fineChapters, product } from "./lib/product.mjs";
import { readVideo } from "./lib/read.mjs";
import { samples } from "./samples.src.mjs";

const apiKey = key("GEMINI_API_KEY", "GOOGLE_API_KEY");
if (!apiKey) {
  console.error("No GEMINI_API_KEY found in .env.local or the shell. See .env.example.");
  process.exit(2);
}
const p = await product();
const argv = process.argv.slice(2);
const modelAt = argv.indexOf("--model");
const model = modelAt >= 0 ? argv[modelAt + 1] : p.GEMINI_MODEL;
const PRICES = { "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 }, "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 } };
const price = PRICES[model] ?? p.GEMINI_PRICE;
const dir = join(ROOT, "results", "gemini");
mkdirSync(dir, { recursive: true });

let dayLimit = false;
const sent = []; // times of real requests, to stay under the free tier's 15 a minute
let log = [];
const tenth = (ms) => Math.round(ms / 100) / 10;

async function ask(request) {
  if (dayLimit) throw new p.GeminiError("Daily limit reached earlier in this run; not sent.", 0);
  const { url, init } = p.buildGeminiRequest(request);
  if (model !== p.GEMINI_MODEL) init.body = JSON.stringify({ ...JSON.parse(init.body), model });
  const t0 = performance.now();
  sent.push(Date.now());
  const entry = { status: 0, seconds: 0 };
  log.push(entry);
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(request.timeoutMs) });
    entry.status = response.status;
    const body = await response.json().catch(() => null);
    entry.seconds = tenth(performance.now() - t0);
    if (!response.ok) {
      // Google's error text says which limit was hit. It never contains the key (the key travels in a header).
      entry.message = String(body?.error?.message ?? "").replace(/\s+/g, " ").slice(0, 240);
      const daily = /per day|daily|PerDay/i.test(entry.message);
      if (response.status === 429 && daily) {
        dayLimit = true;
        throw new p.GeminiError("Daily limit.", 0); // status 0: the product does not try again
      }
      throw new p.GeminiError(`status ${response.status}`, response.status);
    }
    const reply = p.readGeminiReply(body, true);
    entry.inputTokens = reply.usage.inputTokens;
    entry.outputTokens = reply.usage.outputTokens;
    return reply;
  } catch (error) {
    if (!entry.seconds) entry.seconds = tenth(performance.now() - t0);
    if (error instanceof p.GeminiError) {
      entry.failed = error.message;
      throw error;
    }
    entry.failed = error?.name === "TimeoutError" ? "timed out" : "no answer";
    throw new p.GeminiError("The request could not be sent or read.");
  }
}

/** Waits until `n` more requests fit under 12 a minute. */
async function room(n) {
  for (;;) {
    const recent = sent.filter((t) => Date.now() - t < 60000).length;
    if (recent + n <= 12 || recent === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 1) + "\n");

const again = argv.includes("--again");
// Paid runs: a hard cap on list price, counted across runs in results/gemini-spend.json, and a pause between videos.
const budgetAt = argv.indexOf("--budget");
const budget = budgetAt >= 0 ? Number(argv[budgetAt + 1]) : Infinity;
const pauseAt = argv.indexOf("--pause");
const pauseSeconds = pauseAt >= 0 ? Number(argv[pauseAt + 1]) : 0;
const ledgerFile = join(ROOT, "results", "gemini-spend.json");
const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, "utf8")) : { note: "List price of paid-tier runs (billing on from 2026-12-03 afternoon), from token usage.", totalUsd: 0, runs: [] };
let first = true;
for (const id of argv.filter((a, i) => !a.startsWith("--") && !["--model", "--budget", "--pause"].includes(argv[i - 1]))) {
  const sample = samples.find((s) => s.id === id);
  if (!sample) {
    console.log(id, "is not in samples.src.mjs");
    continue;
  }
  const file = join(dir, `${id}.json`);
  const before = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  const redo = before && argv.includes("--redo") && before.model !== model;
  const earlierTries = before && !redo ? [...(before.earlierTries ?? []), ...(before.outcome.startsWith("failed") || before.outcome.startsWith("stopped") ? [{ ranAt: before.ranAt, outcome: before.outcome, requestLog: before.requestLog }] : [])] : [];
  // --redo: run a video again with this run's model; the earlier result is kept in results/gemini-<its model>/.
  if (before && argv.includes("--redo") && before.model !== model) {
    mkdirSync(join(ROOT, "results", `gemini-${before.model}`), { recursive: true });
    save(join(ROOT, "results", `gemini-${before.model}`, `${id}.json`), before);
  } else if (before && (!(before.outcome.startsWith("failed") || before.outcome.startsWith("stopped")) || !again)) {
    console.log(id, "already tried:", before.outcome);
    continue;
  }
  if (dayLimit) {
    console.log(id, "waiting: daily limit reached");
    continue;
  }
  const v = await readVideo(id);
  const base = { videoId: id, type: sample.type, seconds: v.duration, model, ranAt: new Date().toISOString() };
  if (!(v.duration > 0)) {
    save(file, { ...base, outcome: "not asked: the video has no known length", requests: 0, moves: [] });
    console.log(id, "not asked: no known length");
    continue;
  }
  if (fineChapters(v.chapters, v.duration, p)) {
    save(file, { ...base, outcome: "not asked: the chapters are already about one per move", requests: 0, moves: [] });
    console.log(id, "not asked: fine chapters");
    continue;
  }
  const pieces = p.piecesOf(v.duration).length;
  // About 0.2 cents per minute of video; do not start a video that could cross the cap.
  const estimate = (v.duration / 60) * 0.0025;
  if (Number.isFinite(budget) && ledger.totalUsd + estimate > budget) {
    console.log(id, `waiting: would pass the $${budget} cap (spent $${ledger.totalUsd.toFixed(4)}, this one about $${estimate.toFixed(3)})`);
    continue;
  }
  if (!first && pauseSeconds) await new Promise((resolve) => setTimeout(resolve, pauseSeconds * 1000));
  first = false;
  await room(pieces);
  log = [];
  const t0 = performance.now();
  const cut = await p.cutWithGemini(
    { apiKey, videoId: id, title: v.title, author: v.channel, duration: v.duration, captions: Promise.resolve(v.captions) },
    { ask, frames: async () => [], sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
  );
  const wallSeconds = tenth(performance.now() - t0);
  const usage = { inputTokens: 0, outputTokens: 0 };
  for (const e of log) {
    usage.inputTokens += e.inputTokens ?? 0;
    usage.outputTokens += e.outputTokens ?? 0;
  }
  const listPriceUsd = Math.round(((usage.inputTokens * price.input + usage.outputTokens * price.output) / 1e6) * 10000) / 10000;
  const moves = (cut?.moves ?? []).map((m) => ({ start: Math.round(m.start), end: Math.round(m.end), name: m.name, ...(m.kind ? { kind: m.kind } : {}) }));
  const outcome = cut ? "cut" : dayLimit ? "stopped: daily limit" : "failed: no usable answer";
  save(file, { ...base, outcome, ...(earlierTries.length ? { earlierTries } : {}), pieces, requests: log.length, requestLog: log, wallSeconds, usage, listPriceUsd, parts: moves.length, moves });
  if (Number.isFinite(budget)) {
    ledger.totalUsd = Math.round((ledger.totalUsd + listPriceUsd) * 10000) / 10000;
    ledger.runs.push({ videoId: id, model, ranAt: base.ranAt, requests: log.length, listPriceUsd, outcome });
    writeFileSync(ledgerFile, JSON.stringify(ledger, null, 1) + "\n");
  }
  const bad = log.filter((e) => e.status !== 200).map((e) => `${e.status}:${e.message ?? e.failed ?? ""}`).join(" | ").slice(0, 300);
  console.log(id, sample.type, `${Math.round(v.duration / 60)}m`, outcome, `${moves.length} parts, ${log.length} requests, ${wallSeconds} s, $${listPriceUsd}`, bad);
}
if (dayLimit) console.log("STOPPED: Google says the daily free limit is used up. Run the waiting videos another day.");
