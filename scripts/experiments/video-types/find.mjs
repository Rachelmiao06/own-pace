// Helper for picking samples: searches YouTube and prints, per result, what the extension's readers see.
//   node find.mjs [--min 5] [--max 200] "query" ...
import { search } from "../segment/lib/youtube.mjs";
import { readVideo } from "./lib/read.mjs";
import { speech } from "./lib/speech.mjs";

const argv = process.argv.slice(2);
const opt = { min: 3, max: 240, top: 10 };
while (argv[0]?.startsWith("--")) opt[argv.shift().slice(2)] = Number(argv.shift());
for (const query of argv) {
  console.log(`\n## ${query}`);
  let hits = [];
  try { hits = await search(query); } catch (e) { console.log("search failed", e.message); continue; }
  let shown = 0;
  for (const hit of hits) {
    if (shown >= opt.top) break;
    if (hit.seconds < opt.min * 60 || hit.seconds > opt.max * 60) continue;
    const v = await readVideo(hit.id);
    if (!v.found) { console.log(hit.id, "not readable"); continue; }
    const s = speech(v.captions, v.duration);
    shown += 1;
    console.log(`${v.id} ${Math.round(v.duration / 60)}m ch=${v.chapterSource}:${v.chapters.length} caps=${v.captionRoute}:${v.captions.length} wpm=${s.wordsPerMinute} music=${s.musicLineShare} quiet=${s.quietShare} tr=${v.tracks.slice(0, 3).map((t) => t.lang + (t.auto ? "*" : "")).join(",")}${v.isLiveContent ? " LIVE" : ""} | ${v.channel} | ${v.title.slice(0, 70)}`);
  }
}
