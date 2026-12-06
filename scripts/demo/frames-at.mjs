// Screenshots the YouTube player at given seconds: node frames-at.mjs <outDir> <videoId> <sec>...
import * as L from "./lib.mjs";
import { writeFile, mkdir } from "node:fs/promises";
const [out, id, ...secs] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const t = await L.newTab(`https://www.youtube.com/watch?v=${id}`); await L.sleep(7000);
const p = await L.attach((x) => x.id === t.id);
await p.send("Page.enable");
for (const s of secs) {
  await p.ev(`(() => { const v = document.querySelector("#movie_player video"); v.pause(); v.currentTime = ${s}; })()`); await L.sleep(1800);
  const r = await p.send("Page.captureScreenshot", { format: "jpeg", quality: 70, clip: { x: 0, y: 56, width: 1000, height: 580, scale: 0.6 } });
  await writeFile(`${out}/${id}-${s}.jpg`, Buffer.from(r.result.data, "base64"));
}
await L.closeTab(t.id); process.exit(0);
