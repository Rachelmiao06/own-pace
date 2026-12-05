import { describe, expect, it, vi } from "vitest";
import type { CaptionLine, Chapter, MoveList } from "../../shared/types";
import type { CachedCut, PendingCut } from "./cache";
import type { GeminiCut } from "./gemini-cut";
import { cacheSettings, cutSettings } from "./content";
import { movesFromChapters } from "./chapters";
import { captionSamples, chapterSamples } from "./fixtures/languages";
import { clearlyCoarser, cutVideo, type CutCallbacks, type CutHeader, type CutSources, type MovesDeps } from "./moves";

/** A promise resolved from outside, to control which source arrives first. */
function later<T>(): { promise: Promise<T>; resolve(value: T): void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const header: CutHeader = { title: "Morning yoga", author: "A teacher", duration: 600 };
const chapters: Chapter[] = [
  { title: "Welcome", start: 0 },
  { title: "Downward dog", start: 120 },
  { title: "Rest", start: 500 },
];
/** Captions every 10 s with a pose named every minute. */
const captions: CaptionLine[] = Array.from({ length: 60 }, (_, index) => ({
  index,
  start: index * 10,
  text: ["come into child's pose", "now into downward dog", "step forward into low lunge", "lie down in savasana"][Math.floor(index / 15)] ?? "",
}));
const aiReply = { moves: [{ name: "Intro", line: 0, kind: "talk" }, { name: "Dog", line: 12, kind: "move" }, { name: "Rest", line: 50, kind: "move" }] };

function sources(parts: Partial<CutSources> = {}): CutSources {
  return {
    details: Promise.resolve(header),
    chapters: Promise.resolve([]),
    captions: Promise.resolve([]),
    ...parts,
  };
}

interface SetupOptions {
  cached?: CachedCut | null;
  key?: string | null;
  edits?: boolean;
  mayReplace?: boolean;
  ai?: unknown;
  geminiKey?: string | null;
  /** What Gemini returns; null for "no usable cut". */
  gemini?: GeminiCut | null;
  pending?: PendingCut | null;
  /** The user's answer to "Use the new cut?"; leave out for no answer yet. */
  answer?: boolean;
  /** FlowQ's server address; "" (off) unless a test turns it on. */
  serverUrl?: string;
}

function setup(options: SetupOptions = {}) {
  const shown: MoveList[] = [];
  const saved: CachedCut[] = [];
  const pendingSaved: PendingCut[] = [];
  const offered: MoveList[] = [];
  const cleared: string[] = [];
  const reasons: (string | undefined)[] = [];
  const cutWithGemini = vi.fn(async (args: { onRefused?(status: number): void }) => (args ? options.gemini ?? null : null));
  const grace = later<void>();
  const deps: MovesDeps = {
    getApiKey: async () => options.key ?? null,
    askForJson: vi.fn(async () => {
      if (options.ai instanceof Error) throw options.ai;
      return options.ai ?? aiReply;
    }),
    loadCut: async () => options.cached ?? null,
    saveCut: async (_id, cut) => void saved.push(cut),
    sleep: () => grace.promise,
    getGeminiKey: async () => options.geminiKey ?? null,
    cutWithGemini,
    loadPendingCut: async () => options.pending ?? null,
    savePendingCut: async (_id, cut) => void pendingSaved.push(cut),
    clearPendingCut: async (id) => void cleared.push(id),
    framesOnly: () => false,
    now: () => 0,
    serverUrl: options.serverUrl ?? "",
    installId: async () => "install-test-0000000",
  };
  const callbacks: CutCallbacks = {
    show: (list) => void shown.push(list),
    mayReplace: async () => options.mayReplace ?? true,
    hasEdits: async () => options.edits ?? false,
    stale: () => false,
    offerNew: (list, _header, reason) => {
      offered.push(list);
      reasons.push(reason);
      return options.answer === undefined ? new Promise<boolean>(() => {}) : Promise.resolve(options.answer);
    },
  };
  return { shown, saved, grace, deps, callbacks, pendingSaved, offered, cleared, cutWithGemini, reasons };
}

const cachedChapters: CachedCut = {
  list: { source: "chapters", moves: [{ name: "Welcome", start: 0, end: 120 }, { name: "Dog", start: 120, end: 600 }] },
  ...header,
  method: cacheSettings.method,
};

describe("cutVideo from the cache", () => {
  it("cuts a video again when its remembered cut is from an older method, unless the user saved changes", async () => {
    const old: CachedCut = { ...cachedChapters, method: undefined };
    const fresh = setup({ cached: old });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters) }), fresh.callbacks, fresh.deps);
    expect(fresh.shown).toHaveLength(1);
    expect(fresh.shown[0].moves.map((m) => m.name)).toEqual(["Welcome", "Downward dog", "Rest"]);
    expect(fresh.saved.at(-1)?.list.moves).toHaveLength(3);

    const edited = setup({ cached: old, edits: true });
    const read = vi.fn(() => sources({ chapters: Promise.resolve(chapters) }));
    await cutVideo("v", read, edited.callbacks, edited.deps);
    expect(edited.shown).toEqual([old.list]);
    expect(read).not.toHaveBeenCalled();
  });

  it("shows a remembered cut at once and asks YouTube for nothing", async () => {
    const t = setup({ cached: cachedChapters });
    const read = vi.fn(() => sources());
    expect(await cutVideo("v", read, t.callbacks, t.deps)).toBe("shown");
    expect(t.shown).toEqual([cachedChapters.list]);
    expect(read).not.toHaveBeenCalled();
  });

  it("with a key, lets the AI improve a remembered cut in the background", async () => {
    const t = setup({ cached: cachedChapters, key: "k" });
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown.map((l) => l.source)).toEqual(["chapters", "ai"]);
    expect(t.saved.at(-1)?.list.source).toBe("ai");
  });

  it("keeps a remembered cut exactly as it is once the user saved changes", async () => {
    const t = setup({ cached: cachedChapters, key: "k", edits: true });
    const read = vi.fn(() => sources({ captions: Promise.resolve(captions) }));
    await cutVideo("v", read, t.callbacks, t.deps);
    expect(t.shown).toHaveLength(1);
    expect(read).not.toHaveBeenCalled();
    expect(t.deps.askForJson).not.toHaveBeenCalled();
  });

  it("does not ask the AI again for a cut the AI made", async () => {
    const cached = { ...cachedChapters, list: { ...cachedChapters.list, source: "ai" as const } };
    const t = setup({ cached, key: "k" });
    await cutVideo("v", () => sources(), t.callbacks, t.deps);
    expect(t.deps.askForJson).not.toHaveBeenCalled();
  });
});

