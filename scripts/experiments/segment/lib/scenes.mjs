// Cut-point candidates from visual change alone: each storyboard frame is shrunk to 16x9 grey pixels and
// compared with the one before. A big jump after a quiet stretch is a candidate cut. No model involved.
import { execFileSync } from "node:child_process";
import { frames } from "./frames.mjs";

function tiny(jpeg) {
  return execFileSync("ffmpeg", ["-loglevel", "error", "-i", "pipe:0", "-vf", "scale=16:9,format=gray", "-f", "rawvideo", "pipe:1"], { input: jpeg });
}

/** [{ seconds, change }] per frame, change = mean absolute pixel difference from the frame before (0-255). */
export async function changes(id) {
  const shots = await frames(id);
  const small = shots.map((shot) => tiny(shot.jpeg));
  return shots.map((shot, i) => {
    if (i === 0) return { seconds: shot.seconds, change: 0 };
    let sum = 0;
    for (let p = 0; p < small[i].length; p += 1) sum += Math.abs(small[i][p] - small[i - 1][p]);
    return { seconds: shot.seconds, change: sum / small[i].length };
  });
}

/** Times (seconds) where the picture changes clearly more than usual, at least `minGap` seconds apart. */
export async function candidateCuts(id, { minGap = 20 } = {}) {
  const series = await changes(id);
  const sorted = series.map((s) => s.change).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const spread = sorted.map((c) => Math.abs(c - median)).sort((a, b) => a - b)[Math.floor(sorted.length / 2)];
  const threshold = median + 2 * Math.max(spread, 0.5);
  const cuts = [];
  for (const point of series) {
    if (point.change < threshold) continue;
    const last = cuts[cuts.length - 1];
    if (last && point.seconds - last.seconds < minGap) {
      if (point.change > last.change) cuts[cuts.length - 1] = point;
      continue;
    }
    cuts.push(point);
  }
  return cuts.map((c) => c.seconds);
}
