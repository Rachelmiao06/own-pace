import { afterEach, describe, expect, it, vi } from "vitest";
import { GEMINI_MODEL, GeminiError, type GeminiReply, type GeminiRequest } from "../../lib/gemini";
import { clock, cutWithGemini, fillFromQuick, joinPieces, piecesOf, placePiece, readParts, readStoredPieces, tidyParts, toSeconds, type GeminiCutDeps, type RawPart, type StoredPieces } from "./gemini-cut";
import { cacheSettings, geminiSettings } from "./content";
import { parseStoryboardSpec, tilePlace } from "./storyboard";

const part = (start: number, name: string, kind: RawPart["kind"] = "move"): RawPart => ({ start, name, kind });
const usage = { inputTokens: 1000, outputTokens: 100 };
const reply = (moves: Array<{ start: string; name: string; kind?: string }>): GeminiReply => ({
  json: { moves: moves.map((m) => ({ end: "0:00", kind: "move", ...m })) },
  usage,
});

describe("times", () => {
  it("reads and writes clock times", () => {
    expect(clock(245)).toBe("4:05");
    expect(clock(3723)).toBe("1:02:03");
    expect(toSeconds("4:05")).toBe(245);
    expect(toSeconds("1:02:03")).toBe(3723);
    expect(toSeconds("245")).toBe(245);
    expect(toSeconds(12)).toBe(12);
    expect(toSeconds("soon")).toBeNaN();
    expect(toSeconds(undefined)).toBeNaN();
  });
});

describe("piecesOf", () => {
  it("cuts a video into 5-minute pieces and sends a short tail with the piece before", () => {
    expect(piecesOf(240)).toEqual([[0, 240]]);
    expect(piecesOf(900)).toEqual([[0, 300], [300, 600], [600, 900]]);
    expect(piecesOf(947)).toEqual([[0, 300], [300, 600], [600, 947]]);
    expect(piecesOf(1000)).toEqual([[0, 300], [300, 600], [600, 900], [900, 1000]]);
  });
});

describe("readParts", () => {
  it("keeps readable entries in time order and drops the rest", () => {
    const parts = readParts({
      moves: [
        { start: "1:00", name: "  Cat   cow ", kind: "move" },
        { start: "0:00", name: "Welcome", kind: "talk" },
        { start: "later", name: "Nope", kind: "move" },
        { start: "2:00", name: "", kind: "move" },
        { start: "2:30", name: "Rest", kind: "rest" },
        { start: "3:00", name: "Odd kind", kind: "dance" },
        null,
      ],
    });
    expect(parts).toEqual([part(0, "Welcome", "talk"), part(60, "Cat cow"), part(150, "Rest", "rest"), part(180, "Odd kind")]);
    expect(readParts({})).toEqual([]);
    expect(readParts(null)).toEqual([]);
  });
});

describe("placePiece", () => {
  it("keeps times already on the full video's clock and starts the piece at its own start", () => {
    expect(placePiece([part(303, "A"), part(400, "B")], 300, 600)).toEqual([part(300, "A"), part(400, "B")]);
  });

  it("shifts times given on the clip's own clock", () => {
    expect(placePiece([part(0, "A"), part(100, "B")], 300, 600)).toEqual([part(300, "A"), part(400, "B")]);
  });

  it("drops parts outside the piece", () => {
    expect(placePiece([part(300, "A"), part(650, "B")], 300, 600)).toEqual([part(300, "A")]);
  });

  it("leaves a first part that starts clearly after the piece's start where the model saw it", () => {
    expect(placePiece([part(340, "B"), part(400, "C")], 300, 600)).toEqual([part(340, "B"), part(400, "C")]);
  });
});