describe("cutVideo step by step", () => {
  it("cuts long chapters again inside with the captions, still as the chapters list", async () => {
    const t = setup();
    await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters), captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown).toHaveLength(1);
    expect(t.shown[0].source).toBe("chapters");
    // "Downward dog" (120 to 500 s) holds a low lunge from 300 s and a savasana from 450 s in the captions.
    expect(t.shown[0].moves.map((m) => m.name)).toEqual(["Welcome", "Downward dog", "Low lunge", "Savasana", "Rest"]);
  });

  it("shows plain chapters when the captions are slow, then the finer list while that is still fine", async () => {
    const slow = later<CaptionLine[]>();
    const t = setup();
    const done = cutVideo("v", () => sources({ chapters: Promise.resolve(chapters), captions: slow.promise }), t.callbacks, t.deps);
    await vi.waitFor(() => expect(t.shown).toHaveLength(0));
    t.grace.resolve();
    await vi.waitFor(() => expect(t.shown).toHaveLength(1));
    expect(t.shown[0].moves).toHaveLength(3);
    slow.resolve(captions);
    await done;
    expect(t.shown.at(-1)?.moves.map((m) => m.name)).toEqual(["Welcome", "Downward dog", "Low lunge", "Savasana", "Rest"]);
  });

  it("shows chapters as soon as they come and remembers them", async () => {
    const t = setup();
    expect(await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters) }), t.callbacks, t.deps)).toBe("shown");
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
    expect(t.saved.map((c) => c.list.source)).toEqual(["chapters"]);
    expect(t.saved[0].title).toBe("Morning yoga");
  });

  it("does not show caption moves first when the chapters come within the short wait", async () => {
    const t = setup();
    const slowChapters = later<Chapter[]>();
    const done = cutVideo("v", () => sources({ chapters: slowChapters.promise, captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    await new Promise((r) => setTimeout(r, 0));
    expect(t.shown).toEqual([]);
    slowChapters.resolve(chapters);
    await done;
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
  });

  it("shows caption moves after the short wait, and chapters replace them while that is still fine", async () => {
    const t = setup();
    const slowChapters = later<Chapter[]>();
    const done = cutVideo("v", () => sources({ chapters: slowChapters.promise, captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    t.grace.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic"]);
    expect(t.shown[0].moves.map((m) => m.name)).toEqual(["Child's pose", "Downward dog", "Low lunge", "Savasana"]);
    slowChapters.resolve(chapters);
    await done;
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic", "chapters"]);
  });

  it("does not swap the list under the user; the better list is kept for the next visit", async () => {
    const t = setup({ mayReplace: false });
    const slowChapters = later<Chapter[]>();
    const done = cutVideo("v", () => sources({ chapters: slowChapters.promise, captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    t.grace.resolve();
    await new Promise((r) => setTimeout(r, 0));
    slowChapters.resolve(chapters);
    await done;
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic"]);
    expect(t.saved.at(-1)?.list.source).toBe("chapters");
  });

  it("with a key, shows the quick list first and the AI's list when it comes", async () => {
    const t = setup({ key: "k" });
    const ai = later<unknown>();
    t.deps.askForJson = vi.fn(() => ai.promise);
    const done = cutVideo("v", () => sources({ chapters: Promise.resolve(chapters), captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    await new Promise((r) => setTimeout(r, 0));
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
    ai.resolve(aiReply);
    await done;
    expect(t.shown.map((l) => l.source)).toEqual(["chapters", "ai"]);
  });

  it("keeps the quick list when the AI fails, and never calls it without a key or captions", async () => {
    const failing = setup({ key: "k", ai: new Error("network down") });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters), captions: Promise.resolve(captions) }), failing.callbacks, failing.deps);
    expect(failing.shown.map((l) => l.source)).toEqual(["chapters"]);

    const noKey = setup();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), noKey.callbacks, noKey.deps);
    expect(noKey.deps.askForJson).not.toHaveBeenCalled();

    const noCaptions = setup({ key: "k" });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters) }), noCaptions.callbacks, noCaptions.deps);
    expect(noCaptions.deps.askForJson).not.toHaveBeenCalled();
  });

  it("treats a key that cannot be read as no key", async () => {
    const t = setup();
    t.deps.getApiKey = async () => {
      throw new Error("storage unavailable");
    };
    t.grace.resolve();
    expect(await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps)).toBe("shown");
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic"]);
  });

  it("says 'nothing' with no captions and too few chapters", async () => {
    const t = setup();
    expect(await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters.slice(0, 2)) }), t.callbacks, t.deps)).toBe("nothing");
    expect(t.shown).toEqual([]);
    expect(t.saved).toEqual([]);
  });

  it("shows nothing once the user has left the video", async () => {
    const t = setup();
    t.callbacks.stale = () => true;
    await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters) }), t.callbacks, t.deps);
    expect(t.shown).toEqual([]);
    expect(t.saved).toEqual([]);
  });
});

