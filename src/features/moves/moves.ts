// Splits a video into moves, step by step, so the card never waits on a slower step it does not need:
// 1. A cut remembered from an earlier visit (cache.ts) is shown at once.
// 2. Otherwise the first usable list is shown as soon as it exists: the creator's chapters, or (when the captions
//    come first) a rough guess from the captions, after a short wait for the chapters. Chapters that do not look
//    like moves are skipped, but when nothing else named moves they are shown anyway as rough chapters.
// 3. Only with a saved key: the AI cuts again from the captions in the background, and its list replaces the one
//    shown only if the caller says that is still fine (nothing edited, still early in the video).
//    With a Gemini key instead, Gemini watches the video itself (gemini-cut.ts): its list replaces the one shown
//    whenever the user has no saved changes; with saved changes it waits and the card asks "Use the new cut?".
//    Chapters that are already about one per move are kept and no model is called.
// Better sources win: "ai" over "chapters" over "captions-heuristic". A list is never replaced by a worse one.
import type { CaptionLine, Chapter, Move, MoveList, MoveSource } from "../../shared/types";
import { askForJson, getApiKey } from "../../lib/ai";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { getGeminiKey, geminiCost } from "../../lib/gemini";
import { FLOWQ_SERVER_URL, installId } from "../../lib/flowq-server";
import { clearPendingCut, loadCut, loadPendingCut, saveCut, savePendingCut, type CachedCut } from "./cache";
import { chapterDoubt, movesFromChapters, tooLongPart } from "./chapters";
import { aiReplySchema, cacheSettings, cutSettings, geminiSettings } from "./content";
import { cutWithGemini } from "./gemini-cut";
import { captionParts, movesFromCaptions } from "./heuristic";
import { refineChapters } from "./refine";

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
  /**
   * A better cut is ready for a video the user has saved changes to. Asks them on the card; resolves true when
   * they chose the new cut (their changes are then already cleared), false for "Keep mine". May never resolve.
   * Missing means nobody can be asked: the cut just waits.
   */
  offerNew?(list: MoveList, header: CutHeader, reason?: "coarser"): Promise<boolean>;
  /** Gemini starts (true) or stops (false) cutting this video; the card shows "Cutting into moves" meanwhile. */
  refining?(on: boolean): void;
  /** How the Gemini route went when it did not give a cut: no key saved, Google's limit used up, or any other failure. */
  geminiOutcome?(outcome: GeminiOutcome): void;
}

/** Why the Gemini route gave no cut. */
export type GeminiOutcome = "no-key" | "limit" | "timeout" | "failed";

/** The outside world this feature touches. Replaced in tests; the defaults are the real thing. */
export interface MovesDeps {
  getApiKey: typeof getApiKey;
  askForJson: typeof askForJson;
  loadCut: typeof loadCut;
  saveCut: typeof saveCut;
  sleep(ms: number): Promise<void>;
  getGeminiKey: typeof getGeminiKey;
  cutWithGemini: typeof cutWithGemini;
  loadPendingCut: typeof loadPendingCut;
  savePendingCut: typeof savePendingCut;
  clearPendingCut: typeof clearPendingCut;
  /** True when the test switch asks for the thumbnails fallback (content.ts, `routeKey`). */
  framesOnly(): boolean;
  now(): number;
  /** FlowQ's cut server, used when no Gemini key is saved; "" when it is off (src/lib/flowq-server.ts). */
  serverUrl: string;
  /** This install's random id, counted by the server's daily cap. */
  installId(): Promise<string>;
}

const realDeps: MovesDeps = {
  getApiKey,
  askForJson,
  loadCut,
  saveCut,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  getGeminiKey,
  cutWithGemini,
  loadPendingCut,
  savePendingCut,
  clearPendingCut,
  framesOnly: () => {
    try {
      return globalThis.localStorage?.getItem(geminiSettings.routeKey) === "frames";
    } catch {
      return false;
    }
  },
  now: () => Date.now(),
  serverUrl: FLOWQ_SERVER_URL,
  installId,
};

