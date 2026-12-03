import { describe, expect, it } from "vitest";
import { popupContent } from "./content";
import { describePopup, readReply } from "./view";

describe("toolbar popup view", () => {
  it("on a YouTube video shows the switch in the page's state, with the title", () => {
    expect(describePopup({ on: true, title: "Yoga Morning Fresh" })).toEqual({
      mode: "video",
      on: true,
      title: "Yoga Morning Fresh",
      switchLabel: "Unrush on this video",
    });
    expect(describePopup({ on: false, title: "x" })).toMatchObject({ mode: "video", on: false });
  });

  it("anywhere else (no content script, YouTube without a video, junk) offers to find a video", () => {
    for (const answer of [undefined, null, {}, { on: "yes" }, "on", 1]) {
      expect(describePopup(answer)).toEqual({
        mode: "elsewhere",
        text: "Open a follow-along video on YouTube to start",
        findVideo: "Find a follow-along video",
      });
    }
  });

  it("keeps a reply without a title as a video with an empty title", () => {
    expect(readReply({ on: false })).toEqual({ on: false, title: "" });
  });

  it("searches YouTube for follow-along workouts (any kind, not only yoga) and opens the extension's own home page", () => {
    expect(new URL(popupContent.findVideoUrl).searchParams.get("search_query")).toBe("follow along workout");
    expect(new URL(popupContent.findVideoUrl).host).toBe("www.youtube.com");
    expect(popupContent.homePage).toBe("home.html");
  });
});
