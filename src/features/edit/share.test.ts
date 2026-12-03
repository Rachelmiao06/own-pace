import { describe, expect, it } from "vitest";
import type { Move } from "../../shared/types";
import { editSettings } from "./content";
import { createVersion, duplicateStep, moveStep, playOrder, removeMove, setRounds, setSpeed } from "./engine";
import { decodeVersion, encodeVersion, readSharedVersion, shareUrl } from "./share";
import type { VideoVersion } from "./types";

const moves: Move[] = [
  { name: "Cat cow", start: 10, end: 40 },
  { name: "Downward dog", start: 40, end: 70.5 },
  { name: "Child's pose", start: 70.5, end: 100 },
];
const fresh = () => createVersion("vid1", moves);

const code = (version: VideoVersion): string => {
  const out = encodeVersion(version);
  if (!out.ok) throw new Error(out.problem);
  return out.text;
};
const roundTrip = (version: VideoVersion, list = moves) => decodeVersion(code(version), list, "vid1");
const describeSteps = (version: VideoVersion) =>
  version.steps.map(
    (s) => `${s.id}${s.copyOf ? `<${s.copyOf}` : ""} ${s.move.name}@${s.speed}${s.removed ? " x" : ""}`,
  );

describe("round trip", () => {
  it("gives back the plain cut exactly", () => {
    const result = roundTrip(fresh());
    expect(result).toEqual({ version: fresh(), dropped: [], added: [], fromShared: true });
  });

  it("is short and URL-safe", () => {
    const text = code(fresh());
    expect(text).toBe("2.2s-b4.b4-jl.jl-rs");
    expect(text).toMatch(/^[0-9a-z._-]+$/);
  });

  it("keeps order, removed moves and speeds", () => {
    let version = setSpeed(fresh(), 0, 0.75);
    version = setSpeed(version, 2, 1.25);
    version = removeMove(version, 1);
    version = moveStep(version, 2, 0);
    const result = roundTrip(version);
    expect(result.fromShared).toBe(true);
    expect(describeSteps(result.version)).toEqual([
      "s0 Child's pose@1.25",
      "s1 Cat cow@0.75",
      "s2 Downward dog@1 x",
    ]);
  });

  it("keeps a removed move's speed", () => {
    const result = roundTrip(removeMove(setSpeed(fresh(), 1, 1.25), 1));
    expect(result.version.steps[1]).toMatchObject({ removed: true, speed: 1.25 });
  });

  it("keeps copies, their own speed and place, even when a copy comes before its move", () => {
    let version = duplicateStep(fresh(), 1); // cat, dog, dog copy, child
    version = setSpeed(version, 2, 1.25);
    version = moveStep(version, 2, 0); // dog copy first
    version = duplicateStep(version, 0); // and a copy of the copy, removed
    version = removeMove(version, 1);
    expect(code(version)).toBe("2._1-6y._1-6z.2s-b4.b4-jl.jl-rs");
    const result = roundTrip(version);
    expect(describeSteps(result.version)).toEqual([
      "s0<s3 Downward dog@1.25",
      "s1<s3 Downward dog@1.25 x",
      "s2 Cat cow@1",
      "s3 Downward dog@1",
      "s4 Child's pose@1",
    ]);
  });

  it("keeps any speed from the slider, in at most two characters per step", () => {
    let version = setSpeed(fresh(), 0, 0.85);
    version = setSpeed(version, 1, 0.5);
    version = setSpeed(version, 2, 1.5);
    version = duplicateStep(version, 0);
    version = removeMove(setSpeed(version, 1, 0.95), 1);
    const text = code(version);
    expect(text).toBe("2.2s-b4-4q._0-5b.b4-jl-2s.jl-rs-8c");
    for (const part of text.split(".").slice(1)) expect(part.split("-").at(-1)?.length).toBeLessThanOrEqual(2);
    const result = roundTrip(version);
    expect(result.fromShared).toBe(true);
    expect(describeSteps(result.version)).toEqual([
      "s0 Cat cow@0.85",
      "s1<s0 Cat cow@0.95 x",
      "s2 Downward dog@0.5",
      "s3 Child's pose@1.5",
    ]);
  });

  it("clamps a speed out of range in a tampered code instead of refusing it", () => {
    // flags "zz" = 1295: removed, speed 6.47 -> 1.5. Flags "0": not removed, speed 0 -> 0.5.
    const result = decodeVersion("2.2s-b4-zz.b4-jl-0.jl-rs", moves, "vid1");
    expect(result.fromShared).toBe(true);
    expect(describeSteps(result.version)).toEqual(["s0 Cat cow@1.5 x", "s1 Downward dog@0.5", "s2 Child's pose@1"]);
  });

  it("still reads codes made before the slider (format 1, three speeds) unchanged", () => {
    const result = decodeVersion("1._1-4._1-5.2s-b4.b4-jl-3.jl-rs-1", moves, "vid1");
    expect(result.fromShared).toBe(true);
    expect(describeSteps(result.version)).toEqual([
      "s0<s3 Downward dog@1.25",
      "s1<s3 Downward dog@1.25 x",
      "s2 Cat cow@1",
      "s3 Downward dog@1 x",
      "s4 Child's pose@0.75 x",
    ]);
    // A link shared before the update still opens to the same edit.
    expect(decodeVersion("1.2s-b4.b4-jl.jl-rs", moves, "vid1").version).toEqual(fresh());
  });

  it("keeps two moves with the same times apart", () => {
    const twice: Move[] = [
      { name: "Side plank", start: 10, end: 40 },
      { name: "Side plank", start: 10, end: 40 },
    ];
    const version = duplicateStep(setSpeed(createVersion("vid1", twice), 1, 0.75), 1);
    const result = roundTrip(version, twice);
    expect(result.dropped).toEqual([]);
    expect(describeSteps(result.version)).toEqual(["s0 Side plank@1", "s1 Side plank@0.75", "s2<s1 Side plank@0.75"]);
  });

  it("shares an empty version", () => {
    const result = decodeVersion(code({ format: 2, videoId: "vid1", steps: [] }), moves, "vid1");
    expect(result.fromShared).toBe(true);
    expect(result.added).toEqual(moves);
  });
});

