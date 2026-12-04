// Reads everything we need about the video on the current YouTube watch page.
//
// How: three requests to YouTube's own JSON endpoints, made from the page (same origin), keyed
// only by the video id in the address bar. Nothing is read from data embedded in the first HTML,
// because YouTube is a single-page app and that data goes stale after moving to another video.
// Nothing here needs page variables, so it works from the content script's isolated world.
//
// Tried and rejected on 2026-12-02: fetching the WEB player's caption track baseUrl (empty body without a
// proof-of-origin token) and /youtubei/v1/get_transcript (400 "Precondition check failed").
// Backup route: the ANDROID player's caption track file (timedtext.ts), only when the panel gives nothing.
import type { CaptionLine, Chapter, VideoData } from "../../shared/types";
import { captionsContent } from "./content";
import { descriptionFromPlayer, parseDescriptionChapters } from "./description-chapters";
import {
  buildTranscriptParams,
  findClientVersion,
  parseChapters,
  parseTranscriptPanel,
  parseVideoDetails,
  titleFromTabTitle,
  videoIdFromUrl,
} from "./parse";
import { captionTracks, fetchTimedTextCaptions, fetchTrackList, panelTrack, type TimedTextOptions } from "./timedtext";

export { videoIdFromUrl } from "./parse";

const { endpoints } = captionsContent;

/** The client version YouTube's own page uses, read from inline script text (page variables are out of reach). */
function clientVersion(): string {
  for (const script of document.querySelectorAll("script:not([src])")) {
    const version = findClientVersion(script.textContent ?? "");
    if (version) return version;
  }
  return captionsContent.fallbackClientVersion;
}

/** Opt-in trace (see `debugKey`): route names, counts and times only. Off unless the user switched it on. */
function trace(...parts: unknown[]): void {
  try {
    if (localStorage.getItem(captionsContent.debugKey) === "1") console.debug("[unrush]", ...parts);
  } catch {
    // No storage on this page: no trace.
  }
}

const since = (t0: number): string => `${Math.round(performance.now() - t0)} ms`;

