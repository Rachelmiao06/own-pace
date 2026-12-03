// Playing a class: which video is open, which comes next, and picking the class back up after YouTube navigates.
// Pure except `resumeRun`, which reads saved classes through a function passed in.

import { classSettings, classText } from "./content";
import { classWatchUrl, readClassFragment, watchVideoId } from "./links";
import type { ClassItem, ClassRun, WorkoutClass } from "./types";

/** The run that starts a class at its first video, or null for an empty class. */
export const startRun = (cls: WorkoutClass): ClassRun | null =>
  cls.items.length > 0 ? { classId: cls.id, index: 0 } : null;

const fits = (cls: WorkoutClass, run: ClassRun): boolean =>
  run.classId === cls.id && Number.isInteger(run.index) && run.index >= 0 && run.index < cls.items.length;

/** The open video, or null when the run does not belong to this class or is past its end. */
export const currentItem = (cls: WorkoutClass, run: ClassRun): ClassItem | null =>
  fits(cls, run) ? cls.items[run.index] : null;

/** The run one video on, or null when this is the last video. */
export const nextItem = (cls: WorkoutClass, run: ClassRun): ClassRun | null =>
  fits(cls, run) && run.index + 1 < cls.items.length ? { classId: cls.id, index: run.index + 1 } : null;

/** The run one video back, or null at the first video. */
export const previousItem = (cls: WorkoutClass, run: ClassRun): ClassRun | null =>
  fits(cls, run) && run.index > 0 ? { classId: cls.id, index: run.index - 1 } : null;

/** True on the last video of the class (and for a run that does not fit the class, so nothing tries to go on). */
export const isLastItem = (cls: WorkoutClass, run: ClassRun): boolean => nextItem(cls, run) === null;

/** Watch address of the video this run points at, with the class kept in the fragment. Null if it does not fit. */
export function runUrl(cls: WorkoutClass, run: ClassRun): string | null {
  const item = currentItem(cls, run);
  return item ? classWatchUrl(item.videoId, run) : null;
}

/** "0:30", "1:05": minutes and seconds, rounded up so a countdown shows 0:00 only when it is over. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds - 1e-9));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** What the card needs when one video's version ends: the next run, its address, the rest and the line to show. */
export interface UpNext {
  run: ClassRun;
  url: string;
  item: ClassItem;
  restSeconds: number;
  /** "Next video in 0:30: <title>" for the full rest; call `nextVideoLine` again as the rest counts down. */
  line: string;
}

/** A title to show for an item: its title, or its video id when the title is not known yet. */
export const itemTitle = (item: ClassItem): string => (item.title.trim() !== "" ? item.title : item.videoId);

/** "Next video in <clock>: <title>". */
export const nextVideoLine = (secondsLeft: number, item: ClassItem): string =>
  classText.nextVideo(formatClock(secondsLeft), itemTitle(item));

/** What comes after the open video, or null when the class is over. */
export function upNext(cls: WorkoutClass, run: ClassRun): UpNext | null {
  const next = nextItem(cls, run);
  if (!next) return null;
  const item = cls.items[next.index];
  return {
    run: next,
    url: classWatchUrl(item.videoId, next),
    item,
    restSeconds: cls.restSeconds,
    line: nextVideoLine(cls.restSeconds, item),
  };
}

/** A resumed run with its class. `from` says where it was found. */
export interface Resumed {
  cls: WorkoutClass;
  run: ClassRun;
  from: "address" | "saved";
}

/**
 * Picks a class back up on a YouTube page: first from the address fragment (`#unrush-class=<id>&i=<n>`), then from
 * the run saved with `saveRun` (in case YouTube dropped the fragment while navigating). Either one is used only when
 * the class still exists, the place is inside it, and the video at that place is the one open in `where`. Null
 * otherwise, for example when the user wandered off to another video.
 */
export async function resumeRun(
  where: string | { href: string },
  loadClass: (id: string) => Promise<WorkoutClass | null>,
  savedRun: ClassRun | null = null,
): Promise<Resumed | null> {
  const openVideo = watchVideoId(where);
  if (!openVideo) return null;
  const tries: [ClassRun | null, Resumed["from"]][] = [
    [readClassFragment(where), "address"],
    [savedRun, "saved"],
  ];
  for (const [run, from] of tries) {
    if (!run) continue;
    const cls = await loadClass(run.classId);
    if (cls && currentItem(cls, run)?.videoId === openVideo) return { cls, run, from };
  }
  return null;
}

/** The fragment keys, re-exported for callers that strip them from the address. */
export const fragmentKeys = [classSettings.classKey, classSettings.indexKey] as const;
