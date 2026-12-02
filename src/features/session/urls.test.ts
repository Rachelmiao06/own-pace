import { describe, expect, it } from "vitest";
import { sessionText } from "./content";
import { parseLinks, parseVideoId, sessionWatchUrl } from "./urls";

const ID = "dQw4w9WgXcQ";

describe("parseVideoId", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}&t=95s`,
    `https://www.youtube.com/watch?t=95&v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}&list=PLabc123&index=4`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?t=30`,
    `https://youtu.be/${ID}?si=abcdef&t=1m2s`,
    `youtu.be/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://youtube.com/shorts/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}?start=10`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `  https://www.youtube.com/watch?v=${ID}  `,
    ID,
  ])("reads %s", (input) => {
    expect(parseVideoId(input)).toEqual({ ok: true, videoId: ID });
  });

  it.each([
    "https://vimeo.com/123456",
    "https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    "hello",
    "",
    "javascript:alert(1)",
    "ftp://youtube.com/watch?v=dQw4w9WgXcQ",
  ])("rejects non-YouTube input %s", (input) => {
    expect(parseVideoId(input)).toEqual({ ok: false, error: sessionText.notYouTube });
  });

  it("says a playlist-only link needs one video", () => {
    expect(parseVideoId("https://www.youtube.com/playlist?list=PLabc123")).toEqual({
      ok: false,
      error: sessionText.playlistOnly,
    });
  });

  it.each([
    "https://www.youtube.com/",
    "https://www.youtube.com/@yogawithadriene",
    "https://www.youtube.com/watch?v=short",
    "https://youtu.be/",
  ])("says a YouTube link without one video is not usable: %s", (input) => {
    expect(parseVideoId(input)).toEqual({ ok: false, error: sessionText.noVideoId });
  });
});

describe("parseLinks", () => {
  it("reads one link per line and reports the bad lines", () => {
    const text = [
      `https://youtu.be/${ID}`,
      "",
      "https://vimeo.com/1",
      "https://www.youtube.com/watch?v=abcdefghijk&t=3",
      "https://www.youtube.com/playlist?list=PL1",
    ].join("\n");
    expect(parseLinks(text)).toEqual({
      videoIds: [ID, "abcdefghijk"],
      errors: [
        { line: "https://vimeo.com/1", error: sessionText.notYouTube },
        { line: "https://www.youtube.com/playlist?list=PL1", error: sessionText.playlistOnly },
      ],
    });
  });

  it("finds a link among words and several links on one line", () => {
    expect(parseLinks(`Day 1: https://youtu.be/${ID} then youtu.be/abcdefghijk`).videoIds).toEqual([
      ID,
      "abcdefghijk",
    ]);
  });

  it("does not take an 11-letter word next to a link as an id", () => {
    expect(parseLinks(`morningyoga https://youtu.be/${ID}`).videoIds).toEqual([ID]);
  });

  it("handles Windows line endings and keeps duplicates (a video may be done twice)", () => {
    expect(parseLinks(`${ID}\r\n${ID}\r\n`).videoIds).toEqual([ID, ID]);
  });
});

describe("sessionWatchUrl", () => {
  it("builds the watch address with the session marker", () => {
    expect(sessionWatchUrl(ID, "s1", 2)).toBe(`https://www.youtube.com/watch?v=${ID}&unrush=s1&i=2`);
  });
});
