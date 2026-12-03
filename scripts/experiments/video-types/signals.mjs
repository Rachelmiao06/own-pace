// Reads every sample with the extension's own readers and writes results/signals.json:
// length, captions (route, language, how much talking), chapters (who made them, how fine), special flags.
//   node signals.mjs [videoId ...]
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, fineChapters, product } from "./lib/product.mjs";
import { readVideo } from "./lib/read.mjs";
import { speech } from "./lib/speech.mjs";
import { samples } from "./samples.src.mjs";

const p = await product();
const ENGLISH = new Set("the and to of a in your you is it that on for with as this we are be at from back into up down then now right left take here just let breath hands feet out one going".split(" "));
const TIME_LINE = /(?:^|\s)(?:\d{1,2}:)?\d{1,2}:[0-5]\d(?:\s|$)/;

/** Share of caption words that are very common English words: about 0.4 for English, near 0 for other languages. */
function englishShare(captions) {
  let all = 0, english = 0;
  for (const line of captions) for (const word of line.text.toLowerCase().split(/[^\p{L}']+/u)) {
    if (!word) continue;
    all += 1;
    if (ENGLISH.has(word)) english += 1;
  }
  return all ? Math.round((english / all) * 100) / 100 : 0;
}

async function status(url) {
  try { return (await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000) })).status; } catch { return 0; }
}

const band = (s) => (s === 0 ? "unknown" : s <= 60 ? "under 1 min" : s < 600 ? "under 10 min" : s < 1800 ? "10-30 min" : s <= 3600 ? "30-60 min" : "over 60 min");
const only = process.argv.slice(2);
const file = join(ROOT, "results", "signals.json");
mkdirSync(join(ROOT, "results"), { recursive: true });
const out = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};

for (const sample of samples) {
  if (only.length && !only.includes(sample.id)) continue;
  const v = await readVideo(sample.id);
  const s = speech(v.captions, v.duration);
  const avg = v.chapters.length ? Math.round(v.duration / v.chapters.length) : 0;
  // A Short answers on /shorts/<id>; an ordinary video is redirected to /watch.
  const shortsStatus = await status(`https://www.youtube.com/shorts/${sample.id}`);
  // oEmbed answers 401 when the creator switched embedding off.
  const oembed = await status(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${sample.id}`)}`);
  const share = englishShare(v.captions);
  out[sample.id] = {
    title: v.title, channel: v.channel, seconds: v.duration, length: band(v.duration),
    captions: {
      route: v.captionRoute, lines: v.captions.length,
      englishTrack: v.pickedTrack ? (v.pickedTrack.auto ? "auto" : "written") : "none",
      trackLanguages: v.tracks.length, firstTracks: v.tracks.slice(0, 4).map((t) => t.lang + (t.auto ? " (auto)" : "")),
      englishWordShare: share, looksEnglish: v.captions.length ? share >= 0.15 : null,
      wordsPerMinute: s.wordsPerMinute, musicLineShare: s.musicLineShare, quietMinuteShare: s.quietShare,
    },
    chapters: {
      source: v.chapterSource, count: v.chapters.length, averageSeconds: avg,
      fineEnough: fineChapters(v.chapters, v.duration, p),
      descriptionTimestampLines: v.description.split(/\r?\n/).filter((line) => TIME_LINE.test(line)).length,
      descriptionChaptersAccepted: v.descriptionChapters,
    },
    special: {
      short: shortsStatus === 200, liveNow: v.isLive, liveReplay: v.isLiveContent && !v.isLive, upcoming: v.isUpcoming,
      embeddingAllowed: oembed === 200 ? true : oembed === 401 ? false : null,
      playable: v.playabilityAndroid, storyboard: Boolean(v.storyboardSpec),
    },
  };
  const o = out[sample.id];
  console.log(sample.id, sample.type.padEnd(20), o.length.padEnd(12), `caps ${o.captions.route}:${o.captions.lines} en=${o.captions.englishWordShare} wpm=${o.captions.wordsPerMinute} music=${o.captions.musicLineShare}`, `| ch ${o.chapters.source}:${o.chapters.count} avg ${avg}s ts-lines ${o.chapters.descriptionTimestampLines}`, `| short=${o.special.short} live=${o.special.liveNow}/${o.special.liveReplay} embed=${o.special.embeddingAllowed} ${o.special.playable}`, "|", v.channel.slice(0, 22));
}
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