describe("a friend's cut that differs", () => {
  it("takes the friend's names and times when moves still match within the tolerance", () => {
    const friendCut: Move[] = [
      { name: "Cat-cow", start: 10.3, end: 39.8 },
      { name: "Down dog", start: 40.2, end: 70.4 },
      moves[2],
    ];
    const result = roundTrip(setSpeed(duplicateStep(fresh(), 0), 1, 0.75), friendCut);
    expect(result.dropped).toEqual([]);
    expect(describeSteps(result.version)).toEqual([
      "s0 Cat-cow@1",
      "s1<s0 Cat-cow@0.75",
      "s2 Down dog@1",
      "s3 Child's pose@1",
    ]);
    expect(result.version.steps[0].move).toEqual(friendCut[0]);
  });

  it("drops moves the friend's cut does not have, with their copies, and adds the friend's new moves", () => {
    const friendCut: Move[] = [moves[0], { name: "Plank", start: 40, end: 55 }, moves[2]];
    const result = roundTrip(duplicateStep(fresh(), 1), friendCut);
    expect(result.fromShared).toBe(true);
    expect(result.dropped.map((s) => `${s.id} ${s.move.start}-${s.move.end}`)).toEqual(["s1 40-70.5", "s2 40-70.5"]);
    expect(result.added).toEqual([friendCut[1]]);
    expect(result.version.steps.map((s) => s.move.name)).toEqual(["Cat cow", "Plank", "Child's pose"]);
  });
});

