// Helper: streams that are live right now (search filter "Live"). node find-live.mjs "query"
import { readVideo } from "./lib/read.mjs";
const WEB = { clientName: "WEB", clientVersion: "2.20261202.00.00", hl: "en" };
for (const query of process.argv.slice(2)) {
  const r = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ context: { client: WEB }, query, params: "EgJAAQ==" }) });
  const ids = new Set();
  const walk = (n) => { if (!n || typeof n !== "object") return; if (n.videoRenderer?.videoId) ids.add(n.videoRenderer.videoId); for (const v of Object.values(n)) walk(v); };
  walk(await r.json());
  for (const id of [...ids].slice(0, 5)) {
    const v = await readVideo(id);
    console.log(id, `${v.duration}s live=${v.isLive} liveContent=${v.isLiveContent} upcoming=${v.isUpcoming}`, `ch=${v.chapters.length} caps=${v.captions.length}`, "|", v.channel, "|", v.title.slice(0, 60));
  }
}