describe("cutVideo with a Gemini key", () => {
  const geminiCut: GeminiCut = {
    moves: [
      { name: "Welcome", start: 0, end: 30, kind: "talk" },
      { name: "Cat cow", start: 30, end: 120 },
      { name: "Child's pose", start: 120, end: 200 },
      { name: "Downward dog", start: 200, end: 300 },
      { name: "Low lunge", start: 300, end: 400 },
      { name: "Pigeon, right side", start: 400, end: 500 },
      { name: "Savasana", start: 500, end: 600 },
    ],
    usage: { inputTokens: 100, outputTokens: 10 },
    requests: 2,
    route: "video",
  };
  const coarse: Chapter[] = [
    { title: "Welcome", start: 0 },
    { title: "Sun salutations", start: 60 },
    { title: "Rest", start: 500 },
  ];
  // Not moves (issue 102): two chapters cover most of the video and the long one is only called "Workout".
  const junk: Chapter[] = [
    { title: "Warm up", start: 0 },
    { title: "Workout", start: 60 },
    { title: "Cool down", start: 540 },
  ];
  const fine: Chapter[] = Array.from({ length: 10 }, (_, i) => ({ title: `Move ${i + 1}`, start: i * 60 }));
  const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  it("shows the quick cut first, then replaces it with Gemini's and remembers that", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic", "ai"]);
    expect(t.shown[1].moves).toEqual(geminiCut.moves);
    expect(t.saved.at(-1)?.list.source).toBe("ai");
    // The older AI route is not asked as well.
    expect(t.deps.askForJson).not.toHaveBeenCalled();
  });

  it("with no key of the user's own, has FlowQ's server cut the video, counted under this install", async () => {
    const t = setup({ geminiKey: null, gemini: geminiCut, serverUrl: "https://flowq.example/api/piece" });
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic", "ai"]);
    const args = t.cutWithGemini.mock.calls[0][0] as { apiKey: string | null; installId?: string };
    expect(args.apiKey).toBeNull();
    expect(args.installId).toBe("install-test-0000000");
  });

  it("says when Gemini is cutting, and how it went when it gave nothing", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    const steps: string[] = [];
    t.callbacks.refining = (on) => void steps.push(on ? "cutting" : "done");
    t.callbacks.geminiOutcome = (o) => void steps.push(o);
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(steps).toEqual(["cutting", "done"]);

    const failed = setup({ geminiKey: "k", gemini: null });
    const outcomes: string[] = [];
    failed.callbacks.geminiOutcome = (o) => void outcomes.push(o);
    failed.cutWithGemini.mockImplementationOnce(async (args: { onRefused?(status: number): void }) => {
      args.onRefused?.(429);
      return null;
    });
    failed.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), failed.callbacks, failed.deps);
    expect(outcomes).toEqual(["limit"]);

    const noKey = setup({});
    const told: string[] = [];
    noKey.callbacks.geminiOutcome = (o) => void told.push(o);
    noKey.grace.resolve();
    await cutVideo("v", () => sources(), noKey.callbacks, noKey.deps);
    expect(told).toEqual(["no-key"]);
  });

  it("replaces the list even late in the video when nothing was edited", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut, mayReplace: false });
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown.at(-1)?.source).toBe("ai");
  });

  it("works on a video with no captions and coarse chapters", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    t.grace.resolve();
    const result = await cutVideo("v", () => sources({ chapters: Promise.resolve(coarse) }), t.callbacks, t.deps);
    expect(result).toBe("shown");
    expect(t.shown.map((l) => l.source)).toEqual(["chapters", "ai"]);
  });

  it("shows chapters that are not moves as rough chapters until Gemini's cut replaces them", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    const gate = later<void>();
    // Gemini answers only after the quick cut is on the card.
    t.cutWithGemini.mockImplementationOnce(async () => {
      await gate.promise;
      return geminiCut;
    });
    t.grace.resolve();
    const run = cutVideo("v", () => sources({ chapters: Promise.resolve(junk) }), t.callbacks, t.deps);
    await flush();
    await flush();
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
    expect(t.shown[0].moves.map((m) => m.name)).toEqual(["Warm up", "Workout", "Cool down"]);
    gate.resolve();
    expect(await run).toBe("shown");
    expect(t.shown.map((l) => l.source)).toEqual(["chapters", "ai"]);
    expect(t.saved.at(-1)?.list.source).toBe("ai");
    // Gemini still cuts the video (the chapters were never "fine"), and fills failed pieces from what the card shows.
    expect(t.cutWithGemini).toHaveBeenCalled();
    const quick = (t.cutWithGemini.mock.calls[0][0] as unknown as { quick: Promise<{ name: string }[]> }).quick;
    expect((await quick).map((m) => m.name)).toEqual(["Warm up", "Workout", "Cool down"]);
  });

  it("does not show rough chapters over a Gemini cut that came first", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    const chaptersLater = later<Chapter[]>();
    t.grace.resolve();
    const run = cutVideo("v", () => sources({ chapters: chaptersLater.promise }), t.callbacks, t.deps);
    await flush();
    // Gemini waits for the chapters too, so give them; its cut and the rough check then race in the queue.
    chaptersLater.resolve(junk);
    expect(await run).toBe("shown");
    expect(t.shown.at(-1)?.source).toBe("ai");
    expect(t.saved.at(-1)?.list.source).toBe("ai");
  });

  it("without a key, chapters that are not moves are shown as rough chapters rather than nothing", async () => {
    const t = setup();
    t.grace.resolve();
    const result = await cutVideo("v", () => sources({ chapters: Promise.resolve(junk) }), t.callbacks, t.deps);
    expect(result).toBe("shown");
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
    expect(t.shown[0].moves.map((m) => m.name)).toEqual(["Warm up", "Workout", "Cool down"]);
    expect(t.saved.at(-1)?.list.source).toBe("chapters");
  });

  it("a caption cut still wins over chapters that are not moves", async () => {
    const t = setup();
    t.grace.resolve();
    await cutVideo("v", () => sources({ chapters: Promise.resolve(junk), captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic"]);
  });

  it("the debug trace says the chapters were rough, with numbers only", async () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    vi.stubGlobal("localStorage", { getItem: (key: string) => (key === cutSettings.debugKey ? "1" : null) });
    try {
      const t = setup();
      t.grace.resolve();
      await cutVideo("v", () => sources({ chapters: Promise.resolve(junk) }), t.callbacks, t.deps);
      const lines = debug.mock.calls.map((call) => call.slice(1).join(" "));
      expect(lines).toContain("moves: rough chapters shown, nothing else named moves - two chapters cover 90% of the video");
      expect(lines.join("\n")).not.toContain("Workout");
    } finally {
      vi.unstubAllGlobals();
      debug.mockRestore();
    }
  });

  it("shows Gemini's cut when there was nothing else to show", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    const result = await cutVideo("v", () => sources(), t.callbacks, t.deps);
    expect(result).toBe("shown");
    expect(t.shown.map((l) => l.source)).toEqual(["ai"]);
  });

  it("does not call Gemini when the chapters are already about one per move", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut });
    t.grace.resolve();
    await cutVideo("v", () => sources({ chapters: Promise.resolve(fine) }), t.callbacks, t.deps);
    expect(t.cutWithGemini).not.toHaveBeenCalled();
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
  });

  it("keeps the quick cut when Gemini gives nothing", async () => {
    const t = setup({ geminiKey: "k", gemini: null });
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown.map((l) => l.source)).toEqual(["captions-heuristic"]);
  });

  it("never swaps under saved changes: the new cut waits and the card asks", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut, cached: cachedChapters, edits: true });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(coarse) }), t.callbacks, t.deps);
    expect(t.shown.map((l) => l.source)).toEqual(["chapters"]);
    expect(t.offered).toHaveLength(1);
    expect(t.pendingSaved.at(-1)?.list.moves).toEqual(geminiCut.moves);
    expect(t.saved).toHaveLength(0);
  });

  it("uses the new cut after a yes, and forgets that it was waiting", async () => {
    const t = setup({ geminiKey: "k", gemini: geminiCut, cached: cachedChapters, edits: true, answer: true });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(coarse) }), t.callbacks, t.deps);
    await flush();
    expect(t.shown.at(-1)?.source).toBe("ai");
    expect(t.saved.at(-1)?.list.source).toBe("ai");
    expect(t.cleared).toEqual(["v"]);
  });

  it("remembers 'Keep mine' and neither asks nor pays again", async () => {
    const first = setup({ geminiKey: "k", gemini: geminiCut, cached: cachedChapters, edits: true, answer: false });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(coarse) }), first.callbacks, first.deps);
    await flush();
    expect(first.pendingSaved.at(-1)?.declined).toBe(true);
    expect(first.shown.map((l) => l.source)).toEqual(["chapters"]);

    const declined: PendingCut = { list: { moves: geminiCut.moves, source: "ai" }, ...header, declined: true };
    const again = setup({ geminiKey: "k", gemini: geminiCut, cached: cachedChapters, edits: true, pending: declined });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(coarse) }), again.callbacks, again.deps);
    expect(again.cutWithGemini).not.toHaveBeenCalled();
    expect(again.offered).toHaveLength(0);
  });

  it("asks again from the waiting cut without calling Gemini a second time", async () => {
    const waiting: PendingCut = { list: { moves: geminiCut.moves, source: "ai" }, ...header };
    const t = setup({ geminiKey: "k", gemini: geminiCut, cached: cachedChapters, edits: true, pending: waiting });
    await cutVideo("v", () => sources({ chapters: Promise.resolve(coarse) }), t.callbacks, t.deps);
    expect(t.cutWithGemini).not.toHaveBeenCalled();
    expect(t.offered).toHaveLength(1);
  });

  it("treats a remembered Gemini cut as final and asks nothing", async () => {
    const final: CachedCut = { list: { moves: geminiCut.moves, source: "ai" }, ...header, method: cacheSettings.method };
    const t = setup({ geminiKey: "k", gemini: geminiCut, cached: final });
    const read = vi.fn(() => sources());
    await cutVideo("v", read, t.callbacks, t.deps);
    expect(read).not.toHaveBeenCalled();
    expect(t.cutWithGemini).not.toHaveBeenCalled();
  });

  it("makes an AI cut from the older method again once a Gemini key is saved", async () => {
    const older: CachedCut = { list: { moves: cachedChapters.list.moves, source: "ai" }, ...header, method: 2 };
    const t = setup({ geminiKey: "k", gemini: geminiCut, cached: older });
    await cutVideo("v", () => sources(), t.callbacks, t.deps);
    expect(t.cutWithGemini).toHaveBeenCalledTimes(1);
    expect(t.shown.at(-1)?.moves).toEqual(geminiCut.moves);
  });
});

