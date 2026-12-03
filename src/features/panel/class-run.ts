// A running class on the card: "Video 1 of 2", and when this video's version ends, the rest with "Next video in
// 0:30: <title>", Skip rest and Stop, then the next video opens. Uses the classes feature through its index.ts.
import type { SessionProgress } from "../../shared/types";
import {
  clearRun,
  itemTitle,
  nextVideoLine,
  saveRun,
  saveVideoInfo,
  upNext,
  type ClassRun,
  type UpNext,
  type VideoInfo,
  type WorkoutClass,
} from "../classes";

export interface ClassRunner {
  /** "Video 1 of 2 · Next: Hips" while the class runs (with the seconds left while resting); undefined after Stop. */
  progress(): SessionProgress | undefined;
  /** "Next video in 0:24: Hips" while resting; undefined otherwise. */
  restLine(): string | undefined;
  /** The version ended: rest, then open the next video (or end the class after the last one). */
  finished(): void;
  /** The version is playing again (Again or an edit after the end): any rest is called off. */
  resumed(): void;
  skipRest(): void;
  stop(): void;
  destroy(): void;
}

export interface ClassRunArgs {
  cls: WorkoutClass;
  run: ClassRun;
  /** Called when the progress or the rest changed, so the card redraws. */
  onChange(): void;
  /** Opens the next video's address. */
  open(url: string): void;
  /** Called after Stop, so the class fragment can leave the address. */
  onStop(): void;
  /** Called after the last video's version ended (the run is cleared). */
  onClassDone(): void;
  now?: () => number;
}

const quietly = (promise: Promise<unknown>): void => {
  promise.catch(() => {});
};

export function createClassRunner(args: ClassRunArgs): ClassRunner {
  const { cls, run } = args;
  const now = args.now ?? Date.now;
  const next: UpNext | null = upNext(cls, run);
  let restUntil: number | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  let going = false;

  // The class stays the playing one, so a reload of this page picks it up again.
  quietly(saveRun(run));

  const secondsLeft = (): number => (restUntil === null ? 0 : Math.max(0, (restUntil - now()) / 1000));

  function clearTimer(): void {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  }

  function go(): void {
    if (!next || going) return;
    going = true;
    clearTimer();
    // Saved first, in case YouTube drops the fragment while it opens the next video.
    saveRun(next.run)
      .catch(() => {})
      .finally(() => args.open(next.url));
  }

  return {
    progress() {
      if (stopped) return undefined;
      return {
        sessionId: cls.id,
        sessionName: cls.name,
        position: run.index,
        total: cls.items.length,
        nextTitle: next ? itemTitle(next.item) : undefined,
        restLeft: restUntil === null ? undefined : Math.ceil(secondsLeft() - 1e-9),
      };
    },
    restLine() {
      return next && restUntil !== null && !stopped ? nextVideoLine(secondsLeft(), next.item) : undefined;
    },
    finished() {
      if (stopped || restUntil !== null || going) return;
      if (!next) {
        stopped = true;
        quietly(clearRun());
        args.onClassDone();
        return;
      }
      if (next.restSeconds <= 0) {
        go();
        return;
      }
      restUntil = now() + next.restSeconds * 1000;
      timer = setInterval(() => {
        if (secondsLeft() <= 0) go();
        args.onChange();
      }, 250);
      args.onChange();
    },
    resumed() {
      if (restUntil === null || going) return;
      restUntil = null;
      clearTimer();
      args.onChange();
    },
    skipRest() {
      if (restUntil !== null) go();
    },
    stop() {
      stopped = true;
      restUntil = null;
      clearTimer();
      quietly(clearRun());
      args.onStop();
      args.onChange();
    },
    destroy() {
      clearTimer();
    },
  };
}

/** Fills in the class item's title, creator and length from the open page, so lists show them. */
export function fillClassInfo(cls: WorkoutClass, videoId: string, info: VideoInfo): void {
  quietly(saveVideoInfo(cls.id, videoId, info));
}
