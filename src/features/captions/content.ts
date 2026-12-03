// Settings for reading video data from YouTube, kept as data so a YouTube change is a one-line fix here.

export const captionsContent = {
  /** YouTube's own JSON endpoints, called from the page so they are same-origin. */
  endpoints: {
    /** Returns the "In this video" transcript panel: caption lines with start times. */
    transcriptPanel: "/youtubei/v1/get_panel?prettyPrint=false",
    /** Returns title and length for a video id. */
    player: "/youtubei/v1/player?prettyPrint=false",
    /** Returns the watch page data, which holds the chapter markers. */
    next: "/youtubei/v1/next?prettyPrint=false",
  },
  /**
   * Every request to YouTube gives up after this long (milliseconds), so one slow answer never keeps the card
   * waiting. On 2026-12-02 the slowest answer (the chapters) took about 0.6 s, and about 2.3 s on a throttled
   * connection (400 ms latency, 50 kB/s).
   */
  requestTimeoutMs: 6000,
  /**
   * If the transcript panel has not answered after this long, the backup caption route starts as well and the
   * first one with lines wins. The panel answered in 0.1 to 0.3 s in every test, 1.1 to 1.8 s throttled.
   */
  backupAfterMs: 2000,
  /**
   * The transcript panel waits at most this long for the video's track list (the Android player request), so it can
   * ask for the track in the spoken language (issue 111); after it, the panel asks for YouTube's default track.
   * The track list answered in about 0.2 to 0.5 s in checks on 2026-12-03 (ms).
   */
  trackWaitMs: 1500,
  /**
   * Opt-in trace for checking a real browser: with localStorage "unrush.debug" set to "1" on youtube.com, each
   * route's result (route name, line or chapter count, milliseconds) goes to the console. Never caption text.
   */
  debugKey: "unrush.debug",
  /** Name YouTube gives the transcript panel. The request is refused without it. */
  transcriptPanelId: "PAmodern_transcript_view",
  /** Sent as the client name and version. Used when the page's own version cannot be read. */
  clientName: "WEB",
  fallbackClientVersion: "2.20261202.00.00",
  /**
   * Second caption route (timedtext.ts), used only when the transcript panel gives no lines:
   * a player request as YouTube's Android app, which lists caption track URLs that work without a
   * token. Values from youtube-transcript-api and youtube-transcript-plus (both MIT), checked 2026-12-02.
   */
  timedTextClientName: "ANDROID",
  timedTextClientVersion: "20.10.38",
  /**
   * Which captions a non-English video is cut from (issue 111, docs/experiments/caption-language.md). true: English
   * captions the creator wrote, when there are any, else the video's own language. On 5 Japanese and Korean classes
   * the creator's English captions gave about twice as many moves (11 vs 6, 25 vs 12, 11 vs 0, 14 vs 6, 19 vs 9), but
   * the names are in English. false: always the video's own language (names in it, coarser cut).
   */
  preferWrittenEnglish: true,
  /** Asks YouTube for English labels and, where it has a choice, English text. */
  language: "en",
  /**
   * Most yoga videos have no creator chapters, only chapters YouTube generated itself
   * (30 of 36 videos checked on 2026-12-02). true: use those when the creator added none.
   * false: only chapters the creator typed into the description.
   */
  useAutoChapters: true,
  /**
   * true: when YouTube returns no chapters at all, read timestamps typed into the description
   * (videoDetails.shortDescription in the player response). See description-chapters.ts.
   */
  useDescriptionChapters: true,
  /** Marker lists in YouTube's data. Creator chapters always win. */
  creatorChaptersKey: "DESCRIPTION_CHAPTERS",
  autoChaptersKey: "AUTO_CHAPTERS",
  /** Removed from the tab title when the title has to come from the page. */
  tabTitleSuffix: " - YouTube",
};
