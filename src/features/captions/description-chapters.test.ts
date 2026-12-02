// Descriptions below are made up for the tests; none is copied from a real video.
import { describe, expect, it } from "vitest";
import { cleanChapterTitle, descriptionFromPlayer, parseDescriptionChapters } from "./description-chapters";

const valid = `Gentle morning flow for stiff hips. Grab a block if you have one!

✨ Timestamps ✨
0:00 Intro & breath
1:45 - Cat cow
4:10 | Low lunge (right side)
7:30 – Pigeon pose
12:05 • Final rest

Subscribe for a new class every Sunday 🙏`;

describe("parseDescriptionChapters", () => {
  it("reads a valid list and cleans separators", () => {
    expect(parseDescriptionChapters(valid, 900)).toEqual([
      { title: "Intro & breath", start: 0 },
      { title: "Cat cow", start: 105 },
      { title: "Low lunge (right side)", start: 250 },
      { title: "Pigeon pose", start: 450 },
      { title: "Final rest", start: 725 },
    ]);
  });

  it("returns [] when the list does not start at 0:00", () => {
    const text = "0:30 Warm up\n3:00 Sun salutation\n8:00 Twists\n12:00 Savasana";
    expect(parseDescriptionChapters(text, 900)).toEqual([]);
  });

  it("returns [] with only two entries", () => {
    expect(parseDescriptionChapters("0:00 Start\n5:00 Stretch", 900)).toEqual([]);
  });

  it("reads hour timestamps", () => {
    const text = "00:00 Arrive\n25:00 Standing series\n59:59 Balance\n1:05:00 Floor work\n1:20:30 Rest";
    expect(parseDescriptionChapters(text, 5400).map((chapter) => chapter.start)).toEqual([
      0, 1500, 3599, 3900, 4830,
    ]);
  });

  it("ignores timestamps inside sentences", () => {
    const text = `Hold each pose for 1:30 and breathe slowly.
We skip the plank at 4:00 if your wrists hurt, then rest.
0:00 Welcome
2:00 Child's pose
6:00 Downward dog
Join the live class, doors open at 7:30`;
    expect(parseDescriptionChapters(text, 900)).toEqual([
      { title: "Welcome", start: 0 },
      { title: "Child's pose", start: 120 },
      { title: "Downward dog", start: 360 },
    ]);
  });

  it("returns [] when only sentences contain timestamps", () => {
    const text = "Hold for 1:30 each side.\nRest for 0:45 between rounds and repeat 3 times.";
    expect(parseDescriptionChapters(text, 900)).toEqual([]);
  });

  it("returns [] for duplicate times", () => {
    const text = "0:00 Intro\n3:00 Cat cow\n3:00 Cow cat\n6:00 Rest";
    expect(parseDescriptionChapters(text, 900)).toEqual([]);
  });

  it("returns [] for times out of order", () => {
    expect(parseDescriptionChapters("0:00 A\n6:00 B\n3:00 C", 900)).toEqual([]);
  });

  it("returns [] when a time is at or past the end of the video", () => {
    expect(parseDescriptionChapters("0:00 A\n3:00 B\n15:00 C", 900)).toEqual([]);
    expect(parseDescriptionChapters("0:00 A\n3:00 B\n14:00 C", 900)).toHaveLength(3);
  });

  it("returns [] when any chapter is shorter than 10 seconds, as YouTube does", () => {
    // B runs 3:00 to 3:09: 9 s.
    expect(parseDescriptionChapters("0:00 A\n3:00 B\n3:09 C\n6:00 D", 900)).toEqual([]);
    // Exactly 10 s is allowed.
    expect(parseDescriptionChapters("0:00 A\n3:00 B\n3:10 C\n6:00 D", 900)).toHaveLength(4);
    // The last chapter runs to the end of the video: 895 to 900 is 5 s.
    expect(parseDescriptionChapters("0:00 A\n3:00 B\n14:55 C", 900)).toEqual([]);
  });

  it("returns [] without a usable duration", () => {
    expect(parseDescriptionChapters(valid, 0)).toEqual([]);
    expect(parseDescriptionChapters(valid, Number.NaN)).toEqual([]);
  });

  it("reads titles written before the time", () => {
    const text = "Intro - 0:00\nMountain pose (2:15)\nTree pose | 5:40\nRest 9:00";
    expect(parseDescriptionChapters(text, 900)).toEqual([
      { title: "Intro", start: 0 },
      { title: "Mountain pose", start: 135 },
      { title: "Tree pose", start: 340 },
      { title: "Rest", start: 540 },
    ]);
  });

  it("accepts emoji bullets and bracketed times", () => {
    const text = "🧘 [0:00] Settle in\n🔥 (3:20) Core\n➡️ 6:00: Hip openers 🌿";
    expect(parseDescriptionChapters(text, 900).map((chapter) => chapter.title)).toEqual([
      "Settle in",
      "Core",
      "Hip openers",
    ]);
  });

  it("skips lines with a time but no title", () => {
    expect(parseDescriptionChapters("0:00\n0:00 A\n2:00 B\n4:00 C", 900)).toHaveLength(3);
  });

  it("handles Windows line endings and empty text", () => {
    expect(parseDescriptionChapters("0:00 A\r\n2:00 B\r\n4:00 C", 900)).toHaveLength(3);
    expect(parseDescriptionChapters("", 900)).toEqual([]);
  });
});

describe("cleanChapterTitle", () => {
  it("strips separators and emoji from both ends only", () => {
    expect(cleanChapterTitle(" - Warrior II – left | ")).toBe("Warrior II – left");
    expect(cleanChapterTitle("• 🌸 Cool down 🌸")).toBe("Cool down");
  });
});

describe("descriptionFromPlayer", () => {
  it("reads shortDescription for the matching video only", () => {
    const response = { videoDetails: { videoId: "abcdefghijk", shortDescription: "0:00 Hi" } };
    expect(descriptionFromPlayer(response, "abcdefghijk")).toBe("0:00 Hi");
    expect(descriptionFromPlayer(response, "zzzzzzzzzzz")).toBe("");
    expect(descriptionFromPlayer(null, "abcdefghijk")).toBe("");
    expect(descriptionFromPlayer({ videoDetails: {} }, "abcdefghijk")).toBe("");
  });
});
