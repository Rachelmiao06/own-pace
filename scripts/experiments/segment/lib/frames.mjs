// Cuts YouTube's storyboard sheets (the hover-preview thumbnails) into single small frames with their times.
// Needs ffmpeg on the PATH. Nothing is played or downloaded from the video itself.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE, storyboard, storyboardSheet, videoInfo } from "./youtube.mjs";

/** [{ seconds, jpeg (Buffer) }] for the whole video, one frame per storyboard interval (usually 10 s). */
export async function frames(id, { everySeconds = 0 } = {}) {
  const info = await videoInfo(id);
  const board = storyboard(info);
  if (!board) return [];
  const dir = join(CACHE, id, "frames");
  mkdirSync(dir, { recursive: true });
  const perSheet = board.cols * board.rows;
  // A storyboard interval of 0 means "spread evenly over the video".
  const interval = board.intervalMs > 0 ? board.intervalMs / 1000 : info.duration / board.count;
  const out = [];
  for (let n = 0; n < board.urls.length; n += 1) {
    const inSheet = Math.min(perSheet, board.count - n * perSheet);
    const first = join(dir, `${n}-01.jpg`);
    if (!existsSync(first)) {
      const sheet = join(dir, `sheet-${n}.jpg`);
      writeFileSync(sheet, await storyboardSheet(id, board.urls[n], n));
      const rows = Math.ceil(inSheet / board.cols);
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", sheet, "-vf", `untile=${board.cols}x${rows}`, "-q:v", "4", join(dir, `${n}-%02d.jpg`)]);
    }
    for (let k = 0; k < inSheet; k += 1) {
      const seconds = (n * perSheet + k) * interval;
      out.push({ seconds, jpeg: readFileSync(join(dir, `${n}-${String(k + 1).padStart(2, "0")}.jpg`)) });
    }
  }
  if (everySeconds <= interval) return out;
  const step = Math.round(everySeconds / interval);
  return out.filter((_, i) => i % step === 0);
}
