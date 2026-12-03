// Hand-check kit for one video: every storyboard thumbnail with its time written on it, 48 to a sheet
// (8 minutes per sheet at one frame per 10 s), plus the captions with times. All in .cache/kit/<id>/
// (git-ignored: pictures and captions are the creators' work).   node kit.mjs <videoId> ...
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { frames } from "../segment/lib/frames.mjs";
import { CACHE } from "./lib/product.mjs";
import { readVideo } from "./lib/read.mjs";

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
for (const id of process.argv.slice(2)) {
  const dir = join(CACHE, "kit", id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "f"), { recursive: true });
  const shots = await frames(id);
  shots.forEach((shot, i) => writeFileSync(join(dir, "f", `${String(i).padStart(4, "0")}.jpg`), shot.jpeg));
  const per = 48;
  for (let s = 0; s * per < shots.length; s += 1) {
    const part = shots.slice(s * per, (s + 1) * per);
    const list = part.map((shot, k) => `file '${join(dir, "f", `${String(s * per + k).padStart(4, "0")}.jpg`)}'\nduration 1`).join("\n");
    writeFileSync(join(dir, "list.txt"), list + "\n");
    const labels = part.map((shot) => clock(shot.seconds));
    // Each frame gets its own time written in the corner, then 6 x 8 frames are tiled into one sheet.
    part.forEach((shot, k) => {
      const src = join(dir, "f", `${String(s * per + k).padStart(4, "0")}.jpg`);
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", src, "-vf", `scale=320:180,drawtext=fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:text='${labels[k].replace(":", "\\:")}':x=4:y=4:fontsize=28:fontcolor=yellow:box=1:boxcolor=black@0.75`, join(dir, "f", `t${String(k).padStart(2, "0")}.jpg`)]);
    });
    const rows = Math.ceil(part.length / 6);
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "1", "-i", join(dir, "f", "t%02d.jpg"), "-vf", `tile=6x${rows}:padding=3`, "-frames:v", "1", "-q:v", "3", join(dir, `sheet-${String(s + 1).padStart(2, "0")}.jpg`)]);
    for (let k = 0; k < part.length; k += 1) rmSync(join(dir, "f", `t${String(k).padStart(2, "0")}.jpg`));
  }
  const v = await readVideo(id);
  writeFileSync(join(dir, "captions.txt"), v.captions.map((l) => `[${clock(l.start)}] ${l.text}`).join("\n") + "\n");
  writeFileSync(join(dir, "about.txt"), `${v.title}\n${v.channel}\nlength ${clock(v.duration)}\nchapters (${v.chapterSource}): ${v.chapters.map((c) => `${clock(c.start)} ${c.title}`).join(" | ")}\n`);
  console.log(id, `${shots.length} frames, ${Math.ceil(shots.length / per)} sheets, ${v.captions.length} caption lines ->`, dir);
}
