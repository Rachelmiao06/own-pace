// A My Week session on the card (step 4, issue #80). The same shape as class-run.ts (`ClassRunner`), so the
// controller treats both alike, and the same run state (the classes feature's `{ classId, index }`, the address
// fragment and the saved run), but a session never moves on by itself: after the last kept move of a video the
// primary button reads "Next video: <title> →", and one click opens it in this tab. The next video is read from
// the session as it is saved at that moment, so reordering on the home page takes effect from the next video.
// After the last video: "Session done · 42 min" and "Back to My Week".
import type { SessionProgress } from "../../shared/types";
import { clearRun, saveRun, versionSeconds, type ClassRun, type WorkoutClass } from "../classes";
import { loadSaved } from "../edit";
import { loadSessionClass, nextInSession } from "../week";
import type { ClassRunner } from "./class-run";
import { sessionContent } from "./content";
import { dropFromAddress, type AutoStart } from "./session-start";

export interface SessionRunArgs {
  cls: WorkoutClass;
  run: ClassRun;
  /** The open video. */
  videoId: string;
  /** Called when what the card shows changed. */
  onChange(): void;
  /** Opens the next video's address in this tab. */
  open(url: string): void;
  /** Called after the last video ended (the run is cleared). */
  onDone(): void;
  /** For tests. */
  loadClass?: (id: string) => Promise<WorkoutClass | null>;
  loadVersionSeconds?: (videoId: string) => Promise<number | null>;
}

const quietly = (promise: Promise<unknown>): void => {
  promise.catch(() => {});
};

/** How long a video plays in practice: its saved version as it plays, else its full length. */
async function practiceSeconds(videoId: string): Promise<number | null> {
  const saved = await loadSaved(videoId).catch(() => null);
  return saved ? versionSeconds(saved) : null;
}

/** "42 min" (at least 1). */
export const sessionMinutes = (seconds: number): number => Math.max(1, Math.round(seconds / 60));

export function createSessionRunner(args: SessionRunArgs): ClassRunner & { next(): void } {
  const load = args.loadClass ?? loadSessionClass;
  const seconds = args.loadVersionSeconds ?? practiceSeconds;
  let cls = args.cls;
  const run = args.run;
  let opening: string | null = null;
  let done: string | null = null;
  let stopped = false;
  let ended = false;

  // The session stays the playing one, so a reload of this page picks it up again.
  quietly(saveRun(run));

  const place = (): number => {
    const at = cls.items[run.index]?.videoId === args.videoId ? run.index : cls.items.findIndex((i) => i.videoId === args.videoId);
    return at < 0 ? run.index : at;
  };
  const upcoming = (): ReturnType<typeof nextInSession> => nextInSession(cls, run, args.videoId);

  /** Reads the session as saved now (a reorder on the home page counts from the next video). */
  async function refreshed(): Promise<void> {
    const fresh = await load(cls.id).catch(() => null);
    if (fresh) cls = fresh;
  }

  async function finish(): Promise<void> {
    const parts = await Promise.all(
      cls.items.map(async (item) => (await seconds(item.videoId).catch(() => null)) ?? item.durationSeconds),
    );
    done = sessionContent.done(sessionMinutes(parts.reduce((a, b) => a + b, 0)));
    quietly(clearRun());
    args.onDone();
    args.onChange();
  }

  async function next(): Promise<void> {
    if (stopped || opening || done) return;
    await refreshed();
    const up = upcoming();
    if (!up) return finish();
    opening = up.title;
    args.onChange();
    // Saved first, in case YouTube drops the fragment while it opens the next video.
    await saveRun(up.run).catch(() => {});
    args.open(up.url);
  }

  // Keep the next title fresh while this video plays (it may be reordered on the home page meanwhile).
  const timer = setInterval(() => {
    void refreshed().then(args.onChange);
  }, 5000);

  return {
    progress(): SessionProgress | undefined {
      if (stopped) return undefined;
      const up = upcoming();
      return {
        sessionId: cls.id,
        sessionName: cls.name,
        position: place(),
        total: cls.items.length,
        nextTitle: up?.title,
        label: sessionContent.context(cls.name, place() + 1, cls.items.length, cls.items[place()]?.title),
        nextVideo: up !== null,
        opening: opening ?? undefined,
        done: done ?? undefined,
      };
    },
    restLine: () => undefined,
    finished() {
      if (ended || stopped) return;
      ended = true;
      // The last video's version ended: the session is done. Otherwise the card offers "Next video" and waits.
      void refreshed().then(() => (upcoming() ? args.onChange() : finish()));
    },
    resumed() {
      ended = false;
      args.onChange();
    },
    skipRest: () => void next(),
    next: () => void next(),
    stop() {
      stopped = true;
      quietly(clearRun());
      args.onChange();
    },
    destroy() {
      clearInterval(timer);
    },
  };
}

/**
 * A My Week session whose video the card could not start (no player, no moves, YouTube's error screen): a runner
 * only for the session's button, so "Next video: <title>" (or "Skip this video") still works and the session never
 * stops on that video. null when this page is not part of a session.
 */
export function stuckSessionRunner(
  start: AutoStart | null,
  videoId: string,
  onChange: () => void,
): (ClassRunner & { next(): void }) | null {
  if (start?.kind !== "class" || !start.week) return null;
  return createSessionRunner({
    cls: start.cls,
    run: start.run,
    videoId,
    onChange,
    open: (url) => location.assign(url),
    onDone: () => dropFromAddress("class"),
  });
}