describe("joinPieces", () => {
  it("makes one part of a part that runs across a join", () => {
    const joined = joinPieces([[part(0, "Welcome", "talk"), part(200, "Pigeon pose, right side")], [part(300, "Pigeon Pose right side"), part(360, "Cobra")]], [0, 300]);
    expect(joined.map((p) => p.name)).toEqual(["Welcome", "Pigeon pose, right side", "Cobra"]);
  });

  it("keeps a different part that starts at a join", () => {
    expect(joinPieces([[part(0, "A")], [part(300, "B")]], [0, 300])).toHaveLength(2);
  });

  it("keeps side pairs across a join: different sides, or the same name at a real later start", () => {
    const sides = joinPieces([[part(0, "A"), part(240, "Lunge, right side")], [part(300, "Lunge, left side")]], [0, 300]);
    expect(sides.map((p) => p.name)).toEqual(["A", "Lunge, right side", "Lunge, left side"]);
    // The Marie Steffen case: the first side runs on past 10:00 and the second, same-named, side begins at 10:20.
    const second = joinPieces([[part(300, "A"), part(560, "Cossack ankle circles")], [part(620, "Cossack ankle circles"), part(700, "B")]], [300, 600]);
    expect(second.map((p) => p.start)).toEqual([300, 560, 620, 700]);
  });
});

describe("fillFromQuick", () => {
  it("takes the quick cut's parts inside the stretch, the running one starting it", () => {
    const quick = [
      { name: "Cat cow", start: 0, end: 280 },
      { name: "Child's pose", start: 280, end: 420, kind: "talk" as const },
      { name: "Cobra", start: 420, end: 650 },
    ];
    expect(fillFromQuick(quick, 300, 600)).toEqual([part(300, "Child's pose", "talk"), part(420, "Cobra")]);
    expect(fillFromQuick([], 300, 600)).toEqual([]);
  });
});

describe("readStoredPieces", () => {
  it("reads pieces kept for the same model and method, nothing else", () => {
    const pieces = { "0-300": [{ start: 0, name: "A", kind: "move" }], bad: [] };
    expect(readStoredPieces({ model: GEMINI_MODEL, method: cacheSettings.method, pieces })).toEqual({ "0-300": [part(0, "A")] });
    expect(readStoredPieces({ model: "older-model", method: cacheSettings.method, pieces })).toEqual({});
    expect(readStoredPieces({ model: GEMINI_MODEL, method: 1, pieces })).toEqual({});
    expect(readStoredPieces(null)).toEqual({});
  });
});

