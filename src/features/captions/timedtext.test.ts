import { describe, expect, it, vi } from "vitest";
import {
  captionTracks,
  decodeEntities,
  needsPoToken,
  parseTimedText,
  parseTimedTextXml,
  pickCaptionTrack,
  pickOwnTrack,
  fetchTimedTextCaptions,
  fetchTrackList,
  panelTrack,
  spokenLanguage,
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

// Track lists as the Android player request returned them on 2026-12-03 (baseUrls shortened).
const player = (tracks: Array<[string, string?]>, audio?: unknown, defaultAudioTrackIndex = 0): unknown => ({
  captions: {
    playerCaptionsTracklistRenderer: {
      captionTracks: tracks.map(([languageCode, kind]) => ({
        baseUrl: `https://www.youtube.com/api/timedtext?v=x&lang=${languageCode}`,
        languageCode,
        ...(kind ? { kind } : {}),
        vssId: `${kind === "asr" ? "a" : ""}.${languageCode}`,
      })),
      ...(audio ? { audioTracks: audio } : {}),
      defaultAudioTrackIndex,
    },
  },
});

describe("the video's own caption track (issue 102)", () => {
  it("Spanish class with only Spanish auto-captions (a376zRhSXXI): Spanish", () => {
    const p = player([["es", "asr"]], [{ captionTrackIndices: [0] }]);
    expect(spokenLanguage(p)).toBe("es");
    expect(pickOwnTrack(captionTracks(p), spokenLanguage(p), "en")?.languageCode).toBe("es");
  });

  it("French class with an English dub (SMz1dHXI-1w): the default audio track says French", () => {
    const p = player(
      [["en-US", "asr"], ["fr", "asr"]],
      [{ audioTrackId: "en-US.10" }, { audioTrackId: "fr-FR.4" }],
      1,
    );
    expect(spokenLanguage(p)).toBe("fr");
    expect(pickOwnTrack(captionTracks(p), spokenLanguage(p), "en")?.languageCode).toBe("fr");
  });

  it("Japanese class with 15 written translations and Japanese auto-captions (szQ2ujCZW1Y): Japanese", () => {
    const p = player(
      [["ar"], ["zh-Hant"], ["en"], ["fr"], ["de"], ["ja", "asr"], ["ko"], ["es"]],
      [{ audioTrackId: "en-US.10" }, { audioTrackId: "ja.4" }],
      1,
    );
    expect(spokenLanguage(p)).toBe("ja");
    expect(pickOwnTrack(captionTracks(p), spokenLanguage(p), "en")).toMatchObject({ languageCode: "ja", kind: "asr" });
  });

  it("a written track in the spoken language beats the auto-generated one", () => {
    const tracks: CaptionTrack[] = [track("de", "asr"), track("en"), track("de")];
    expect(pickOwnTrack(tracks, "de", "en")).toBe(tracks[2]);
  });

  it("unknown spoken language (two written tracks, no audio info, 7yPPjPFtje0): English as before", () => {
    const p = player([["zh-Hans"], ["en-CA"]], [{ captionTrackIndices: [0, 1] }]);
    expect(spokenLanguage(p)).toBeNull();
    expect(pickOwnTrack(captionTracks(p), spokenLanguage(p), "en")?.languageCode).toBe("en-CA");
  });

  it("skips own-language tracks that need a token, then falls back to English", () => {
    const tracks = [track("ko", "asr", "&exp=xpe"), track("en")];
    expect(pickOwnTrack(tracks, "ko", "en")).toBe(tracks[1]);
    expect(pickOwnTrack([], "ko", "en")).toBeNull();
  });
});

describe("the transcript panel's track (issue 111)", () => {
  it("Japanese class with English creator captions (B-Flow, 3TtGXFdqihU): the Japanese auto-captions, not English", () => {
    const p = player(
      [["ar"], ["zh-Hant"], ["en"], ["fr"], ["ja", "asr"], ["ko"]],
      [{ audioTrackId: "ja.4" }, { audioTrackId: "en-US.10" }],
    );
    expect(panelTrack(p, "en")).toBe("a.ja");
  });

  it("a written track in the spoken language beats its auto-captions", () => {
    const p = player([["de", "asr"], ["en"], ["de"]], [{ captionTrackIndices: [0, 1, 2] }]);
    // No audio id and one auto track: German is the spoken language.
    expect(panelTrack(p, "en")).toBe(".de");
    const q = player([["de", "asr"], ["en"], ["de"]], [{ audioTrackId: "de-DE.4" }]);
    expect(panelTrack(q, "en")).toBe(".de");
  });

  it("asks for nothing new when the video is English, its language is unknown, or it has no track in it", () => {
    expect(panelTrack(player([["en", "asr"], ["es"]], [{ audioTrackId: "en.4" }]), "en")).toBeUndefined();
    expect(panelTrack(player([["zh"], ["en"], ["ja"]], [{ captionTrackIndices: [0, 1, 2] }]), "en")).toBeUndefined();
    expect(panelTrack(player([["en"]], [{ audioTrackId: "ko.4" }]), "en")).toBeUndefined();
    expect(panelTrack(null, "en")).toBeUndefined();
  });
});

describe("fetchTrackList and the backup route sharing it (issue 111)", () => {
  const options = { playerUrl: "/youtubei/v1/player", clientName: "ANDROID", clientVersion: "1", language: "en" };
  const answer = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200 });

  it("gives the Android player answer for the video asked about, null for another video or a refusal", async () => {
    const own = { videoDetails: { videoId: "3TtGXFdqihU" }, ...(player([["ja", "asr"]], [{ audioTrackId: "ja.4" }]) as object) };
    vi.stubGlobal("fetch", vi.fn(async () => answer(own)));
    expect(await fetchTrackList("3TtGXFdqihU", options)).toEqual(own);
    expect(await fetchTrackList("otherVideo1", options)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })));
    expect(await fetchTrackList("3TtGXFdqihU", options)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("the backup route reads the given track list instead of asking again", async () => {
    const list = Promise.resolve({ videoDetails: { videoId: "a376zRhSXXI" }, ...(player([["es", "asr"]], [{ captionTrackIndices: [0] }]) as object) });
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(String(url));
      return new Response('<transcript><text start="1" dur="2">Hola</text></transcript>', { status: 200 });
    }));
    const lines = await fetchTimedTextCaptions("a376zRhSXXI", options, list);
    expect(lines.map((l) => l.text)).toEqual(["Hola"]);
    expect(calls).toEqual(["/api/timedtext?v=x&lang=es"]);
    vi.unstubAllGlobals();
  });
});

