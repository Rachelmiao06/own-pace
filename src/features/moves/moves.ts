// Splits a video into moves, step by step, so the card never waits on a slower step it does not need:
// 1. A cut remembered from an earlier visit (cache.ts) is shown at once.
// 2. Otherwise the first usable list is shown as soon as it exists: the creator's chapters, or (when the captions
//    come first) a rough guess from the captions, after a short wait for the chapters.
// 3. Only with a saved key: the AI cuts again from the captions in the background, and its list replaces the one
//    shown only if the caller says that is still fine (nothing edited, still early in the video).
// Better sources win: "ai" over "chapters" over "captions-heuristic". A list is never replaced by a worse one.
import type { CaptionLine, Chapter, MoveList, MoveSource } from "../../shared/types";
import { askForJson, getApiKey } from "../../lib/ai";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { loadCut, saveCut, type CachedCut } from "./cache";
import { movesFromChapters } from "./chapters";
import { aiReplySchema, cutSettings } from "./content";
import { movesFromCaptions } from "./heuristic";

/** What the card header shows about the video. */
export interface CutHeader {
  title: string;
  author?: string;
  /** Seconds; 0 when unknown. */
  duration: number;
}

/** The video's data, each part arriving on its own (captions' `readVideoSources`). None of them rejects. */
export interface CutSources {
  details: Promise<CutHeader>;
  chapters: Promise<Chapter[]>;
  captions: Promise<CaptionLine[]>;
}

export interface CutCallbacks {
  /** Shows a list on the card: first the first usable one, later only a better one that may replace it. */
  show(list: MoveList, header: CutHeader): void;
  /** True when a better list may still replace `shown` now (the caller knows if the user edited or moved on). */
  mayReplace(shown: MoveList): Promise<boolean>;
  /** True when the user has saved changes to this video; the remembered cut then stays exactly as it is. */
  hasEdits(): Promise<boolean>;
  /** True once the user left this video; nothing more is shown or saved. */
  stale(): boolean;
}

/** The outside world this feature touches. Replaced in tests; the defaults are the real thing. */
export interface MovesDeps {
  getApiKey: typeof getApiKey;
  askForJson: typeof askForJson;
  loadCut: typeof loadCut;
  saveCut: typeof saveCut;
  sleep(ms: number): Promise<void>;
}

