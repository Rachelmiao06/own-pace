import { describe, expect, it } from "vitest";
import {
  autoChaptersSample,
  creatorChaptersSample,
  noChaptersSample,
  playerSample,
  transcriptPanelSample,
} from "./fixtures/samples";
import {
  buildTranscriptParams,
  findClientVersion,
  parseChapters,
  parseTimestamp,
  parseTranscriptPanel,
  parseVideoDetails,
  titleFromTabTitle,
  toCaptionLines,
  videoIdFromUrl,
} from "./parse";

const keys = { creatorKey: "DESCRIPTION_CHAPTERS", autoKey: "AUTO_CHAPTERS" };

describe("videoIdFromUrl", () => {
  it("reads the id from a watch URL, with or without extra parameters", () => {
    expect(videoIdFromUrl("https://www.youtube.com/watch?v=vNyJuQuuMC8")).toBe("vNyJuQuuMC8");
    expect(videoIdFromUrl("https://www.youtube.com/watch?t=31s&v=yakkpjdt8B8&pp=abc")).toBe("yakkpjdt8B8");
  });

  it("returns null on pages that are not a video", () => {
    expect(videoIdFromUrl("https://www.youtube.com/")).toBeNull();
    expect(videoIdFromUrl("https://www.youtube.com/results?search_query=yoga")).toBeNull();
    expect(videoIdFromUrl("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(videoIdFromUrl("not a url")).toBeNull();
  });
});

describe("buildTranscriptParams", () => {
  it("matches the value YouTube itself sent for this video", () => {
    expect(buildTranscriptParams("vNyJuQuuMC8")).toBe("qgkPCgt2TnlKdVF1dU1DOBgB");
  });

  it("names a track the way YouTube's own continuation token does (3TtGXFdqihU, \".en\", 2026-12-03)", () => {
    expect(buildTranscriptParams("3TtGXFdqihU", ".en")).toBe("qgkUCgszVHRHWEZkcWloVRgBMgMuZW4=");
  });
});

describe("parseTimestamp", () => {
  it("reads minutes and hours", () => {
    expect(parseTimestamp("0:00")).toBe(0);
    expect(parseTimestamp("1:02")).toBe(62);
    expect(parseTimestamp(" 21:20 ")).toBe(1280);
    expect(parseTimestamp("1:02:03")).toBe(3723);
  });

  it("returns null for anything else", () => {
    expect(parseTimestamp("")).toBeNull();
    expect(parseTimestamp("2 seconds")).toBeNull();
  });
});

describe("parseTranscriptPanel", () => {
  it("returns every line in order, numbered from 0, across sections", () => {
    const lines = parseTranscriptPanel(transcriptPanelSample);
    expect(lines.map((line) => line.start)).toEqual([0, 7, 15, 62, 71, 77]);
    expect(lines.map((line) => line.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(lines[3]).toEqual({ index: 3, start: 62, text: "Exhale. Round. Inhale. Arch up." });
  });

  it("tidies stray spaces and does not treat chapter headers as lines", () => {
    const texts = parseTranscriptPanel(transcriptPanelSample).map((line) => line.text);
    expect(texts[1]).toBe("They get tight from a lot of sitting.");
    expect(texts.some((text) => text.startsWith("Chapter"))).toBe(false);
  });

  it("falls back to the visible time label when the jump target is missing", () => {
    const copy = structuredClone(transcriptPanelSample);
    const first = copy.content.engagementPanelSectionListRenderer.content.sectionListRenderer.contents[1]
      .itemSectionRenderer.contents[0].macroMarkersPanelItemViewModel;
    (first as { onTap?: unknown }).onTap = undefined;
    expect(parseTranscriptPanel(copy)[3].start).toBe(62);
  });

  it("returns an empty list for a video without captions, an error body or nothing at all", () => {
    expect(parseTranscriptPanel({ responseContext: {} })).toEqual([]);
    expect(parseTranscriptPanel({ error: { code: 400, status: "FAILED_PRECONDITION" } })).toEqual([]);
    expect(parseTranscriptPanel(null)).toEqual([]);
  });
});

describe("toCaptionLines", () => {
  it("drops lines without a time or without text and sorts the rest", () => {
    const lines = toCaptionLines([
      { start: 9, text: "second" },
      { start: null, text: "no time" },
      { start: 4, text: "   " },
      { start: 2, text: "first" },
    ]);
    expect(lines).toEqual([
      { index: 0, start: 2, text: "first" },
      { index: 1, start: 9, text: "second" },
    ]);
  });
});

describe("parseChapters", () => {
  it("reads the creator's chapters in seconds", () => {
    expect(parseChapters(creatorChaptersSample, { ...keys, useAuto: true })).toEqual([
      { title: "Intro", start: 0 },
      { title: "Warmup", start: 60 },
      { title: "Main Sequenz", start: 300 },
      { title: "Cool down", start: 1200 },
    ]);
  });

  it("uses YouTube's generated chapters only when allowed", () => {
    expect(parseChapters(autoChaptersSample, { ...keys, useAuto: true })).toEqual([
      { title: "Introduction", start: 0 },
      { title: "Standing posture awareness", start: 31.24 },
      { title: "Volcano pose and fold", start: 224.239 },
    ]);
    expect(parseChapters(autoChaptersSample, { ...keys, useAuto: false })).toEqual([]);
  });

  it("returns an empty list when the video has no chapters or the request failed", () => {
    expect(parseChapters(noChaptersSample, { ...keys, useAuto: true })).toEqual([]);
    expect(parseChapters(null, { ...keys, useAuto: true })).toEqual([]);
  });
});

describe("parseVideoDetails", () => {
  it("reads title and length, turning the length into a number", () => {
    expect(parseVideoDetails(playerSample, "yakkpjdt8B8")).toEqual({
      title: "Open Hips and Hamstrings: 20 Min Yoga for Better Mobility",
      duration: 1330,
    });
  });

  it("reads the creator name when there is one", () => {
    const response = { videoDetails: { videoId: "vNyJuQuuMC8", title: "Yoga", lengthSeconds: "1260", author: " Yoga  With Adriene " } };
    expect(parseVideoDetails(response, "vNyJuQuuMC8")).toEqual({ title: "Yoga", duration: 1260, author: "Yoga With Adriene" });
    expect(parseVideoDetails(playerSample, "yakkpjdt8B8")).not.toHaveProperty("author");
  });

  it("refuses details that belong to another video, and failed requests", () => {
    expect(parseVideoDetails(playerSample, "vNyJuQuuMC8")).toBeNull();
    expect(parseVideoDetails(null, "yakkpjdt8B8")).toBeNull();
  });
});

describe("findClientVersion", () => {
  it("finds the version inside inline script text", () => {
    expect(findClientVersion('ytcfg.set({"INNERTUBE_CLIENT_NAME":"WEB","INNERTUBE_CLIENT_VERSION":"2.20261202.00.00"});')).toBe(
      "2.20261202.00.00",
    );
    expect(findClientVersion("var x = 1;")).toBeNull();
  });
});

describe("titleFromTabTitle", () => {
  it("removes the site name and the unread counter", () => {
    expect(titleFromTabTitle("20 min Beginner Flow - YouTube", " - YouTube")).toBe("20 min Beginner Flow");
    expect(titleFromTabTitle("(3) 20 min Beginner Flow - YouTube", " - YouTube")).toBe("20 min Beginner Flow");
    expect(titleFromTabTitle("YouTube", " - YouTube")).toBe("YouTube");
  });
});
