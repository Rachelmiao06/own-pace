import { describe, expect, it } from "vitest";
import {
  captionTracks,
  decodeEntities,
  needsPoToken,
  parseTimedText,
  parseTimedTextXml,
  pickCaptionTrack,
  sameOriginPath,
  type CaptionTrack,
  type DomParserLike,
} from "./timedtext";

// Shapes and times copied from real files fetched on 2026-12-02 (vNyJuQuuMC8); the words are rewritten.
const manualXml = `<?xml version="1.0" encoding="utf-8" ?><timedtext format="3">
<body>
<p t="350" d="2170">- Hello, everyone,\nwelcome to the mat.</p>
<p t="2520" d="4310">It&#39;s a 20-minute &amp; gentle practice,</p>
<p t="6830" d="2420">perfect for <i>beginners</i>.</p>
<p t="9250" d="2650"></p>
<p t="11900" d="1770">(soft music)</p>
</body>
</timedtext>`;

const autoXml = `<?xml version="1.0" encoding="utf-8" ?><timedtext format="3">
<head>
<ws id="0"/>
<wp id="1" ap="6" ah="20" av="100" rc="2" cc="40"/>
</head>
<body>
<w t="0" id="1" wp="1" ws="1"/>
<p t="280" d="5680" w="1"><s ac="0">what&#39;s</s><s t="160" ac="0"> up</s><s t="360" ac="0"> everyone</s></p>
<p t="1910" d="4050" w="1" a="1">
</p>
<p t="1920" d="6560" w="1"><s ac="0">let&#39;s</s><s t="680" ac="0"> begin</s></p>
<p t="9000" d="10" w="1"/>
<p t="9500" d="1000" w="1"><s ac="0">breathe</s></p>
</body>
</timedtext>`;

const legacyXml = `<?xml version="1.0" encoding="utf-8" ?><transcript>
<text start="0.5" dur="2.1">Tom &amp;amp; Jerry</text>
<text start="2.6" dur="1.9">line<br/>break</text>
</transcript>`;

describe("parseTimedTextXml", () => {
  it("reads format 3 lines from a person-written track, in seconds with fractions", () => {
    const lines = parseTimedTextXml(manualXml);
    expect(lines.map((line) => line.start)).toEqual([0.35, 2.52, 6.83, 11.9]);
    expect(lines[0]).toEqual({ index: 0, start: 0.35, text: "- Hello, everyone, welcome to the mat." });
    expect(lines[1].text).toBe("It's a 20-minute & gentle practice,");
    expect(lines[2].text).toBe("perfect for beginners.");
    expect(lines.map((line) => line.index)).toEqual([0, 1, 2, 3]);
  });

  it("joins the word elements of an auto-generated track and skips empty and self-closing lines", () => {
    const lines = parseTimedTextXml(autoXml);
    expect(lines).toEqual([
      { index: 0, start: 0.28, text: "what's up everyone" },
      { index: 1, start: 1.92, text: "let's begin" },
      { index: 2, start: 9.5, text: "breathe" },
    ]);
  });

  it("reads the older <text start dur> format and decodes double-escaped entities", () => {
    expect(parseTimedTextXml(legacyXml)).toEqual([
      { index: 0, start: 0.5, text: "Tom & Jerry" },
      { index: 1, start: 2.6, text: "line break" },
    ]);
  });

  it("returns nothing for an empty or unrelated body", () => {
    expect(parseTimedTextXml("")).toEqual([]);
    expect(parseTimedTextXml("<html><body>sorry</body></html>")).toEqual([]);
  });

  it("sorts lines by time and drops lines without a time", () => {
    const xml = `<timedtext><body><p t="5000">b</p><p>no time</p><p t="1000">a</p></body></timedtext>`;
    expect(parseTimedTextXml(xml).map((line) => line.text)).toEqual(["a", "b"]);
  });
});

describe("parseTimedText", () => {
  it("uses the regex parser when no DOMParser is given", () => {
    expect(parseTimedText(manualXml)).toEqual(parseTimedTextXml(manualXml));
  });

  it("falls back to the regex parser when DOMParser throws (YouTube's Trusted Types)", () => {
    const Throwing = class {
      parseFromString(): Document {
        throw new TypeError("This document requires 'TrustedHTML' assignment.");
      }
    } as unknown as DomParserLike;
    expect(parseTimedText(autoXml, Throwing)).toEqual(parseTimedTextXml(autoXml));
  });

  it("falls back to the regex parser when the XML does not parse", () => {
    const Broken = class {
      parseFromString(): Document {
        return { getElementsByTagName: (name: string) => (name === "parsererror" ? [{}] : []) } as unknown as Document;
      }
    } as unknown as DomParserLike;
    expect(parseTimedText(manualXml, Broken)).toEqual(parseTimedTextXml(manualXml));
  });

  // Node has no DOMParser; the real one was compared in Chrome on 2026-12-02 (same lines on 3 real files).
  it.skipIf(typeof DOMParser !== "function")("gives the same lines with a real DOMParser", () => {
    for (const xml of [manualXml, autoXml, legacyXml]) {
      expect(parseTimedText(xml, DOMParser)).toEqual(parseTimedTextXml(xml));
    }
  });
});