/** POSTs to one YouTube endpoint. Returns null instead of throwing (or after `requestTimeoutMs`), so one slow or failed request does not hold up the rest. */
async function post(url: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  try {
    const timeout = AbortSignal.timeout(captionsContent.requestTimeoutMs);
    const response = await fetch(url, {
      method: "POST",
      // No cookies: the request is the same whether or not the user is signed in,
      // and nothing about the user's account is sent.
      credentials: "omit",
      headers: { "content-type": "application/json" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      body: JSON.stringify({
        context: {
          client: {
            clientName: captionsContent.clientName,
            clientVersion: clientVersion(),
            hl: captionsContent.language,
          },
        },
        ...body,
      }),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Empty when the video has no captions, and also when both routes are refused, changed or too slow.
 * First the transcript panel, in the video's own language when it has a track in it (`panelTrack`). The caption track file (timedtext.ts) is the backup: it starts as soon as the
 * panel gives no lines, or after `backupAfterMs` if the panel has not answered yet, so a slow panel costs
 * at most that long. The first route with lines wins and the other is stopped.
 * Reading YouTube's on-page transcript panel was tried and dropped, because after moving to
 * another video it can still hold the previous video's lines.
 */
function readCaptions(videoId: string): { lines: Promise<CaptionLine[]>; tracks: Promise<number> } {
  const stopBackup = new AbortController();
  const t0 = performance.now();
  const trackOptions: TimedTextOptions = {
    playerUrl: endpoints.player,
    clientName: captionsContent.timedTextClientName,
    clientVersion: captionsContent.timedTextClientVersion,
    language: captionsContent.language,
    timeoutMs: captionsContent.requestTimeoutMs,
    preferWritten: captionsContent.preferWrittenEnglish,
  };
  // The video's track list (issue 111): the panel asks for the track in the spoken language, and the backup route
  // reads its file. The panel waits for it at most `trackWaitMs`, then asks for YouTube's default track.
  const trackList = fetchTrackList(videoId, trackOptions);
  const panelTrackList = Promise.race([trackList, new Promise<null>((resolve) => setTimeout(() => resolve(null), captionsContent.trackWaitMs))]);
  const tracks = trackList.then((list) => captionTracks(list).length);
  const lines = new Promise<CaptionLine[]>((resolve) => {
    let running = 0;
    let backupStarted = false;
    let finished = false;
    const settle = (lines: CaptionLine[]): void => {
      if (finished) return;
      running -= 1;
      if (lines.length > 0 || (backupStarted && running === 0)) {
        finished = true;
        clearTimeout(timer);
        stopBackup.abort();
        resolve(lines);
      } else if (!backupStarted) {
        startBackup();
      }
    };
    const startBackup = (): void => {
      if (backupStarted || finished) return;
      backupStarted = true;
      trace("captions: backup route (Android track file) started", since(t0));
      running += 1;
      void fetchTimedTextCaptions(videoId, { ...trackOptions, signal: stopBackup.signal }, trackList).then((lines) => {
        trace("captions: backup route gave", lines.length, "lines", since(t0));
        settle(lines);
      });
    };
    const timer = setTimeout(startBackup, captionsContent.backupAfterMs);
    running += 1;
    // The panel is asked for the track in the video's own language when the track list names one (issue 111),
    // else for YouTube's default track.
    void panelTrackList
      .then((list) => {
        const track = panelTrack(list, captionsContent.language, captionsContent.preferWrittenEnglish);
        trace("captions: transcript panel asked for", track ?? "the default track", since(t0));
        return post(endpoints.transcriptPanel, {
          panelId: captionsContent.transcriptPanelId,
          params: buildTranscriptParams(videoId, track),
        });
      })
      .then(parseTranscriptPanel)
      .then((lines) => {
        trace("captions: transcript panel gave", lines.length, "lines", since(t0));
        settle(lines);
      });
  });
  return { lines, tracks };
}

/** The parts of a video's data, each arriving on its own, so the fastest can be used first. */
export interface VideoSources {
  videoId: string;
  /** Title, creator and length. Never rejects: falls back to the tab title and the page's `<video>` length. */
  details: Promise<{ title: string; author?: string; duration: number }>;
  /** Creator chapters, YouTube's auto chapters, then description timestamps. Empty when there are none. */
  chapters: Promise<Chapter[]>;
  /** Caption lines. Empty when there are none (or they could not be read in time). */
  captions: Promise<CaptionLine[]>;
  /** How many caption tracks YouTube lists (0 when none, or when the list could not be read): with no lines, tells
   * "no captions" from "captions that could not be read" (issue 111). */
  captionTracks: Promise<number>;
}

/**
 * Starts all requests for one video at once and hands back each part as its own promise.
 * None of them rejects; each request gives up after `requestTimeoutMs`.
 */
export function readVideoSources(videoId: string): VideoSources {
  const t0 = performance.now();
  const player = post(endpoints.player, { videoId });
  const next = post(endpoints.next, { videoId });

  const details = player.then((response) => {
    const parsed = parseVideoDetails(response, videoId);
    // Backups from the page itself. The <video> length is wrong while an advert plays, so it comes second.
    const pageDuration = document.querySelector("video")?.duration;
    const duration = parsed?.duration ?? (Number.isFinite(pageDuration) ? Math.round(pageDuration as number) : 0);
    trace("details:", parsed ? "player request" : "page fallback", `${duration} s`, since(t0));
    return {
      title: parsed?.title ?? titleFromTabTitle(document.title, captionsContent.tabTitleSuffix),
      ...(parsed?.author ? { author: parsed.author } : {}),
      duration,
    };
  });

  // Order: creator chapters, then YouTube's auto chapters (if enabled), then timestamps in the description.
  const chapters = next.then(async (response) => {
    const found = parseChapters(response, {
      creatorKey: captionsContent.creatorChaptersKey,
      autoKey: captionsContent.autoChaptersKey,
      useAuto: captionsContent.useAutoChapters,
    });
    if (found.length > 0 || !captionsContent.useDescriptionChapters) {
      trace(`chapters: YouTube gave ${found.length}${response === null ? " (request failed)" : ""}`, since(t0));
      return found;
    }
    const [response2, { duration }] = await Promise.all([player, details]);
    const fromDescription = parseDescriptionChapters(descriptionFromPlayer(response2, videoId), duration);
    trace("chapters: none from YouTube; description timestamps gave", fromDescription.length, since(t0));
    return fromDescription;
  });

  const captions = readCaptions(videoId);
  return { videoId, details, chapters, captions: captions.lines, captionTracks: captions.tracks };
}

/**
 * Video id, title, creator name (when known), duration, caption lines and chapters for the watch page that is open now.
 * Captions and chapters are empty arrays when the video has none (or they could not be read).
 * Throws only when the current page is not a watch page. Waits for every part; `readVideoSources` gives them one by one.
 */
export async function readVideoData(): Promise<VideoData> {
  const videoId = videoIdFromUrl(location.href);
  if (!videoId) throw new Error("Own Pace: not a YouTube watch page.");
  const sources = readVideoSources(videoId);
  const [details, captions, chapters] = await Promise.all([sources.details, sources.captions, sources.chapters]);
  return { videoId, ...details, captions, chapters };
}