describe("spokenLanguage guards (issue 111, docs/experiments/caption-language.md)", () => {
  const withTitle = (p: unknown, title: string): unknown => ({ ...(p as object), videoDetails: { title } });

  it("an auto-dubbed video: the original audio track (\".4\") wins over the default one (tkQ6PRxNHck)", () => {
    const p = player([["en"], ["ja"], ["ja", "asr"]], [{ audioTrackId: "en-US.10" }, { audioTrackId: "ja.4" }], 0);
    expect(spokenLanguage(p)).toBe("ja");
  });

  it("Cantonese with auto-captions labelled Vietnamese (Master Leung, DyWJdV-Hz88): unknown, so English as before", () => {
    const p = withTitle(player([["zh"], ["en"], ["vi", "asr"]], [{ captionTrackIndices: [0, 1, 2] }]), "12式舒緩肩背僵硬｜拉筋治療運動｜12 Forms Exercise");
    expect(spokenLanguage(p)).toBeNull();
    expect(panelTrack(p, "en")).toBeUndefined();
  });

  it("a title in the auto-captions' own script, or in Latin letters, keeps their language", () => {
    expect(spokenLanguage(withTitle(player([["ja", "asr"]], [{ captionTrackIndices: [0] }]), "【寝たまま20分 夜ヨガ】"))).toBe("ja");
    expect(spokenLanguage(withTitle(player([["es", "asr"]], [{ captionTrackIndices: [0] }]), "Clase de YOGA DINÁMICO (30 minutos)"))).toBe("es");
    expect(spokenLanguage(withTitle(player([["zh", "asr"]], [{ captionTrackIndices: [0] }]), "八段锦完整动作练习"))).toBe("zh");
  });
});

describe("written English first (captionsContent.preferWrittenEnglish, issue 111)", () => {
  it("B-Flow (Japanese, English creator captions): the panel asks for .en, the track file reads it", () => {
    const p = player([["ar"], ["en"], ["fr"], ["ja", "asr"]], [{ audioTrackId: "ja.4" }]);
    expect(panelTrack(p, "en", true)).toBe(".en");
    expect(pickOwnTrack(captionTracks(p), spokenLanguage(p), "en", true)?.languageCode).toBe("en");
  });

  it("no written English track: the video's own language, as before", () => {
    const p = player([["es", "asr"]], [{ captionTrackIndices: [0] }]);
    expect(panelTrack(p, "en", true)).toBe("a.es");
    expect(pickOwnTrack(captionTracks(p), spokenLanguage(p), "en", true)?.languageCode).toBe("es");
  });

  it("English auto-captions alone do not count as written English", () => {
    const p = player([["en", "asr"], ["ko", "asr"]], [{ audioTrackId: "ko.4" }]);
    expect(panelTrack(p, "en", true)).toBe("a.ko");
  });
});
