import { describe, expect, it } from "vitest";
import { weekText } from "./content";
import { isSetupUrl, isUnreadableList, parseImportInput, playlistPageUrl, readWeekPageHash, setupUrl, watchUrl, weekPageHash } from "./links";

const ID = "BPobdbmzY9o";
const LIST = "PLui6Eyny-UzzFckMa9jGU0HixjaQXhlpN";

describe("parseImportInput", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`],
    [`youtube.com/watch?v=${ID}&t=42s`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube.com/live/${ID}`],
    [ID],
  ])("reads one video from %s", (input) => {
    expect(parseImportInput(input)).toEqual({ kind: "video", videoId: ID });
  });

  it.each([
    [`https://www.youtube.com/playlist?list=${LIST}`],
    [`youtube.com/playlist?list=${LIST}`],
    [`https://music.youtube.com/playlist?list=${LIST}`],
  ])("reads a playlist from %s", (input) => {
    expect(parseImportInput(input)).toEqual({ kind: "playlist", listId: LIST });
  });

  it("reads a playlist from a video inside it, and keeps the video", () => {
    for (const input of [`https://www.youtube.com/watch?v=${ID}&list=${LIST}&index=3`, `https://youtu.be/${ID}?list=${LIST}`]) {
      expect(parseImportInput(input)).toEqual({ kind: "playlist", listId: LIST, videoId: ID });
    }
  });

  it("takes the video from a link inside a mix (a mix can never be read)", () => {
    expect(parseImportInput(`https://www.youtube.com/watch?v=${ID}&list=RD${ID}&start_radio=1`)).toEqual({ kind: "video", videoId: ID, fromMix: true });
    expect(parseImportInput(`https://www.youtube.com/playlist?list=RD${ID}`)).toEqual({ kind: "playlist", listId: `RD${ID}` });
  });

  it("refuses Shorts politely", () => {
    for (const input of [`https://www.youtube.com/shorts/${ID}`, `youtube.com/shorts/${ID}?feature=share`]) {
      expect(parseImportInput(input)).toEqual({ kind: "refused", problem: weekText.shorts });
    }
  });

  it.each([
    ["", weekText.empty],
    ["   ", weekText.empty],
    ["hello", weekText.notYouTube],
    ["https://vimeo.com/123456", weekText.notYouTube],
    [`https://notyoutube.com/watch?v=${ID}`, weekText.notYouTube],
    ["https://www.youtube.com/@yogawithadriene", weekText.noVideo],
    ["https://www.youtube.com/watch?v=short", weekText.noVideo],
  ])("gives a plain reason for %j", (input, problem) => {
    expect(parseImportInput(input)).toEqual({ kind: "refused", problem });
  });

  it("reads several links pasted at once, each video once, in order", () => {
    const two = "BPobdbmzY9o"; const three = "CRKmB-78elI";
    expect(parseImportInput(`https://youtu.be/${two}\nhttps://www.youtube.com/watch?v=${three}\n\nyoutu.be/${two}`)).toEqual({
      kind: "videos",
      videoIds: [two, three],
      skipped: 0,
    });
    expect(parseImportInput(`youtu.be/${two}\nnot a link\nhttps://www.youtube.com/shorts/${three}\nyoutube.com/watch?v=${three}&list=${LIST}`)).toEqual({
      kind: "videos",
      videoIds: [two, three],
      skipped: 2,
    });
    // Several on one line, separated by spaces or commas.
    expect(parseImportInput(`youtu.be/${two} youtu.be/${three}`)).toEqual({ kind: "videos", videoIds: [two, three], skipped: 0 });
    expect(parseImportInput(`youtu.be/${two}, youtu.be/${three}`)).toEqual({ kind: "videos", videoIds: [two, three], skipped: 0 });
    // One real video among blanks is just that video; nothing usable gives the first line's reason.
    expect(parseImportInput(`  youtu.be/${two}  `)).toEqual({ kind: "video", videoId: two });
    expect(parseImportInput("hello there")).toEqual({ kind: "refused", problem: weekText.notYouTube });
    expect(parseImportInput("my favourite yoga")).toEqual({ kind: "refused", problem: weekText.notYouTube });
  });

  it("knows the lists YouTube never shows as a page", () => {
    expect(isUnreadableList("RDBPobdbmzY9o")).toBe(true);
    expect(isUnreadableList("WL")).toBe(true);
    expect(isUnreadableList(LIST)).toBe(false);
  });

  it("marks a Set up address so the YouTube page knows to open ready to edit", () => {
    expect(setupUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}#unrush-setup`);
    expect(isSetupUrl(setupUrl(ID))).toBe(true);
    expect(isSetupUrl(`https://www.youtube.com/watch?v=${ID}#unrush-class=s1&i=0`)).toBe(false);
    expect(isSetupUrl("not a url")).toBe(false);
  });

  it("opens My Week on a day at an entry, and reads that back; junk is dropped", () => {
    expect(weekPageHash()).toBe("#my-week");
    expect(weekPageHash({ date: "2026-12-05", entry: "omx7v8" })).toBe("#my-week&date=2026-12-05&entry=omx7v8");
    expect(readWeekPageHash("#my-week&date=2026-12-05&entry=omx7v8")).toEqual({ date: "2026-12-05", entry: "omx7v8" });
    // A video saved to the Library (2026-12-06): the Library opens on it.
    expect(weekPageHash({ video: "dQw4w9WgXcQ" })).toBe("#my-week&video=dQw4w9WgXcQ");
    expect(readWeekPageHash("#my-week&video=dQw4w9WgXcQ")).toEqual({ video: "dQw4w9WgXcQ" });
    expect(readWeekPageHash("#my-week&video=bad")).toEqual({});
    expect(readWeekPageHash("#my-week")).toEqual({});
    expect(readWeekPageHash("#my-week&date=Saturday&entry=<b>")).toEqual({});
    expect(weekPageHash({ date: "soon" })).toBe("#my-week");
  });

  it("builds the addresses it reads", () => {
    expect(watchUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(playlistPageUrl(LIST)).toBe(`https://www.youtube.com/playlist?list=${LIST}&hl=en`);
  });
});