describe("decodeEntities", () => {
  it("decodes named, decimal and hex entities", () => {
    expect(decodeEntities("a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&#39; &#x2019;")).toBe(`a & b <c> "d" 'e' ’`);
  });
  it("decodes text escaped twice and leaves unknown entities alone", () => {
    expect(decodeEntities("it&amp;#39;s")).toBe("it's");
    expect(decodeEntities("&bogus; &#0;")).toBe("&bogus; &#0;");
  });
});

const track = (languageCode: string, kind?: string, query = ""): CaptionTrack => ({
  baseUrl: `https://www.youtube.com/api/timedtext?v=x&lang=${languageCode}${kind ? `&kind=${kind}` : ""}${query}`,
  languageCode,
  kind,
});

describe("captionTracks", () => {
  it("reads the track list from a player response and skips broken entries", () => {
    const response = {
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: [
            { baseUrl: "https://www.youtube.com/api/timedtext?a=1", languageCode: "en", kind: "asr" },
            { languageCode: "fr" },
            null,
            { baseUrl: "https://www.youtube.com/api/timedtext?b=1", languageCode: "de" },
          ],
        },
      },
    };
    expect(captionTracks(response)).toEqual([
      { baseUrl: "https://www.youtube.com/api/timedtext?a=1", languageCode: "en", kind: "asr" },
      { baseUrl: "https://www.youtube.com/api/timedtext?b=1", languageCode: "de", kind: undefined },
    ]);
  });
  it("returns nothing when the video has no captions", () => {
    expect(captionTracks({ playabilityStatus: { status: "OK" } })).toEqual([]);
    expect(captionTracks(null)).toEqual([]);
  });
});

describe("needsPoToken", () => {
  it("flags URLs whose exp parameter contains xpe or xpv (idea from yt-dlp)", () => {
    expect(needsPoToken("https://www.youtube.com/api/timedtext?v=x&exp=xpe")).toBe(true);
    expect(needsPoToken("https://www.youtube.com/api/timedtext?v=x&exp=xpv,xpe")).toBe(true);
    expect(needsPoToken("https://www.youtube.com/api/timedtext?v=x&exp=abc")).toBe(false);
    expect(needsPoToken("https://www.youtube.com/api/timedtext?v=x")).toBe(false);
  });
});

describe("pickCaptionTrack", () => {
  it("prefers a person-written English track over an auto-generated one", () => {
    const tracks = [track("en", "asr"), track("fr"), track("en")];
    expect(pickCaptionTrack(tracks, "en")).toBe(tracks[2]);
  });
  it("takes the auto-generated English track when it is the only one", () => {
    const tracks = [track("de"), track("en", "asr")];
    expect(pickCaptionTrack(tracks, "en")).toBe(tracks[1]);
  });
  it("matches regional English and skips tracks that need a token", () => {
    const tracks = [track("en", undefined, "&exp=xpe"), track("en-GB")];
    expect(pickCaptionTrack(tracks, "en")).toBe(tracks[1]);
  });
  it("returns null when there is no usable English track", () => {
    expect(pickCaptionTrack([track("fr"), track("en", "asr", "&exp=xpv")], "en")).toBeNull();
    expect(pickCaptionTrack([], "en")).toBeNull();
  });
});

describe("sameOriginPath", () => {
  it("keeps only the path and query of a YouTube URL", () => {
    expect(sameOriginPath("https://www.youtube.com/api/timedtext?v=x&fmt=srv3")).toBe("/api/timedtext?v=x&fmt=srv3");
    expect(sameOriginPath("/api/timedtext?v=x")).toBe("/api/timedtext?v=x");
  });
  it("refuses other hosts", () => {
    expect(sameOriginPath("https://evil.example/api/timedtext?v=x")).toBeNull();
    expect(sameOriginPath("https://notyoutube.com/api")).toBeNull();
  });
});