const realDeps: MovesDeps = {
  getApiKey,
  askForJson,
  loadCut,
  saveCut,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** Opt-in trace (see `cutSettings.debugKey`): which source was shown, never names or captions. */
function trace(...parts: unknown[]): void {
  try {
    if (globalThis.localStorage?.getItem(cutSettings.debugKey) === "1") console.debug("[unrush]", ...parts);
  } catch {
    // No storage: no trace.
  }
}

const rank: Record<MoveSource, number> = { "captions-heuristic": 1, chapters: 2, ai: 3 };

/** Some videos report no length; the last caption is then the best guess for where the video ends. */
function videoLength(header: CutHeader, captions: CaptionLine[] = []): number {
  if (header.duration > 0) return header.duration;
  return captions.length > 0 ? captions[captions.length - 1].start : 0;
}

/** The saved key, or null. Reading it can fail (storage unavailable); that counts as no key. */
async function keyOrNull(deps: MovesDeps): Promise<string | null> {
  try {
    return await deps.getApiKey();
  } catch {
    return null;
  }
}

/** The AI's list, or null when it gave nothing usable. Never throws, and logs nothing (a key must never reach the console). */
async function askAi(apiKey: string, header: CutHeader, captions: CaptionLine[], deps: MovesDeps): Promise<MoveList | null> {
  try {
    const duration = videoLength(header, captions);
    const { system, user } = buildPrompt({ videoId: "", title: header.title, duration, captions, chapters: [] });
    const reply = await deps.askForJson({ apiKey, system, user, schema: aiReplySchema });
    return { moves: movesFromReply(reply, captions, duration), source: "ai" };
  } catch {
    return null;
  }
}

/**
 * Cuts one video and calls `show` with each better list. `sources` is called at most once, and not at all when a
 * remembered cut needs nothing more, so a second visit makes no request to YouTube.
 * Resolves "shown" once a list was shown and nothing better is coming, or "nothing" when no usable list could be
 * made (no captions and fewer than three chapters). Never rejects.
 */
export async function cutVideo(
  videoId: string,
  sources: () => CutSources,
  callbacks: CutCallbacks,
  deps: MovesDeps = realDeps,
): Promise<"shown" | "nothing"> {
  let shown: MoveList | null = null;
  // One offer at a time, so two lists arriving together cannot both pass the checks.
  let queue: Promise<unknown> = Promise.resolve();

  const remember = (list: MoveList, header: CutHeader): Promise<void> =>
    deps.saveCut(videoId, { list, title: header.title, ...(header.author ? { author: header.author } : {}), duration: header.duration });

  const offer = (list: MoveList, header: CutHeader): Promise<unknown> =>
    (queue = queue.then(async () => {
      if (callbacks.stale() || list.moves.length === 0) return;
      if (shown && rank[list.source] <= rank[shown.source]) return;
      if (shown && !(await callbacks.mayReplace(shown))) {
        // Too late to swap under the user. With no saved changes, the better list is shown on the next visit.
        if (!(await callbacks.hasEdits())) await remember(list, header);
        return;
      }
      if (callbacks.stale()) return;
      shown = list;
      trace("moves: showing", list.moves.length, "from", list.source);
      callbacks.show(list, header);
      await remember(list, header);
    }));

  const cached: CachedCut | null = await deps.loadCut(videoId);
  if (callbacks.stale()) return "nothing";
  if (cached) {
    const header: CutHeader = { title: cached.title, ...(cached.author ? { author: cached.author } : {}), duration: cached.duration };
    shown = cached.list;
    trace("moves: showing", cached.list.moves.length, "from the cache, cut by", cached.list.source);
    callbacks.show(cached.list, header);
    if (cached.list.source === "ai") return "shown";
    const apiKey = await keyOrNull(deps);
    // Saved changes were made against these moves; they stay. No key: nothing better can come.
    if (!apiKey || (await callbacks.hasEdits())) return "shown";
    const src = sources();
    const [details, captions] = await Promise.all([src.details, src.captions]);
    if (captions.length > 0 && !callbacks.stale()) {
      const list = await askAi(apiKey, { ...details, title: details.title || header.title }, captions, deps);
      if (list) await offer(list, details);
    }
    await queue;
    return "shown";
  }

  const src = sources();
  const fromChapters = Promise.all([src.details, src.chapters]).then(async ([details, chapters]) => {
    const moves = movesFromChapters(chapters, videoLength(details));
    if (moves) await offer({ moves, source: "chapters" }, details);
  });
  const fromCaptions = Promise.all([src.details, src.captions]).then(async ([details, captions]) => {
    if (captions.length === 0) return;
    // A short wait for the chapters beats swapping the list a moment after it appeared.
    await Promise.race([fromChapters, deps.sleep(cutSettings.chapterGraceMs)]);
    await offer({ moves: movesFromCaptions(captions, videoLength(details, captions)), source: "captions-heuristic" }, details);
  });
  const fromAi = (async () => {
    const apiKey = await keyOrNull(deps);
    if (!apiKey) return;
    const [details, captions] = await Promise.all([src.details, src.captions]);
    if (captions.length === 0 || callbacks.stale()) return;
    const list = await askAi(apiKey, details, captions, deps);
    if (list) await offer(list, details);
  })();

  await Promise.all([fromChapters, fromCaptions, fromAi]);
  await queue;
  if (!shown) trace("moves: nothing usable (no captions, fewer than 3 chapters)");
  return shown ? "shown" : "nothing";
}