/** Opt-in trace (see `cutSettings.debugKey`): which source was shown, never names or captions. */
function trace(...parts: unknown[]): void {
  try {
    if (globalThis.localStorage?.getItem(cutSettings.debugKey) === "1") console.debug("[flowq]", ...parts);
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

/** The saved Gemini key, or null (none saved, or storage unavailable). */
async function geminiKeyOrNull(deps: MovesDeps): Promise<string | null> {
  try {
    return await deps.getGeminiKey();
  } catch {
    return null;
  }
}

/**
 * True when the chapters are already about one per move, so they are kept and no model is called. Pure.
 * Follows the experiment: chapters of 47 to 71 s on average were the truth; ones of 155 s and more hid moves.
 */
export function fineChapters(chapters: Chapter[], duration: number): boolean {
  return (
    chapters.length >= 3 &&
    duration > 0 &&
    duration / chapters.length <= geminiSettings.fineChapterSeconds &&
    chapterDoubt(chapters, duration) === null
  );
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

  const remember = (list: MoveList, header: CutHeader, partial = false): Promise<void> =>
    deps.saveCut(videoId, {
      list,
      title: header.title,
      ...(header.author ? { author: header.author } : {}),
      duration: header.duration,
      ...(partial ? { partial: true } : {}),
    });

  // `finer`: the same source cut finer (chapters cut again inside with the captions) may replace its plain form.
  const offer = (list: MoveList, header: CutHeader, finer = false): Promise<unknown> =>
    (queue = queue.then(async () => {
      if (callbacks.stale() || list.moves.length === 0) return;
      if (shown && (rank[list.source] < rank[shown.source] || (rank[list.source] === rank[shown.source] && !finer))) return;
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

  const asCut = (list: MoveList, header: CutHeader, partial = false): CachedCut => ({
    list,
    title: header.title,
    ...(header.author ? { author: header.author } : {}),
    duration: header.duration,
    ...(partial ? { partial: true } : {}),
  });

  /** Asks on the card whether to use `list` instead of the user's changed version. Does not wait for the answer. */
  const ask = (list: MoveList, header: CutHeader, reason?: "coarser"): void => {
    void callbacks.offerNew?.(list, header, reason).then(async (use) => {
      if (callbacks.stale()) return;
      if (!use) return deps.savePendingCut(videoId, { ...asCut(list, header), declined: true, ...(reason ? { reason } : {}) });
      shown = list;
      callbacks.show(list, header);
      await remember(list, header);
      await deps.clearPendingCut(videoId);
    });
  };

  /**
   * Gemini's list: shown at once when the user has no saved changes, otherwise kept and offered. `partial`: some
   * pieces were filled from the quick cut, so the remembered cut is not final (the next visit asks for those pieces).
   */
  const offerGemini = (list: MoveList, header: CutHeader, partial = false): Promise<unknown> =>
    (queue = queue.then(async () => {
      if (callbacks.stale() || list.moves.length === 0) return;
      if (await callbacks.hasEdits()) {
        await deps.savePendingCut(videoId, asCut(list, header, partial));
        ask(list, header);
        return;
      }
      // Better moves must not be worse: a clearly coarser cut is offered, not swapped in.
      if (shown && clearlyCoarser(shown.moves, list.moves)) {
        trace("moves: gemini cut is coarser", list.moves.length, "against", shown.moves.length, "- offered");
        await deps.savePendingCut(videoId, { ...asCut(list, header, partial), reason: "coarser" });
        ask(list, header, "coarser");
        return;
      }
      if (callbacks.stale()) return;
      shown = list;
      trace("moves: showing", list.moves.length, "from gemini");
      callbacks.show(list, header);
      await remember(list, header, partial);
    }));

  /**
   * The Gemini route. Resolves false when no Gemini key is saved (the caller may then try the older AI route),
   * true when it handled the video, whatever came of it. `quick`: the quick cut the card shows (empty when none);
   * Gemini fills a piece that failed with its moves, so the card does not change in that stretch.
   */
  const gemini = async (src: CutSources, fallback: CutHeader, quick: Promise<Move[]>): Promise<boolean> => {
    // The user's own key first; without one, FlowQ's server (Rachel's key). Neither: the older routes.
    const apiKey = await geminiKeyOrNull(deps);
    if (!apiKey && !deps.serverUrl) {
      trace("moves: gemini skipped, no key saved");
      callbacks.geminiOutcome?.("no-key");
      return false;
    }
    const [found, chapters] = await Promise.all([src.details, src.chapters]);
    const details: CutHeader = { ...found, title: found.title || fallback.title, duration: found.duration || fallback.duration };
    if (callbacks.stale() || !(details.duration > 0)) return true;
    // Chapters that are already one per move stay: they are the creator's own cut and cost nothing.
    if (fineChapters(chapters, details.duration)) {
      trace("moves: gemini not asked, the chapters are fine enough");
      return true;
    }
    // A cut that already waits for an answer (changes made, or coarser) is not paid for again.
    const pending = await deps.loadPendingCut(videoId);
    if (pending && (pending.reason === "coarser" || (await callbacks.hasEdits()))) {
      if (!pending.declined) ask(pending.list, details, pending.reason);
      return true;
    }
    const started = deps.now();
    let refused = 0;
    let timedOut = false;
    callbacks.refining?.(true);
    const cut = await deps
      .cutWithGemini({
        apiKey,
        ...(apiKey ? {} : { installId: await deps.installId() }),
        videoId,
        title: details.title,
        ...(details.author ? { author: details.author } : {}),
        duration: details.duration,
        captions: src.captions,
        // What the card shows; the caption cut only when nothing quick was shown.
        quick: quick.then((moves) =>
          moves.length > 0 ? moves : src.captions.then((lines) => movesFromCaptions(lines, details.duration)),
        ),
        framesOnly: deps.framesOnly(),
        onRefused: (status) => (refused = status),
        onTimeout: () => (timedOut = true),
        // Numbers only: never a name, a caption or the key.
        trace: (step, ...numbers) => trace("moves: gemini", step, ...numbers),
      })
      .finally(() => callbacks.refining?.(false));
    if (!cut) {
      trace("moves: gemini gave no usable cut", refused || "");
      callbacks.geminiOutcome?.(refused === 429 ? "limit" : timedOut ? "timeout" : "failed");
      return true;
    }
    // Numbers only: never a name, a caption or the key.
    trace("moves: gemini", cut.route, cut.requests, "requests", cut.usage.inputTokens, "+", cut.usage.outputTokens, "tokens, about $" + geminiCost(cut.usage).toFixed(4), "in", ((deps.now() - started) / 1000).toFixed(1), "s");
    const partial = (cut.filled?.length ?? 0) > 0;
    if (partial) trace("moves: gemini filled", cut.filled?.length, "pieces from the quick cut; asked again next visit");
    await offerGemini({ moves: cut.moves, source: "ai" }, details, partial);
    return true;
  };

  let cached: CachedCut | null = await deps.loadCut(videoId);
  if (callbacks.stale()) return "nothing";
  // A cut remembered from an older, coarser method is made again, unless the user's saved changes hang on it.
  const oldMethod = cached !== null && cached.list.source !== "ai" && (cached.method ?? 1) < cacheSettings.method;
  if (oldMethod && !(await callbacks.hasEdits())) cached = null;
  if (callbacks.stale()) return "nothing";
  if (cached) {
    const header: CutHeader = { title: cached.title, ...(cached.author ? { author: cached.author } : {}), duration: cached.duration };
    shown = cached.list;
    trace("moves: showing", cached.list.moves.length, "from the cache, cut by", cached.list.source);
    callbacks.show(cached.list, header);
    // An AI cut made by the current method is final, unless Gemini left pieces to the quick cut.
    if (cached.list.source === "ai" && (cached.method ?? 1) >= cacheSettings.method && !cached.partial) return "shown";
    if ((await geminiKeyOrNull(deps)) || deps.serverUrl) {
      // The remembered list is what the card shows: its moves fill any piece that fails again.
      await gemini(sources(), header, Promise.resolve(cached.list.moves));
      await queue;
      return "shown";
    }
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
  // Chapters that failed the check, kept in case nothing else names moves: rough chapters beat no list.
  let rough: { moves: Move[]; why: string; details: CutHeader } | null = null;
  const fromChapters = Promise.all([src.details, src.chapters]).then(async ([details, chapters]) => {
    const duration = videoLength(details);
    // Chapters that are not moves ("Intro / Workout / Outro") are not used; the caption cut takes over.
    const doubt = chapterDoubt(chapters, duration);
    if (doubt) {
      trace("moves: chapters not used -", doubt);
      const plain = movesFromChapters(chapters, duration);
      if (plain) rough = { moves: plain, why: doubt, details };
      return;
    }
    const moves = movesFromChapters(chapters, duration);
    if (!moves) return;
    // Long chapters are cut again inside with the captions. They have nearly always arrived by now; if not, the
    // plain chapters are shown after a short wait and the finer list replaces them while that is still fine.
    const finer = src.captions.then((captions) => refineChapters(moves, captionParts(captions, duration), duration));
    // A chapter much longer than the rest must be split by the captions, or the chapters are not used at all; so
    // the plain list is never shown first.
    if (tooLongPart(moves)) {
      const split = await finer;
      const long = tooLongPart(split);
      if (long) {
        trace("moves: chapters not used -", long);
        rough = { moves: split, why: long, details };
        return;
      }
      await offer({ moves: split, source: "chapters" }, details);
      return;
    }
    const ready = await Promise.race([finer, deps.sleep(cutSettings.chapterGraceMs).then(() => null)]);
    await offer({ moves: ready ?? moves, source: "chapters" }, details);
    if (ready === null) {
      const later = await finer;
      if (later.length > moves.length) await offer({ moves: later, source: "chapters" }, details, true);
    }
  });
  const fromCaptions = Promise.all([src.details, src.captions]).then(async ([details, captions]) => {
    if (captions.length === 0) return;
    // A short wait for the chapters beats swapping the list a moment after it appeared.
    await Promise.race([fromChapters, deps.sleep(cutSettings.chapterGraceMs)]);
    await offer({ moves: movesFromCaptions(captions, videoLength(details, captions)), source: "captions-heuristic" }, details);
  });
  // Chapters skipped above and nothing else shown (the captions named no moves, no Gemini cut yet): the chapters
  // are shown after all, as rough chapters. A caption cut always wins over them; a later Gemini cut replaces them.
  const fromRough = Promise.all([fromChapters, fromCaptions]).then(async () => {
    await queue;
    if (shown || !rough || callbacks.stale()) return;
    trace("moves: rough chapters shown, nothing else named moves -", rough.why);
    await offer({ moves: rough.moves, source: "chapters" }, rough.details);
  });
  const fromAi = (async () => {
    // The quick cut that ended up on the card, once the chapters, the captions and rough chapters had their turn.
    const quickShown = fromRough.then(() => (shown && shown.source !== "ai" ? shown.moves : []));
    if (await gemini(src, { title: "", duration: 0 }, quickShown)) return;
    const apiKey = await keyOrNull(deps);
    if (!apiKey) return;
    const [details, captions] = await Promise.all([src.details, src.captions]);
    if (captions.length === 0 || callbacks.stale()) return;
    const list = await askAi(apiKey, details, captions, deps);
    if (list) await offer(list, details);
  })();

  await Promise.all([fromChapters, fromCaptions, fromRough, fromAi]);
  await queue;
  if (!shown) trace("moves: nothing usable (no captions that name moves, no chapters that are moves)");
  return shown ? "shown" : "nothing";
}

/**
 * True when `better` is clearly coarser than `shown`: fewer than `coarserRatio` as many moves, talk not counted, and
 * only when the shown cut has at least `coarserMinShown` moves. Pure.
 */
export function clearlyCoarser(shown: Move[], better: Move[]): boolean {
  const count = (moves: Move[]): number => moves.filter((m) => m.kind !== "talk").length;
  const before = count(shown);
  return before >= geminiSettings.coarserMinShown && count(better) < before * geminiSettings.coarserRatio;
}
