// Measures each jump: how long from setting currentTime until the video shows a frame again. Used to
// check "the gap is under 300 ms when the target is buffered". Logged only when the dev flag is set.
import { jumpSettings } from "./content";

export interface JumpMeasure {
  /** Video seconds the jump left from and went to. */
  from: number;
  to: number;
  /** Milliseconds from the seek until "seeked". */
  seekMs: number;
  /** Milliseconds from the seek until the first new frame was shown (equals seekMs when unknown). */
  gapMs: number;
  /** Was the target already in the buffer when the jump started? */
  buffered: boolean;
}

type MeterVideo = Pick<HTMLVideoElement, "currentTime"> & {
  buffered?: TimeRanges;
  requestVideoFrameCallback?: (callback: () => void) => number;
};

const now = (): number => globalThis.performance?.now() ?? Date.now();

/** Is `time` inside one of the video's buffered ranges? */
export function isBuffered(video: MeterVideo, time: number): boolean {
  const ranges = video.buffered;
  if (!ranges) return false;
  for (let i = 0; i < ranges.length; i++) {
    if (time >= ranges.start(i) && time <= ranges.end(i)) return true;
  }
  return false;
}

/** Logs to the console when localStorage has the dev flag ("unrush:debugJumps" = "1"). */
export function logJumpIfDebugging(jump: JumpMeasure): void {
  let on = false;
  try {
    on = globalThis.localStorage?.getItem(jumpSettings.debugKey) === "1";
  } catch {
    // No storage (tests, a sandboxed frame): stay quiet.
  }
  if (!on) return;
  const where = `${jump.from.toFixed(2)} → ${jump.to.toFixed(2)} s`;
  console.info(`[Unrush] jump ${where}: gap ${Math.round(jump.gapMs)} ms (seek ${Math.round(jump.seekMs)} ms, buffered: ${jump.buffered})`);
}

/** One jump being measured. Call landed() on the "seeked" that ends it. */
export function startJumpMeasure(video: MeterVideo, to: number, report: (jump: JumpMeasure) => void) {
  const from = video.currentTime;
  const startedAt = now();
  const buffered = isBuffered(video, to);
  let done = false;
  return {
    landed(): void {
      if (done) return;
      done = true;
      const seekMs = now() - startedAt;
      const finish = (): void => report({ from, to, seekMs, gapMs: Math.max(seekMs, now() - startedAt), buffered });
      if (typeof video.requestVideoFrameCallback === "function") {
        try {
          video.requestVideoFrameCallback(finish);
          return;
        } catch {
          // Fall through to reporting at "seeked".
        }
      }
      finish();
    },
  };
}
