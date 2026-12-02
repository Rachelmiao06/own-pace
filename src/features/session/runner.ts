// Session queue on the YouTube video page: which session and position the open video belongs to,
// its settings, the rest between videos, and the address of the next one.
// The integration step wires createSessionRunner() to the player, the card and location.
import type { PaceSettings, PlayerStateV2, Session, SessionItem, SessionProgress } from "../../shared/types";
import { POSITION_PARAM, SESSION_PARAM } from "./content";
import { normaliseStarts, updateItem } from "./model";
import type { SessionStore } from "./store";
import { parseVideoId, sessionWatchUrl } from "./urls";

/** Reads `&unrush=<id>&i=<n>` from a YouTube address. Null when the video is not part of a session. */
export function readSessionFromUrl(url: string): { sessionId: string; position: number } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const sessionId = parsed.searchParams.get(SESSION_PARAM);
  const rawPosition = parsed.searchParams.get(POSITION_PARAM);
  if (!sessionId || rawPosition === null || !/^\d+$/.test(rawPosition)) return null;
  return { sessionId, position: Number(rawPosition) };
}

/** Everything the video page needs for one session video. */
export interface LoadedRun {
  session: Session;
  position: number;
  item: SessionItem;
  /** The item's pace settings, to apply to the player. */
  settings: PaceSettings;
  progress: SessionProgress;
}

/** Progress for the card. Pure. `restLeft` is added only while resting. */
export function buildProgress(session: Session, position: number, restLeft?: number): SessionProgress {
  const next = session.items[position + 1];
  const progress: SessionProgress = {
    sessionId: session.id,
    sessionName: session.name,
    position,
    total: session.items.length,
  };
  if (next) progress.nextTitle = next.title.trim() !== "" ? next.title : next.videoId;
  if (restLeft !== undefined) progress.restLeft = restLeft;
  return progress;
}

/**
 * Loads the session and the item at `position`. Null if the session is gone (deleted since the tab
 * opened) or the position is past its end. If `videoId` is given and the item is a different video
 * (the user wandered to another video with the marker still in the address), also null.
 */
export async function loadRun(
  sessionId: string,
  position: number,
  store: SessionStore,
  videoId?: string,
): Promise<LoadedRun | null> {
  const session = await store.load(sessionId);
  const item = session?.items[position];
  if (!session || !item) return null;
  if (videoId !== undefined && item.videoId !== videoId) return null;
  return {
    session,
    position,
    item,
    settings: { ...item.settings, skippedStarts: [...item.settings.skippedStarts] },
    progress: buildProgress(session, position),
  };
}

/** Address of the video after `position`, or null when this was the last one. */
export function nextUrl(session: Session, position: number): string | null {
  const next = session.items[position + 1];
  return next ? sessionWatchUrl(next.videoId, session.id, position + 1) : null;
}

/** Address that starts a session from its first video. Null for an empty session. */
export function startUrl(session: Session): string | null {
  const first = session.items[0];
  return first ? sessionWatchUrl(first.videoId, session.id, 0) : null;
}

/**
 * Whole seconds of rest left, counting down from `restAfter`. Pure: the caller passes the times.
 * Rounds up, so the card shows "30" for the first second and reaches 0 only when the rest is over.
 */
export function restLeftAt(restAfter: number, startedAtMs: number, nowMs: number): number {
  const left = restAfter - (nowMs - startedAtMs) / 1000;
  return left <= 0 ? 0 : Math.ceil(left - 1e-9);
}

/** Time source, injectable so tests can run a rest instantly. */
export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface SessionRunnerOptions {
  run: LoadedRun;
  store: SessionStore;
  /** Called with fresh progress: once at start, every second while resting, and when the rest ends. */
  renderProgress(progress: SessionProgress): void;
  /** Opens the next video. In the content script: (url) => location.assign(url). */
  navigate(url: string): void;
  /** Called after the last video finishes. Optional. */
  onSessionEnd?(): void;
  clock?: Clock;
}

