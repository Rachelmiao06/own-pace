// Runs the real extension's cut on each video and saves what it remembers (ownPace.cut.<id>) once Gemini's cut lands.
//   node scripts/demo/cut-test.mjs <outDir> <videoId>...
import * as L from "./lib.mjs";
import { writeFile, mkdir } from "node:fs/promises";
const [out, ...ids] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const t0 = await L.newTab("about:blank");
const p = await L.attach((x) => x.id === t0.id);
await p.send("Page.enable");
let pop = null;
for (const id of ids) {
  await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${id}` }); await L.sleep(7000);
  if (!pop) { const extId = await p.xev("chrome.runtime.id"); const pt = await L.newTab(`chrome-extension://${extId}/popup.html`); await L.sleep(1500); pop = await L.attach((x) => x.id === pt.id); }
  const open = () => pop.ev(`chrome.tabs.query({}).then(ts => Promise.allSettled(ts.map(t => chrome.tabs.sendMessage(t.id, { type: "unrush:popup", open: true })))).then(r => r.map(x => x.value ?? null).find(Boolean))`);
  await open().catch(() => {});
  const start = Date.now(); let last = "", cut = null;
  while (Date.now() - start < 300000) {
    await L.sleep(4000);
    const s = await p.store(`ownPace.cut.${id}`).catch(() => ({}));
    cut = s[`ownPace.cut.${id}`];
    const src = cut ? `${cut.source}:${cut.moves.length}` : "none";
    const c = await p.card().catch(() => null);
    const tag = `${src} ${c?.status ?? ""}`;
    if (tag !== last) { console.log(id, Math.round((Date.now() - start) / 1000) + "s", tag); last = tag; }
    if (cut && /gemini|ai/i.test(cut.source)) break;
  }
  await writeFile(`${out}/${id}.json`, JSON.stringify(cut ?? null, null, 1));
}
p.close(); pop?.close(); process.exit(0);
