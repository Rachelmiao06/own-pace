// Prints one video's facts: node probe.mjs <id> ...
import { videoInfo, transcript, clock } from "./lib/youtube.mjs";
import { descriptionChapters } from "./lib/chapters.mjs";
for (const id of process.argv.slice(2)) {
  const info = await videoInfo(id);
  const ch = descriptionChapters(info.description, info.duration);
  const t = await transcript(id);
  console.log(`\n${id} | ${info.author} | ${info.title} | ${clock(info.duration)} | captions ${t.lines.length} (${t.auto === null ? "none" : t.auto ? "auto" : "manual"})`);
  console.log(ch.map((c) => `${clock(c.start)} ${c.title}`).join(" · "));
}
