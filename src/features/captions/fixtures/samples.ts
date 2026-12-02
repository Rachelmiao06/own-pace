// Small pieces of real YouTube responses captured on 2026-12-02 (video yakkpjdt8B8), used by the unit tests.
// The shape, keys, times and chapter titles are exactly as YouTube sent them; tracking fields were removed
// and the spoken caption text was replaced with short stand-in text.

/** From POST /youtubei/v1/get_panel: the first two sections, three lines each. */
export const transcriptPanelSample = {
  content: {
    engagementPanelSectionListRenderer: {
      content: {
        sectionListRenderer: {
          contents: [
            {
              itemSectionRenderer: {
                header: {
                  macroMarkersPanelItemViewModel: {
                    item: { timelineChapterViewModel: { title: "Chapter 1: Intro", style: "TIMELINE_VIEW_STYLE_MODERN", index: 0 } },
                    index: 0,
                    panelId: "PAmodern_transcript_view",
                    onTap: { innertubeCommand: { watchEndpoint: { videoId: "yakkpjdt8B8", continuePlayback: true, startTimeSeconds: 0 } } },
                  },
                },
                contents: [
                  line("0:00", 0, 1, "Welcome to your practice. Today is about the hip flexors."),
                  line("0:07", 7, 2, "They get tight   from a lot of sitting."),
                  line("0:15", 15, 3, "Grab blocks if you have them."),
                ],
              },
            },
            {
              itemSectionRenderer: {
                header: {
                  macroMarkersPanelItemViewModel: {
                    item: { timelineChapterViewModel: { title: "Chapter 2: Warmup", style: "TIMELINE_VIEW_STYLE_MODERN", index: 0 } },
                    index: 9,
                    panelId: "PAmodern_transcript_view",
                    onTap: { innertubeCommand: { watchEndpoint: { videoId: "yakkpjdt8B8", continuePlayback: true, startTimeSeconds: 60 } } },
                  },
                },
                contents: [
                  line("1:02", 62, 10, "Exhale. Round. Inhale. Arch up."),
                  line("1:11", 71, 11, "Exhale. Round."),
                  line("1:17", 77, 12, "Walk your hands forward. Child's pose."),
                ],
              },
            },
          ],
        },
      },
    },
  },
};

/** One transcript line exactly as it sits in the response. */
function line(timestamp: string, startTimeSeconds: number, index: number, simpleText: string) {
  return {
    macroMarkersPanelItemViewModel: {
      item: {
        timelineItemViewModel: {
          timestamp,
          contentItems: [
            {
              transcriptSegmentViewModel: {
                simpleText,
                style: "TIMELINE_VIEW_STYLE_MODERN_INLINE_TIMESTAMPS",
                timestamp,
                timestampUtf16Length: timestamp.length,
                textUtf16Length: simpleText.length,
              },
            },
          ],
          style: "TIMELINE_VIEW_STYLE_MODERN",
        },
      },
      index,
      panelId: "PAmodern_transcript_view",
      onTap: { innertubeCommand: { watchEndpoint: { videoId: "yakkpjdt8B8", continuePlayback: true, startTimeSeconds } } },
    },
  };
}

/** Wraps a marker list the way POST /youtubei/v1/next nests it. */
function nextResponse(markersMap: unknown[]) {
  return {
    playerOverlays: {
      playerOverlayRenderer: {
        decoratedPlayerBarRenderer: {
          decoratedPlayerBarRenderer: { playerBar: { multiMarkersPlayerBarRenderer: { markersMap } } },
        },
      },
    },
  };
}

function chapter(title: string, timeRangeStartMillis: number) {
  return { chapterRenderer: { title: { simpleText: title }, timeRangeStartMillis } };
}

/** Video yakkpjdt8B8: chapters the creator typed into the description. */
export const creatorChaptersSample = nextResponse([
  {
    key: "DESCRIPTION_CHAPTERS",
    value: {
      chapters: [chapter("Intro", 0), chapter("Warmup", 60000), chapter("Main Sequenz", 300000), chapter("Cool down", 1200000)],
    },
  },
]);

/** Video vNyJuQuuMC8 (first three of twelve): only chapters YouTube generated. */
export const autoChaptersSample = nextResponse([
  {
    key: "AUTO_CHAPTERS",
    value: {
      chapters: [chapter("Introduction", 0), chapter("Standing posture awareness", 31240), chapter("Volcano pose and fold", 224239)],
    },
  },
]);

/** Video uC2Q6KynZi8: a marker list that is not chapters at all, and nothing else. */
export const noChaptersSample = nextResponse([
  { key: "ANIMATION_ANNOTATION_MARKERS", value: { markers: [], trackingParams: "x" } },
]);

/** From POST /youtubei/v1/player. Note the length arrives as text. */
export const playerSample = {
  playabilityStatus: { status: "UNPLAYABLE" },
  videoDetails: {
    videoId: "yakkpjdt8B8",
    title: "Open Hips and Hamstrings: 20 Min Yoga for Better Mobility",
    lengthSeconds: "1330",
  },
};