describe("too long to share", () => {
  it("refuses a version with too many moves", () => {
    const many: Move[] = Array.from({ length: editSettings.maxShareSteps + 1 }, (_, i) => ({
      name: `m${i}`,
      start: i,
      end: i + 1,
    }));
    const out = encodeVersion(createVersion("vid1", many));
    expect(out.ok).toBe(false);
    expect(!out.ok && out.problem).toContain("too long");
  });

  it("refuses a code longer than the limit, both making and reading it", () => {
    const long: Move[] = Array.from({ length: editSettings.maxShareSteps }, (_, i) => ({
      name: `m${i}`,
      start: 10000 + i * 100,
      end: 10000 + i * 100 + 99,
    }));
    const out = encodeVersion(createVersion("vid1", long));
    expect(out).toMatchObject({ ok: false });
    expect(shareUrl("vid1", createVersion("vid1", long))).toMatchObject({ ok: false });
    const read = decodeVersion("1." + "2s-b4.".repeat(400), moves, "vid1");
    expect(read.fromShared).toBe(false);
    expect(read.problem).toContain("too long");
  });
});

describe("garbage, old or tampered codes never crash", () => {
  it.each([
    ["empty", ""],
    ["not text", 42],
    ["null", null],
    ["another format", "9.2s-b4"],
    ["no format", "2s-b4.b4-jl"],
    ["a step with one time", "1.2s"],
    ["a step with too many parts", "1.2s-b4-2-2"],
    ["capital letters", "1.2S-B4"],
    ["a speed that does not exist", "1.2s-b4-z"],
    ["a negative time", "1.-2s-b4"],
    ["an empty step", "1.2s-b4..b4-jl"],
    ["a copy of a missing move", "1.2s-b4._5"],
    ["a copy with no number", "1._"],
    ["a huge number", "1.zzzzzzzzzzzz-b4"],
    ["spaces and symbols", "1.2s b4.<script>"],
    ["unicode", "1.２s-b4"],
  ])("ignores %s and gives the plain cut with a note", (_label, text) => {
    const result = decodeVersion(text, moves, "vid1");
    expect(result.fromShared).toBe(false);
    expect(result.version).toEqual(fresh());
    expect(result.dropped).toEqual([]);
    expect(result.problem).toBeTypeOf("string");
  });
});

describe("share link", () => {
  it("is a normal YouTube watch link with the version in the fragment", () => {
    const out = shareUrl("dQw4w9WgXcQ", removeMove(fresh(), 1));
    expect(out).toEqual({ ok: true, text: "https://www.youtube.com/watch?v=dQw4w9WgXcQ#unrush=2.2s-b4.b4-jl-5l.jl-rs" });
  });

  it("is read back from the link or a location, and decodes to the same edit", () => {
    const version = setSpeed(duplicateStep(fresh(), 2), 3, 0.75);
    const out = shareUrl("dQw4w9WgXcQ", version);
    if (!out.ok) throw new Error(out.problem);
    const read = readSharedVersion({ href: out.text });
    expect(read).toEqual({ videoId: "dQw4w9WgXcQ", code: code(version) });
    expect(readSharedVersion(out.text)).toEqual(read);
    const result = decodeVersion(read?.code, moves, read?.videoId);
    expect(result.version).toEqual({ ...version, videoId: "dQw4w9WgXcQ" });
  });

  it("finds the code among other fragment parts and other query parameters", () => {
    expect(readSharedVersion("https://www.youtube.com/watch?t=30&v=abc&list=x#foo=1&unrush=1.2s-b4")).toEqual({
      videoId: "abc",
      code: "1.2s-b4",
    });
  });

  it.each([
    ["no fragment", "https://www.youtube.com/watch?v=abc"],
    ["another fragment", "https://www.youtube.com/watch?v=abc#t=30"],
    ["no video id", "https://www.youtube.com/#unrush=1.2s-b4"],
    ["an empty code", "https://www.youtube.com/watch?v=abc#unrush="],
    ["not a link", "not a url"],
  ])("gives null for %s", (_label, link) => {
    expect(readSharedVersion(link)).toBeNull();
  });
});

describe("rounds", () => {
  it("shares a row with rounds as the move plus copies right after, which plays the same", () => {
    const v = setRounds(setSpeed(createVersion("vid1", moves), 1, 0.85), 1, 3);
    const code = encodeVersion(v);
    expect(code.ok).toBe(true);
    if (!code.ok) return;
    const back = decodeVersion(code.text, moves, "vid1");
    const play = (version: VideoVersion) => playOrder(moves, version).segments.map((s) => [s.start, s.speed]);
    expect(play(back.version)).toEqual(play(v));
  });
});
