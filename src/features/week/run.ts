// Practising a My Week session on YouTube (step 4, issue #80). Reuses the classes feature's run state: a run is
// `{ classId, index }` (here classId is the session id), carried in the address fragment `#unrush-class=<id>&i=<n>`
// and saved as the playing run (`saveRun` / `loadRun`), so the card's `resumeRun` finds it on the next page. A
// session is shown to that machinery as a class: its videos in order, no rest between them. Pure except
// `loadSessionClass`.

import { classSettings, classWatchUrl, type ClassRun, type WorkoutClass } from "../classes";
import { loadWeek } from "./store";
import type { WeekData } from "./types";

/** A session as the classes run machinery reads it: the same id, its videos in order, no rest. null if missing. */
export function sessionAsClass(week: WeekData, sessionId: string): WorkoutClass | null {
  const session = week.sessions[sessionId];
  if (!session) return null;
  return {
    format: classSettings.formatVersion,
    id: session.id,
    name: session.name,
    items: session.sourceIds
      .filter((id) => id in week.sources)
      .map((id) => ({
        videoId: id,
        title: week.sources[id].title,
        creator: week.sources[id].channel,
        durationSeconds: week.sources[id].durationSeconds,
      })),
    restSeconds: 0,
    updatedAt: session.updatedAt,
  };
}

/** The saved session with this id, as a class (for `resumeRun`). Never throws. */
export async function loadSessionClass(sessionId: string): Promise<WorkoutClass | null> {
  try {
    return sessionAsClass(await loadWeek(), sessionId);
  } catch {
    return null;
  }
}

/** The address that starts a session: its first video, with the run in the fragment. null for an empty session. */
export function startSessionUrl(week: WeekData, sessionId: string): { url: string; run: ClassRun } | null {
  const cls = sessionAsClass(week, sessionId);
  const first = cls?.items[0];
  if (!cls || !first) return null;
  const run: ClassRun = { classId: sessionId, index: 0 };
  return { url: classWatchUrl(first.videoId, run), run };
}

/** Where the open video sits in the session now: its run place if the video is still there, else its first place. */
export function placeNow(cls: WorkoutClass, run: ClassRun, videoId: string): number {
  if (cls.items[run.index]?.videoId === videoId) return run.index;
  return cls.items.findIndex((item) => item.videoId === videoId);
}

/**
 * The video after the open one, read from the session as it is saved now, so a reorder on the home page during a
 * session takes effect from the next video. null after the last video (or when the open video left the session).
 */
export function nextInSession(cls: WorkoutClass, run: ClassRun, videoId: string): { run: ClassRun; url: string; title: string } | null {
  const at = placeNow(cls, run, videoId);
  if (at < 0) return null;
  const next = cls.items[at + 1];
  if (!next) return null;
  const nextRun: ClassRun = { classId: cls.id, index: at + 1 };
  return { run: nextRun, url: classWatchUrl(next.videoId, nextRun), title: next.title || next.videoId };
}
