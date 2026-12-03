import { describe, expect, it } from "vitest";
import { classText } from "./content";
import { classWatchUrl, parseVideoInput, readClassFragment, watchVideoId } from "./links";

const ID = "dQw4w9WgXcQ";

describe("parseVideoInput", () => {
  it.each([
    [ID],
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?v=${ID}&t=42s&list=PL123`],
    [`youtube.com/watch?v=${ID}`],
    [`  https://m.youtube.com/watch?feature=share&v=${ID}  `],
    [`https://youtu.be/${ID}`],
    [`https://youtu.be/${ID}?si=abc&t=10`],
    [`youtu.be/${ID}`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`http://www.youtube.com/live/${ID}?feature=share`],
  ])("reads the id from %s", (input) => {
    expect(parseVideoInput(input)).toEqual({ ok: true, videoId: ID });
  });

  it.each([
    ["", classText.empty],
    ["   ", classText.empty],
    ["hello", classText.notYouTube],
    ["https://vimeo.com/123456", classText.notYouTube],
    [`https://notyoutube.com/watch?v=${ID}`, classText.notYouTube],
    [`javascript:alert(1)//youtube.com/watch?v=${ID}`, classText.notYouTube],
    ["https://www.youtube.com/playlist?list=PL123", classText.playlistOnly],
    ["https://www.youtube.com/watch?v=short", classText.noVideoId],
    ["https://www.youtube.com/@somechannel", classText.noVideoId],
    ["https://youtu.be/", classText.noVideoId],
  ])("rejects %j clearly", (input, problem) => {
    expect(parseVideoInput(input)).toEqual({ ok: false, problem });
  });
});

describe("class address", () => {
  it("puts the class in the fragment and reads it back", () => {
    const url = classWatchUrl(ID, { classId: "c42", index: 3 });
    expect(url).toBe(`https://www.youtube.com/watch?v=${ID}#unrush-class=c42&i=3`);
    expect(readClassFragment(url)).toEqual({ classId: "c42", index: 3 });
    expect(readClassFragment({ href: url })).toEqual({ classId: "c42", index: 3 });
    expect(watchVideoId(url)).toBe(ID);
  });

  it("reads the class even when YouTube adds query parts or other fragment keys", () => {
    expect(readClassFragment(`https://www.youtube.com/watch?v=${ID}&t=5s#unrush=1.x&unrush-class=c1&i=0`)).toEqual({
      classId: "c1",
      index: 0,
    });
  });

  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}#`,
    `https://www.youtube.com/watch?v=${ID}#unrush-class=c1`,
    `https://www.youtube.com/watch?v=${ID}#unrush-class=c1&i=-1`,
    `https://www.youtube.com/watch?v=${ID}#unrush-class=c1&i=two`,
    `https://www.youtube.com/watch?v=${ID}#unrush-class=&i=1`,
    "not a url",
  ])("gives null for %s", (url) => {
    expect(readClassFragment(url)).toBeNull();
  });
});