describe("better moves must not be worse", () => {
  const quick: CachedCut = {
    list: {
      source: "captions-heuristic",
      moves: Array.from({ length: 9 }, (_, i) => ({ name: `Stretch ${i + 1}`, start: i * 40, end: (i + 1) * 40 })),
    },
    ...header,
    method: cacheSettings.method,
  };
  const coarser: GeminiCut = {
    moves: Array.from({ length: 6 }, (_, i) => ({ name: `Part ${i + 1}`, start: i * 60, end: (i + 1) * 60 })),
    usage: { inputTokens: 1, outputTokens: 1 },
    requests: 1,
    route: "video",
  };

  it("counts a cut with fewer than 70% as many moves (talk not counted) as clearly coarser", () => {
    const m = (n: number, talk = 0) => [
      ...Array.from({ length: talk }, (_, i) => ({ name: "Talk", start: i, end: i + 1, kind: "talk" as const })),
      ...Array.from({ length: n }, (_, i) => ({ name: "M", start: 10 + i, end: 11 + i })),
    ];
    expect(clearlyCoarser(m(9), m(6))).toBe(true); // 0.67, the 5-minute stretch in the friction run
    expect(clearlyCoarser(m(9), m(7))).toBe(false);
    expect(clearlyCoarser(m(22), m(25))).toBe(false);
    expect(clearlyCoarser(m(3), m(1))).toBe(false); // too few to compare
    expect(clearlyCoarser(m(9, 2), m(6, 0))).toBe(true); // talk parts do not count either way
  });

  it("offers a coarser Gemini cut instead of swapping it in, and keeps it so it is not paid for again", async () => {
    const t = setup({ cached: quick, geminiKey: "k", gemini: coarser });
    await cutVideo("v", () => sources(), t.callbacks, t.deps);
    expect(t.shown).toEqual([quick.list]);
    expect(t.reasons).toEqual(["coarser"]);
    expect(t.offered[0].moves).toEqual(coarser.moves);
    expect(t.pendingSaved.at(-1)?.reason).toBe("coarser");
  });

  it("a coarser cut waiting for an answer is offered again without a new Gemini call; declined, it is not", async () => {
    const waiting = setup({ cached: quick, geminiKey: "k", gemini: coarser, pending: { list: { source: "ai", moves: coarser.moves }, ...header, reason: "coarser" } });
    await cutVideo("v", () => sources(), waiting.callbacks, waiting.deps);
    expect(waiting.cutWithGemini).not.toHaveBeenCalled();
    expect(waiting.reasons).toEqual(["coarser"]);
    const declined = setup({ cached: quick, geminiKey: "k", gemini: coarser, pending: { list: { source: "ai", moves: coarser.moves }, ...header, reason: "coarser", declined: true } });
    await cutVideo("v", () => sources(), declined.callbacks, declined.deps);
    expect(declined.cutWithGemini).not.toHaveBeenCalled();
    expect(declined.offered).toEqual([]);
  });

  it("taking the offered cut shows it; Keep mine remembers the no", async () => {
    const yes = setup({ cached: quick, geminiKey: "k", gemini: coarser, answer: true });
    await cutVideo("v", () => sources(), yes.callbacks, yes.deps);
    await new Promise((r) => setTimeout(r, 0));
    expect(yes.shown.at(-1)?.moves).toEqual(coarser.moves);
    const no = setup({ cached: quick, geminiKey: "k", gemini: coarser, answer: false });
    await cutVideo("v", () => sources(), no.callbacks, no.deps);
    await new Promise((r) => setTimeout(r, 0));
    expect(no.pendingSaved.at(-1)).toMatchObject({ declined: true, reason: "coarser" });
  });
});