describe("tidyParts", () => {
  it("starts a move at the break in which the teacher explains it, not after it", () => {
    // Rachel, 2026-12-03: "next up, burpees…" belongs to Burpees, so removing Burpees removes its explanation too.
    const moves = tidyParts([part(0, "Intro", "talk"), part(20, "Air squats"), part(40, "Rest", "rest"), part(50, "Lunges"), part(70, "Rest", "rest"), part(80, "Burpees")], 110);
    expect(moves).toEqual([
      { name: "Intro", start: 0, end: 20, kind: "talk" },
      { name: "Air squats", start: 20, end: 40 },
      { name: "Lunges", start: 40, end: 70 },
      { name: "Burpees", start: 70, end: 110 },
    ]);
  });

  it("keeps a real rest as a part of its own, and a break at the very end with the part before it", () => {
    const moves = tidyParts([part(0, "Air squats"), part(40, "Rest", "rest"), part(100, "Lunges"), part(140, "Rest", "rest")], 150);
    expect(moves).toEqual([
      { name: "Air squats", start: 0, end: 40 },
      { name: "Rest", start: 40, end: 100 },
      { name: "Lunges", start: 100, end: 150 },
    ]);
  });

  it("joins a part under 20 seconds to the part before it", () => {
    const moves = tidyParts([part(0, "Downward dog"), part(60, "Step forward"), part(70, "Warrior one"), part(130, "Warrior two")], 200);
    expect(moves?.map((m) => [m.name, m.start])).toEqual([["Downward dog", 0], ["Warrior one", 70], ["Warrior two", 130]]);
  });

  it("does not call an exercise talk, and never marks every part as talk", () => {
    expect(tidyParts([part(0, "Welcome", "talk"), part(60, "Final relaxation", "talk")], 200)?.[1].kind).toBeUndefined();
    expect(tidyParts([part(0, "Welcome", "talk"), part(60, "Goodbye", "talk")], 200)?.every((m) => m.kind === undefined)).toBe(true);
    // Gemini named the opening "Talk" but marked it a move (no-talking stretch video, QA 2026-12-03): still talk.
    const talkAsMove = tidyParts([part(0, "Talk"), part(25, "Child to reach through"), part(85, "Thread needle hold")], 200);
    expect(talkAsMove?.map((m) => m.kind)).toEqual(["talk", undefined, undefined]);
    // Gemini's intro and outro talk parts are talk, never moves, even when they name a warm-up or workout (HIIT,
    // friction run 2026-12-03); a real relaxation at the end stays a move.
    const hiit = tidyParts([part(0, "Intro and warmup talk"), part(21, "Explain circuits and workout"), part(48, "Jumping jacks"), part(81, "Burpees"), part(130, "Wrap up")], 200);
    expect(hiit?.map((m) => m.kind)).toEqual(["talk", "talk", undefined, undefined, "talk"]);
    const yoga = tidyParts([part(0, "Welcome"), part(30, "Cat cow"), part(90, "Final relaxation")], 200);
    expect(yoga?.map((m) => m.kind)).toEqual(["talk", undefined, undefined]);
    // A named stretch at the start stays a move.
    expect(tidyParts([part(0, "Intro stretch"), part(60, "Lunges")], 200)?.[0].kind).toBeUndefined();
    // Talk words in the middle are left alone: only the opening and closing runs.
    expect(tidyParts([part(0, "Squats"), part(40, "Explain the next round"), part(80, "Lunges")], 200)?.[1].kind).toBeUndefined();
  });

  it("gives nothing when fewer than two moves are left", () => {
    expect(tidyParts([part(0, "Everything")], 600)).toBeNull();
    expect(tidyParts([], 600)).toBeNull();
  });
});

describe("storyboard", () => {
  // Built with join so this file holds nothing that looks like a typed-in colour (the token check reads every file).
  const level = (...fields: Array<string | number>): string => fields.join("#");
  const spec = [
    "https://i.ytimg.com/sb/abc/storyboard3_L$L/$N.jpg?sqp=xyz",
    level(48, 27, 100, 10, 10, 0, "default", "sighA"),
    level(80, 45, 122, 10, 10, 10000, "M$M", "sighB"),
    level(160, 90, 122, 5, 5, 10000, "M$M", "sighC"),
  ].join("|");

  it("reads the finest level and builds one address per sheet", () => {
    const board = parseStoryboardSpec(spec);
    expect(board).toMatchObject({ width: 160, height: 90, cols: 5, rows: 5, count: 122, intervalSeconds: 10 });
    expect(board?.sheets).toHaveLength(5);
    expect(board?.sheets[2]).toBe("https://i.ytimg.com/sb/abc/storyboard3_L2/M2.jpg?sqp=xyz&sigh=sighC");
  });

  it("gives null for anything unreadable", () => {
    expect(parseStoryboardSpec(undefined)).toBeNull();
    expect(parseStoryboardSpec("https://example.com")).toBeNull();
    expect(parseStoryboardSpec(`base|${level("a", "b", "c")}`)).toBeNull();
  });

  it("finds a thumbnail's sheet and place", () => {
    const board = parseStoryboardSpec(spec)!;
    expect(tilePlace(board, 0)).toEqual({ sheet: 0, x: 0, y: 0 });
    expect(tilePlace(board, 7)).toEqual({ sheet: 0, x: 320, y: 90 });
    expect(tilePlace(board, 26)).toEqual({ sheet: 1, x: 160, y: 0 });
  });
});

