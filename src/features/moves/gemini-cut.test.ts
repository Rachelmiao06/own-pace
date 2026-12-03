import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiError, type GeminiReply, type GeminiRequest } from "../../lib/gemini";
import { clock, cutWithGemini, joinPieces, piecesOf, placePiece, readParts, tidyParts, toSeconds, type GeminiCutDeps, type RawPart } from "./gemini-cut";
import { geminiSettings } from "./content";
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
});

describe("joinPieces", () => {
  it("makes one part of a part that runs across a join", () => {
    const joined = joinPieces([[part(0, "Welcome", "talk"), part(200, "Pigeon pose, right side")], [part(300, "Pigeon Pose right side"), part(360, "Cobra")]]);
    expect(joined.map((p) => p.name)).toEqual(["Welcome", "Pigeon pose, right side", "Cobra"]);
  });

  it("keeps a different part that starts at a join", () => {
    expect(joinPieces([[part(0, "A")], [part(300, "B")]])).toHaveLength(2);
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

  function deps(ask: (request: GeminiRequest) => Promise<GeminiReply>, withFrames = frames): GeminiCutDeps & { ask: ReturnType<typeof vi.fn> } {
    return { ask: vi.fn(ask), frames: async () => withFrames, sleep: async () => {} };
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

  it("does not wait for a timed-out piece a second time: it goes straight to the fallback", async () => {
    const d = deps(async (request) => {
      if (videoOf(request)) throw new GeminiError("timed out");
      return reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]);
    });
    const cut = await cutWithGemini({ ...args, duration: 200 }, d);
    expect(cut?.route).toBe("frames");
    expect(d.ask).toHaveBeenCalledTimes(2);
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
    expect(steps.map((s) => s[0])).toEqual(["start: pieces, seconds", "piece status", "give up: refused"]);
    expect(steps[1]).toEqual(["piece status", 429, 1]);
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

  it("uses only the fallback when asked to", async () => {
    const d = deps(async () => reply([{ start: "0:00", name: "A" }, { start: "1:00", name: "B" }]));
    const cut = await cutWithGemini({ ...args, duration: 200, framesOnly: true }, d);
    expect(cut?.route).toBe("frames");
    expect(d.ask).toHaveBeenCalledTimes(1);
  });
});
