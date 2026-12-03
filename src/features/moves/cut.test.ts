import { describe, expect, it, vi } from "vitest";
import type { CaptionLine, Chapter, MoveList } from "../../shared/types";
import type { CachedCut } from "./cache";
import { cacheSettings } from "./content";
import { cutVideo, type CutCallbacks, type CutHeader, type CutSources, type MovesDeps } from "./moves";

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

function setup(options: { cached?: CachedCut | null; key?: string | null; edits?: boolean; mayReplace?: boolean; ai?: unknown } = {}) {
  const shown: MoveList[] = [];
  const saved: CachedCut[] = [];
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
  };
  const callbacks: CutCallbacks = {
    show: (list) => void shown.push(list),
    mayReplace: async () => options.mayReplace ?? true,
    hasEdits: async () => options.edits ?? false,
    stale: () => false,
  };
  return { shown, saved, grace, deps, callbacks };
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
