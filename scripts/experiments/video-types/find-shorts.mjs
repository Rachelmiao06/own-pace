// Helper: Shorts ids for a search (search results list Shorts in their own shape). node find-shorts.mjs "query"
import { readVideo } from "./lib/read.mjs";
const WEB = { clientName: "WEB", clientVersion: "2.20261202.00.00", hl: "en" };
for (const query of process.argv.slice(2)) {
  const r = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ context: { client: WEB }, query }) });
  const ids = new Set();
  const walk = (n) => { if (!n || typeof n !== "object") return; const id = n.reelWatchEndpoint?.videoId; if (id) ids.add(id); for (const v of Object.values(n)) walk(v); };
  walk(await r.json());
  console.log(`\n## ${query}`);
  for (const id of [...ids].slice(0, 6)) {
    const v = await readVideo(id);
    console.log(id, `${v.duration}s`, `ch=${v.chapterSource}:${v.chapters.length}`, `caps=${v.captionRoute}:${v.captions.length}`, "|", v.channel, "|", v.title.slice(0, 60));
  }
}
