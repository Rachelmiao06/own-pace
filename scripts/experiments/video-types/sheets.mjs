// Makes one contact sheet per sample from YouTube's own preview thumbnails (nothing is played or downloaded
// from the video): 12 frames spread over the video, enlarged, 4 across. For looking at what is on screen.
// Sheets go to .cache/sheets/ (git-ignored: they are pictures of the creators' videos). Needs ffmpeg.
//   node sheets.mjs [videoId ...]
//   node sheets.mjs [--around <videoId> <fromSeconds> <toSeconds>]   (every frame in a stretch, for hand checks)
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { frames } from "../segment/lib/frames.mjs";
import { CACHE } from "./lib/product.mjs";
import { samples } from "./samples.src.mjs";

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const out = join(CACHE, "sheets");
mkdirSync(out, { recursive: true });

function sheet(name, shots, cols) {
  const tmp = join(CACHE, "tmp-sheet");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  shots.forEach((shot, i) => writeFileSync(join(tmp, `${String(i + 1).padStart(3, "0")}.jpg`), shot.jpeg));
  const rows = Math.ceil(shots.length / cols);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "1", "-i", join(tmp, "%03d.jpg"), "-vf", `scale=320:180,tile=${cols}x${rows}:padding=4`, "-frames:v", "1", "-q:v", "3", join(out, `${name}.jpg`)]);
  return shots.map((s) => clock(s.seconds)).join(" ");
}

const args = process.argv.slice(2);
if (args[0] === "--around") {
  const [, id, from, to] = args;
  const shots = (await frames(id)).filter((f) => f.seconds >= Number(from) && f.seconds <= Number(to));
  console.log(id, sheet(`${id}.${from}-${to}`, shots.slice(0, 48), 6));
} else {
  const index = {};
  for (const sample of args.length ? args.map((id) => ({ id })) : samples) {
    try {
      const all = await frames(sample.id);
      if (all.length < 4) { console.log(sample.id, "no thumbnails"); continue; }
      const picks = [];
      const n = Math.min(12, all.length);
      for (let i = 0; i < n; i += 1) picks.push(all[Math.min(all.length - 1, Math.round((0.06 + (0.9 * i) / (n - 1)) * (all.length - 1)))]);
      index[sample.id] = sheet(sample.id, picks, 4);
      console.log(sample.id, all.length, "frames;", index[sample.id]);
    } catch (error) {
      console.log(sample.id, "failed:", String(error.message).slice(0, 80));
    }
  }
  if (!args.length) writeFileSync(join(out, "index.json"), JSON.stringify(index, null, 1));
}