describe("cutWithGemini", () => {
  afterEach(() => vi.useRealTimers());
  const args = { apiKey: "secret-key", videoId: "abcdefghijk", title: "Stretch", author: "A teacher", duration: 600, captions: Promise.resolve([{ index: 0, start: 0, text: "hello and welcome" }]) };
  const frames = [0, 10, 20].map((seconds) => ({ seconds, jpegBase64: "QUJD" }));

  type TestDeps = GeminiCutDeps & { ask: ReturnType<typeof vi.fn>; store: { pieces: StoredPieces | null }; clock: { ms: number } };
  function deps(ask: (request: GeminiRequest) => Promise<GeminiReply>, withFrames = frames, remembered: StoredPieces | null = null): TestDeps {
    const store = { pieces: remembered };
    const clock = { ms: 0 };
    return {
      ask: vi.fn(ask),
      frames: async () => withFrames,
      // A wait moves the fake clock on, so the deadline rule can be tested without real time.
      sleep: async (ms) => void (clock.ms += ms),
      now: () => clock.ms,
      loadPieces: async () => ({ ...(store.pieces ?? {}) }),
      savePieces: async (_id, pieces) => void (store.pieces = pieces && { ...pieces }),
      store,
      clock,
    };
  }
  const videoOf = (request: GeminiRequest) => request.input.find((p) => p.type === "video") as Extract<GeminiRequest["input"][number], { type: "video" }> | undefined;

  it("sends 5-minute pieces side by side and joins the answers", async () => {
    const d = deps(async (request) => {
      const from = videoOf(request)?.startSeconds ?? 0;
      return from === 0
        ? reply([{ start: "0:00", name: "Welcome", kind: "talk" }, { start: "0:30", name: "Cat cow" }, { start: "4:00", name: "Pigeon, right side" }])
        : reply([{ start: "5:00", name: "Pigeon, right side" }, { start: "6:00", name: "Pigeon, left side" }, { start: "9:00", name: "Final rest" }]);
    });
    const cut = await cutWithGemini(args, d);
    expect(d.ask).toHaveBeenCalledTimes(2);
    expect(cut?.route).toBe("video");
    expect(cut?.requests).toBe(2);
    expect(cut?.usage).toEqual({ inputTokens: 2000, outputTokens: 200 });
    expect(cut?.moves.map((m) => [m.name, m.start, m.end])).toEqual([
      ["Welcome", 0, 30],
      ["Cat cow", 30, 240],
      ["Pigeon, right side", 240, 360],
      ["Pigeon, left side", 360, 540],
      ["Final rest", 540, 600],
    ]);
  });

  it("sends only the public link, the title, the channel and the length", async () => {
    const d = deps(async () => reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]));
    await cutWithGemini({ ...args, duration: 200 }, d);
    const request = d.ask.mock.calls[0][0] as GeminiRequest;
    expect(request.input).toEqual([
      { type: "video", url: "https://www.youtube.com/watch?v=abcdefghijk" },
      { type: "text", text: "Video title: Stretch\nChannel: A teacher\nLength: 3:20\n\nWatch the whole video and list its parts." },
    ]);
  });

  it("tries a busy server once more", async () => {
    let calls = 0;
    const d = deps(async () => {
      calls += 1;
      if (calls === 1) throw new GeminiError("busy", 503);
      return reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]);
    });
    const cut = await cutWithGemini({ ...args, duration: 200 }, d);
    expect(cut?.moves).toHaveLength(2);
    expect(cut?.requests).toBe(2);
  });

  it("tries a timed-out piece once more only while that try can end before the deadline", async () => {
    const d = deps(async (request) => {
      if (videoOf(request)) throw new GeminiError("timed out");
      return reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]);
    });
    const cut = await cutWithGemini({ ...args, duration: 200 }, d);
    expect(cut?.route).toBe("frames");
    expect(d.ask).toHaveBeenCalledTimes(3);
    // A piece that took its full 45 s to time out leaves no room for another try: straight to the fallback.
    const slow = deps(async (request) => {
      if (videoOf(request)) {
        slow.clock.ms += geminiSettings.pieceTimeoutMs;
        throw new GeminiError("timed out");
      }
      return reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]);
    });
    expect((await cutWithGemini({ ...args, duration: 200 }, slow))?.route).toBe("frames");
    expect(slow.ask).toHaveBeenCalledTimes(2);
  });

  it("through FlowQ's server (no key of the user's own) sends the install id and never tries the thumbnails", async () => {
    const d = deps(async (request) => {
      if (videoOf(request)) throw new GeminiError("no video", 400);
      return reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]);
    });
    const cut = await cutWithGemini({ ...args, apiKey: null, installId: "install-test-0000000", duration: 200 }, d);
    expect(cut).toBeNull();
    expect(d.ask).toHaveBeenCalledTimes(1);
    const sent = d.ask.mock.calls[0][0] as GeminiRequest;
    expect(sent.apiKey).toBeNull();
    expect(sent.installId).toBe("install-test-0000000");
  });

  it("falls back to thumbnails and captions when Google refuses the video link", async () => {
    const d = deps(async (request) => {
      if (videoOf(request)) throw new GeminiError("no video", 400);
      return reply([{ start: "0:00", name: "Welcome", kind: "talk" }, { start: "1:00", name: "Cat cow" }]);
    });
    const cut = await cutWithGemini({ ...args, duration: 200 }, d);
    expect(cut?.route).toBe("frames");
    const sent = (d.ask.mock.calls.at(-1)?.[0] as GeminiRequest).input;
    expect(sent.filter((p) => p.type === "image")).toHaveLength(3);
    expect(sent.at(-1)).toEqual({ type: "text", text: "Captions, each line with its time:\n[0:00] hello and welcome\n" });
  });

  it("does not try the fallback after a refused key or a used-up limit", async () => {
    for (const status of [401, 403, 429]) {
      const d = deps(async () => {
        throw new GeminiError("no", status);
      });
      expect(await cutWithGemini({ ...args, duration: 200 }, d)).toBeNull();
      expect(d.ask.mock.calls.every((call) => videoOf(call[0] as GeminiRequest))).toBe(true);
    }
  });

  it("stops at the first 429 (the free daily limit): no retry, no thumbnails, says why, traces numbers only", async () => {
    // Real Chrome, 2026-12-03: retrying a used-up limit and then the thumbnails kept the card waiting over 30 s.
    const d = deps(async () => {
      throw new GeminiError("limit", 429);
    });
    const refused: number[] = [];
    const steps: unknown[][] = [];
    const cut = await cutWithGemini(
      { ...args, duration: 200, onRefused: (status) => void refused.push(status), trace: (...step) => void steps.push(step) },
      d,
    );
    expect(cut).toBeNull();
    expect(d.ask).toHaveBeenCalledTimes(1);
    expect(refused).toEqual([429]);
    expect(steps.map((s) => s[0])).toEqual(["start: pieces, seconds", "piece: number, status, try", "give up: refused"]);
    expect(steps[1]).toEqual(["piece: number, status, try", 1, 429, 1]);
    // Never the key, never text.
    expect(JSON.stringify(steps)).not.toContain("secret-key");
    expect(steps.flat().every((x) => typeof x === "number" || /^[a-z :,]+$/.test(String(x)))).toBe(true);
  });

  it("gives up after the whole deadline when Google never answers, and says so", async () => {
    vi.useFakeTimers();
    const d = deps(() => new Promise<GeminiReply>(() => {}));
    let timedOut = 0;
    const result = cutWithGemini({ ...args, duration: 200, onTimeout: () => void (timedOut += 1) }, d);
    await vi.advanceTimersByTimeAsync(geminiSettings.totalTimeoutMs - 1);
    expect(timedOut).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBeNull();
    expect(timedOut).toBe(1);
    expect(geminiSettings.totalTimeoutMs).toBeLessThanOrEqual(60_000);
  });

  it("gives null, never an error, when everything fails or the length is unknown", async () => {
    const failing = deps(async () => {
      throw new Error("boom");
    }, []);
    expect(await cutWithGemini(args, failing)).toBeNull();
    expect(await cutWithGemini({ ...args, duration: 0 }, failing)).toBeNull();
  });

  describe("when one piece fails", () => {
    // 15 minutes: three pieces, 0-5, 5-10, 10-15 min.
    const long = { ...args, duration: 900 };
    const answers: Record<number, GeminiReply> = {
      0: reply([{ start: "0:00", name: "Welcome", kind: "talk" }, { start: "0:40", name: "Cat cow" }, { start: "2:30", name: "Child's pose" }]),
      300: reply([{ start: "5:00", name: "Downward dog" }, { start: "7:00", name: "Low lunge, right side" }, { start: "8:30", name: "Low lunge, left side" }]),
      600: reply([{ start: "10:00", name: "Pigeon pose" }, { start: "12:00", name: "Savasana" }]),
    };
    const fromOf = (request: GeminiRequest): number => videoOf(request)?.startSeconds ?? 0;
    const failMiddle = (times: number, status = 503) => {
      let failures = 0;
      return async (request: GeminiRequest) => {
        if (fromOf(request) === 300 && failures < times) {
          failures += 1;
          throw new GeminiError("busy", status);
        }
        return answers[fromOf(request)];
      };
    };

    it("keeps the good pieces and tries only the failed one again; it then succeeds", async () => {
      const steps: unknown[][] = [];
      const d = deps(failMiddle(1, 0));
      const cut = await cutWithGemini({ ...long, trace: (...step) => void steps.push(step) }, d);
      expect(cut?.route).toBe("video");
      expect(d.ask.mock.calls.map((c) => fromOf(c[0] as GeminiRequest)).sort((a, b) => a - b)).toEqual([0, 300, 300, 600]);
      expect(cut?.requests).toBe(4);
      expect(cut?.filled).toEqual([]);
      expect(cut?.moves.map((m) => m.name)).toEqual(["Welcome", "Cat cow", "Child's pose", "Downward dog", "Low lunge, right side", "Low lunge, left side", "Pigeon pose", "Savasana"]);
      // Paid for usage only: three good answers.
      expect(cut?.usage).toEqual({ inputTokens: 3000, outputTokens: 300 });
      // Every piece from Gemini: the remembered pieces are forgotten (the cut itself is remembered).
      expect(d.store.pieces).toBeNull();
      // Each piece's status, numbers only.
      expect(steps.filter((s) => s[0] === "piece: number, status, try").map((s) => s.slice(1))).toEqual(
        expect.arrayContaining([[2, 0, 1], [2, 200, 2], [1, 200, 1], [3, 200, 1]]),
      );
      expect(steps.find((s) => s[0] === "pieces: total, remembered, asked, retried, filled")?.slice(1)).toEqual([3, 0, 4, 1, 0]);
      expect(steps.flat().every((x) => typeof x === "number" || /^[a-z :,]+$/.test(String(x)))).toBe(true);
    });

    it("fills a piece that fails twice from the quick cut, marks the stretch, and keeps the good pieces", async () => {
      const d = deps(failMiddle(2));
      const quick = Promise.resolve([
        { name: "Child's pose", start: 120, end: 330 },
        { name: "Plank", start: 330, end: 480 },
        { name: "Cobra", start: 480, end: 900 },
      ]);
      const refused: number[] = [];
      const cut = await cutWithGemini({ ...long, quick, onRefused: (s) => void refused.push(s) }, d);
      expect(cut?.route).toBe("video");
      expect(cut?.requests).toBe(4);
      expect(cut?.filled).toEqual([[300, 600]]);
      expect(cut?.moves.map((m) => [m.name, m.start])).toEqual([
        ["Welcome", 0],
        ["Cat cow", 40],
        // Gemini's part before the join and the quick cut's part running at 5:00 have the same name: one part.
        ["Child's pose", 150],
        ["Plank", 330],
        ["Cobra", 480],
        ["Pigeon pose", 600],
        ["Savasana", 720],
      ]);
      expect(refused).toEqual([]);
      // The two good pieces are remembered, so a later try asks only for the missing one.
      expect(Object.keys(d.store.pieces ?? {}).sort()).toEqual(["0-300", "600-900"]);
      const again = deps(async (request) => answers[fromOf(request)], frames, d.store.pieces);
      const second = await cutWithGemini(long, again);
      expect(again.ask.mock.calls.map((c) => fromOf(c[0] as GeminiRequest))).toEqual([300]);
      expect(second?.requests).toBe(1);
      expect(second?.filled).toEqual([]);
      expect(second?.usage).toEqual({ inputTokens: 1000, outputTokens: 100 });
      expect(second?.moves.map((m) => m.name)).toContain("Downward dog");
    });

    it("fills from the caption cut when no quick cut is given, and tries a 429 once more only while another piece got through", async () => {
      const d = deps(failMiddle(2, 429));
      const cut = await cutWithGemini(long, d);
      // The middle piece got its one retry (another piece was through), then its stretch came from the captions,
      // which have nothing there: the part before the join runs on.
      expect(d.ask.mock.calls.filter((c) => fromOf(c[0] as GeminiRequest) === 300)).toHaveLength(2);
      expect(cut?.filled).toEqual([[300, 600]]);
      expect(cut?.moves.map((m) => [m.name, m.start, m.end])).toContainEqual(["Child's pose", 150, 600]);
    });

    it("falls back as before when every piece fails", async () => {
      // Busy everywhere: each piece is tried twice, then the thumbnails fallback is used.
      const busy = deps(async (request) => {
        if (videoOf(request)) throw new GeminiError("busy", 503);
        return reply([{ start: "0:00", name: "A" }, { start: "5:00", name: "B" }]);
      });
      const cut = await cutWithGemini(long, busy);
      expect(cut?.route).toBe("frames");
      expect(cut?.filled).toEqual([]);
      expect(busy.ask).toHaveBeenCalledTimes(7);
      expect(busy.store.pieces).toBeNull();
      // The daily limit everywhere: no retry, no fallback, the card is told 429.
      const limit = deps(async () => {
        throw new GeminiError("limit", 429);
      });
      const refused: number[] = [];
      expect(await cutWithGemini({ ...long, onRefused: (s) => void refused.push(s) }, limit)).toBeNull();
      expect(limit.ask).toHaveBeenCalledTimes(3);
      expect(refused).toEqual([429]);
    });

    it("makes one part of a move across a join, and keeps the two sides of a move split by a join", async () => {
      const d = deps(async (request) =>
        fromOf(request) === 0
          ? reply([{ start: "0:00", name: "Cat cow" }, { start: "3:30", name: "Pigeon pose" }])
          : fromOf(request) === 300
            ? reply([{ start: "5:00", name: "Pigeon Pose" }, { start: "6:00", name: "Lizard, right side" }, { start: "9:00", name: "Cossack squat" }])
            : reply([{ start: "10:20", name: "Cossack squat" }, { start: "12:00", name: "Lizard, left side" }]),
      );
      const cut = await cutWithGemini(long, d);
      expect(cut?.moves.map((m) => [m.name, m.start])).toEqual([
        ["Cat cow", 0],
        ["Pigeon pose", 210],
        ["Lizard, right side", 360],
        ["Cossack squat", 540],
        // The model saw a new start at 10:20: the second side, not the same part again.
        ["Cossack squat", 620],
        ["Lizard, left side", 720],
      ]);
    });
  });

  it("uses only the fallback when asked to", async () => {
    const d = deps(async () => reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]));
    const cut = await cutWithGemini({ ...args, duration: 200, framesOnly: true }, d);
    expect(cut?.route).toBe("frames");
    expect(d.ask).toHaveBeenCalledTimes(1);
  });
});