describe("cutVideo: Gemini pieces filled from the quick cut (issue 100)", () => {
  const complete: GeminiCut = {
    moves: [
      { name: "Cat cow", start: 0, end: 200 },
      { name: "Downward dog", start: 200, end: 400 },
      { name: "Savasana", start: 400, end: 600 },
    ],
    usage: { inputTokens: 100, outputTokens: 10 },
    requests: 2,
    route: "video",
    filled: [],
  };
  const partial: GeminiCut = { ...complete, filled: [[300, 600]] };

  /** A fake Gemini cut that reads `quick` the way the real one does when a piece failed. */
  function gemini(t: ReturnType<typeof setup>, result: GeminiCut) {
    const seen: { quick?: unknown } = {};
    t.deps.cutWithGemini = vi.fn(async (args: { quick?: Promise<unknown> }) => {
      seen.quick = await args.quick;
      return result;
    }) as unknown as MovesDeps["cutWithGemini"];
    return seen;
  }

  it("passes the caption cut the card shows as the quick cut", async () => {
    const t = setup({ geminiKey: "k" });
    const seen = gemini(t, partial);
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.shown[0].source).toBe("captions-heuristic");
    expect(seen.quick).toEqual(t.shown[0].moves);
  });

  it("passes the chapters the card shows, not the caption cut", async () => {
    const t = setup({ geminiKey: "k" });
    const seen = gemini(t, partial);
    t.grace.resolve();
    await cutVideo("v", () => sources({ chapters: Promise.resolve(chapters), captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    // The chapters replace the caption cut on the card; Gemini gets what the card ended up showing.
    const quickOnCard = t.shown.filter((l) => l.source !== "ai").at(-1);
    expect(quickOnCard?.source).toBe("chapters");
    expect(seen.quick).toEqual(quickOnCard?.moves);
  });

  it("remembers a cut with filled pieces as partial, and a complete one as final", async () => {
    const t = setup({ geminiKey: "k" });
    gemini(t, partial);
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.saved.at(-1)).toMatchObject({ list: { source: "ai" }, partial: true });

    const u = setup({ geminiKey: "k" });
    gemini(u, complete);
    u.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), u.callbacks, u.deps);
    expect(u.saved.at(-1)?.list.source).toBe("ai");
    expect(u.saved.at(-1)).not.toHaveProperty("partial");
  });

  it("asks Gemini again on the next visit for a partial cut, with the remembered moves as the quick cut", async () => {
    const remembered: CachedCut = { list: { source: "ai", moves: partial.moves }, ...header, method: cacheSettings.method, partial: true };
    const t = setup({ geminiKey: "k", cached: remembered });
    const seen = gemini(t, complete);
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.deps.cutWithGemini).toHaveBeenCalledTimes(1);
    expect(seen.quick).toEqual(partial.moves);
    // Now complete: remembered as final.
    expect(t.saved.at(-1)).not.toHaveProperty("partial");
  });

  it("does not ask Gemini again for a complete remembered cut", async () => {
    const remembered: CachedCut = { list: { source: "ai", moves: complete.moves }, ...header, method: cacheSettings.method };
    const t = setup({ geminiKey: "k", cached: remembered });
    gemini(t, complete);
    expect(await cutVideo("v", () => sources(), t.callbacks, t.deps)).toBe("shown");
    expect(t.deps.cutWithGemini).not.toHaveBeenCalled();
  });

  it("a partial cut for a video with saved changes waits for the user's yes, still marked partial", async () => {
    const t = setup({ geminiKey: "k", edits: true });
    gemini(t, partial);
    t.grace.resolve();
    await cutVideo("v", () => sources({ captions: Promise.resolve(captions) }), t.callbacks, t.deps);
    expect(t.pendingSaved.at(-1)).toMatchObject({ partial: true });
  });
});