export interface SessionRunner {
  /** The pace settings for this video (from the session item). */
  readonly settings: PaceSettings;
  /**
   * Feed every player state here. When `finished` turns true the rest starts (then the next video
   * opens); if it turns false again during the rest (the user replayed a move), the rest is called off.
   */
  update(state: Pick<PlayerStateV2, "finished">): void;
  /** Same as update({ finished: true }), for callers that have an "ended" event instead of states. */
  finish(): void;
  /** End the rest now and open the next video. */
  skipRest(): void;
  /** Saves the moves skipped in this video into the session item, so they stay skipped next time. */
  saveSkipped(skippedStarts: number[]): Promise<void>;
  /** Saves the title the video page found, so the session page can show it. Does nothing if unchanged. */
  saveTitle(title: string): Promise<void>;
  destroy(): void;
}

export function createSessionRunner(options: SessionRunnerOptions): SessionRunner {
  const { run, store, renderProgress, navigate, onSessionEnd } = options;
  const clock = options.clock ?? realClock;
  const target = nextUrl(run.session, run.position);
  let finished = false;
  let restStartedAt: number | null = null;
  let timer: unknown = null;
  let destroyed = false;
  let lastSkipped = normaliseStarts(run.item.settings.skippedStarts);
  let lastTitle = run.item.title;

  function stopTimer(): void {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  }

  function goNext(): void {
    stopTimer();
    restStartedAt = null;
    if (destroyed || !target) return;
    destroyed = true; // the page is about to change; nothing more should fire
    navigate(target);
  }

  /** One tick of the rest: show seconds left, then either finish or wait until the next whole second. */
  function tick(): void {
    if (restStartedAt === null || destroyed) return;
    const left = restLeftAt(run.item.restAfter, restStartedAt, clock.now());
    renderProgress(buildProgress(run.session, run.position, left));
    if (left <= 0) {
      goNext();
      return;
    }
    // Wake at the next whole-second boundary so the count does not drift.
    const elapsedMs = clock.now() - restStartedAt;
    const msToNextSecond = 1000 - (elapsedMs % 1000);
    timer = clock.setTimeout(tick, msToNextSecond);
  }

  function startRest(): void {
    if (!target) {
      onSessionEnd?.();
      return;
    }
    if (run.item.restAfter <= 0) {
      goNext();
      return;
    }
    restStartedAt = clock.now();
    tick();
  }

  function cancelRest(): void {
    if (restStartedAt === null) return;
    stopTimer();
    restStartedAt = null;
    renderProgress(buildProgress(run.session, run.position));
  }

  async function saveItem(change: { skippedStarts?: number[]; title?: string }): Promise<void> {
    // Read fresh: the user may have edited the session on the session page meanwhile.
    const session = await store.load(run.session.id);
    if (!session) return;
    const index = session.items[run.position]?.videoId === run.item.videoId ? run.position : -1;
    if (index < 0) return; // reordered or removed since this tab opened; do not write into another video
    await store.save(updateItem(session, index, change));
  }

  // A plain function (not a method using `this`) so callers can pass runner.update or runner.finish around.
  function update(state: Pick<PlayerStateV2, "finished">): void {
    if (destroyed) return;
    if (state.finished && !finished) {
      finished = true;
      startRest();
    } else if (!state.finished && finished) {
      finished = false;
      cancelRest();
    }
  }

  renderProgress(run.progress);

  return {
    settings: run.settings,
    update,
    finish: () => update({ finished: true }),
    skipRest() {
      if (restStartedAt !== null) goNext();
    },
    async saveSkipped(skippedStarts) {
      const next = normaliseStarts(skippedStarts);
      if (next.length === lastSkipped.length && next.every((s, i) => s === lastSkipped[i])) return;
      lastSkipped = next;
      await saveItem({ skippedStarts: next });
    },
    async saveTitle(title) {
      const clean = title.trim();
      if (clean === "" || clean === lastTitle) return;
      lastTitle = clean;
      await saveItem({ title: clean });
    },
    destroy() {
      destroyed = true;
      stopTimer();
      restStartedAt = null;
    },
  };
}

/** Convenience for the content script: read the address, load the run, or null for a normal video. */
export async function loadRunFromUrl(url: string, store: SessionStore): Promise<LoadedRun | null> {
  const marker = readSessionFromUrl(url);
  if (!marker) return null;
  const parsed = parseVideoId(url);
  return loadRun(marker.sessionId, marker.position, store, parsed.ok ? parsed.videoId : undefined);
}
