import { describe, expect, it } from "vitest";
import { weekText } from "./content";
import { isUnreadableList, parseImportInput, playlistPageUrl, watchUrl } from "./links";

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
    [`https://www.youtube.com/watch?v=${ID}&list=${LIST}&index=3`],
    [`https://youtu.be/${ID}?list=${LIST}`],
    [`https://music.youtube.com/playlist?list=${LIST}`],
  ])("reads a playlist from %s", (input) => {
    expect(parseImportInput(input)).toEqual({ kind: "playlist", listId: LIST });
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

  it("knows the lists YouTube never shows as a page", () => {
    expect(isUnreadableList("RDBPobdbmzY9o")).toBe(true);
    expect(isUnreadableList("WL")).toBe(true);
    expect(isUnreadableList(LIST)).toBe(false);
  });

  it("builds the addresses it reads", () => {
    expect(watchUrl(ID)).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(playlistPageUrl(LIST)).toBe(`https://www.youtube.com/playlist?list=${LIST}&hl=en`);
  });
});