describe("cutVideo without a key on the measured videos (issue 108: rough chapters beat no list)", () => {
  const run = async (id: string, lines: CaptionLine[] = []) => {
    const sample = chapterSamples[id];
    const t = setup();
    t.grace.resolve();
    const details = Promise.resolve({ title: id, duration: sample.duration });
    const result = await cutVideo(id, () => sources({ details, chapters: Promise.resolve(sample.chapters), captions: Promise.resolve(lines) }), t.callbacks, t.deps);
    return { result, shown: t.shown };
  };

  it.each([
    ["Z46Q04AfAWQ", "intro / warm up / main workout / cool down"],
    ["_1vWvGfR0yc", "Warm Up / Workout (27 min) / Cool Down"],
    ["3qiBpMkaAMw", "Introduction and warm up / Circuit one / Intermission / Circuit two / Cool down"],
  ])("shows %s's chapters again when the captions name no moves (%s)", async (id) => {
    // Silent, or captions that name no move: the caption cut has nothing.
    const silent: CaptionLine[] = [{ index: 0, start: 5, text: "[Music]" }, { index: 1, start: 400, text: "[Music]" }];
    const { result, shown } = await run(id, silent);
    expect(result).toBe("shown");
    expect(shown).toHaveLength(1);
    expect(shown[0].source).toBe("chapters");
    expect(shown[0].moves.map((m) => m.name)).toEqual(chapterSamples[id].chapters.map((c) => c.title.trim()));
  });

  it("the Japanese video (VdOwkFOCExg) keeps its moves from the Japanese captions, not its 4 chapters", async () => {
    // The fixture holds only the first 6 minutes of captions, too sparse for all 22 minutes, so its lines are spread
    // over the whole video here; the real chapters stay. The full captions give 9 moves:
    // docs/experiments/quick-cut-languages/rough.json.
    const ja = captionSamples.ja;
    const full = chapterSamples.VdOwkFOCExg;
    const spread = ja.lines.map((line) => ({ ...line, start: (line.start * full.duration) / ja.duration }));
    const { result, shown } = await run("VdOwkFOCExg", spread);
    expect(result).toBe("shown");
    expect(shown.map((l) => l.source)).toEqual(["captions-heuristic"]);
    expect(shown[0].moves.map((m) => m.name)).toEqual(["スタート", "ダウンドッグ", "ねじり", "プランク", "サイドプランク"]);
  });

  it.each(["L_xrDAtykMI", "f3EiRou9p3o", "-Lqg9xZU9CA", "vNyJuQuuMC8", "L0Ji6oTAovo", "5RlayY0zT-E"])(
    "control %s: trusted chapters are shown exactly as before",
    async (id) => {
      const sample = chapterSamples[id];
      const { shown } = await run(id);
      expect(shown.map((l) => l.source)).toEqual(["chapters"]);
      expect(shown[0].moves).toEqual(movesFromChapters(sample.chapters, sample.duration));
    },
  );
});
