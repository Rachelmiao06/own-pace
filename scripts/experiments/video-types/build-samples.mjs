// Joins everything measured about each sample into docs/video-types/samples.json:
// samples.src.mjs (type), results/signals.json (read by the extension's own readers), looked.json (what is on
// screen, from storyboard thumbnails), results/nokey and results/gemini (the two cuts), notes.mjs (written notes).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/product.mjs";
import { notes } from "./notes.mjs";
import { samples, types } from "./samples.src.mjs";

const read = (f) => JSON.parse(readFileSync(join(ROOT, f), "utf8"));
const signals = read("results/signals.json");
const looked = read("looked.json");
const scores = existsSync(join(ROOT, "results/scores.json")) ? read("results/scores.json") : [];

function guide(s) {
  const c = s.captions;
  if (c.lines === 0) return "no captions (usually no speech)";
  if (c.wordsPerMinute < 15) return "almost no speech";
  if (c.wordsPerMinute < 60 || c.quietMinuteShare > 0.25) return "talks now and then";
  return "talks throughout";
}
function sound(s) {
  const c = s.captions;
  if (c.lines === 0) return "music or silence (no captions to tell)";
  if (c.musicLineShare >= 0.3) return "music with a little voice";
  if (c.musicLineShare >= 0.1) return "voice over music";
  return "mostly voice";
}
function language(s) {
  const c = s.captions;
  if (c.lines === 0) return "unknown (no captions)";
  if (c.looksEnglish === false) return `not English (${c.firstTracks[0] ?? "?"})`;
  return c.englishTrack === "written" ? "English, written captions" : "English, auto-captions only";
}
function structure(s) {
  const ch = s.chapters;
  if (ch.source === "none") return ch.descriptionTimestampLines ? `none usable (${ch.descriptionTimestampLines} timestamp lines in the description were not accepted)` : "none";
  const who = { creator: "creator chapters", "youtube-auto": "YouTube's automatic chapters", description: "description timestamps" }[ch.source];
  return `${who}: ${ch.count}, about ${ch.averageSeconds} s each (${ch.fineEnough ? "about one per move" : "coarse"})`;
}

const out = samples.map((sample) => {
  const s = signals[sample.id];
  const l = looked[sample.id] ?? null;
  const n = existsSync(join(ROOT, "results/nokey", `${sample.id}.json`)) ? read(`results/nokey/${sample.id}.json`) : null;
  const g = existsSync(join(ROOT, "results/gemini", `${sample.id}.json`)) ? read(`results/gemini/${sample.id}.json`) : null;
  const sc = scores.find((x) => x.videoId === sample.id) ?? null;
  const special = [];
  if (s.special.short) special.push("Short");
  if (s.special.liveNow) special.push("live now");
  if (s.special.liveReplay) special.push("live replay");
  if (s.special.upcoming) special.push("premiere not started");
  if (s.special.embeddingAllowed === false) special.push("embedding off");
  if (!s.special.storyboard) special.push("no preview thumbnails");
  if (l?.camera === "several angles") special.push("several camera angles");
  if ((l?.people ?? 1) > 1) special.push(`${l.people} people on screen`);
  return {
    id: sample.id,
    url: `https://www.youtube.com/watch?v=${sample.id}`,
    title: s.title,
    channel: s.channel,
    seconds: s.seconds,
    length: s.length,
    type: sample.type,
    typeName: types.find((t) => t.key === sample.type).name,
    exercise: sample.exercise,
    signals: {
      guide: guide(s),
      sound: sound(s),
      onScreen: l ? { moveNames: l.moveNames, timer: l.timer, nextPreview: l.nextPreview, repCounter: l.repCounter, people: l.people, camera: l.camera } : "no thumbnails to look at",
      structure: structure(s),
      language: language(s),
      special,
      measured: { captions: s.captions, chapters: s.chapters, flags: s.special },
    },
    noKeyCut: n ? { source: n.source, parts: n.parts, averagePartSeconds: n.averagePartSeconds, longestPartSeconds: n.longestPartSeconds, why: n.why } : null,
    geminiCut: !g && s.chapters.fineEnough ? { outcome: "not asked: the chapters are already about one per move (the product's rule; not sent)" } : g ? {
      ...(g.requests ? { model: g.model } : {}), outcome: g.outcome, parts: g.parts ?? 0, requests: g.requests, secondsToReady: g.wallSeconds ?? null, listPriceUsd: g.listPriceUsd ?? 0, ranAt: g.ranAt } : { outcome: "waiting: not run yet" },
    handCheck: sc ? { truth: sc.truth, ...Object.fromEntries(Object.entries(sc.rows).map(([k, r]) => [k, { parts: r.parts, real: r.realParts, found: `${r.found}/${r.realStarts}`, within3s: r.within3, onTarget: `${r.onTarget}/${r.cuts}`, medianSecondsOff: r.medianSecondsOff, named: `${r.named}/${r.parts}` }])) } : null,
    lookedNote: l?.note ?? null,
    notes: notes[sample.id] ?? "",
  };
});
writeFileSync(join(ROOT, "../../../docs/video-types/samples.json"), JSON.stringify({
  about: "Public YouTube follow-along videos used to define video types for Own Pace (issue #60). Measured 2026-12-03 by scripts/experiments/video-types/. 'signals.measured' is read by the extension's own readers; 'onScreen' was judged from YouTube's preview thumbnails (12 frames per video); 'guide', 'sound' and 'language' are worked out from the captions and are rough.",
  types,
  samples: out,
}, null, 1) + "\n");
console.log(out.length, "samples written");
