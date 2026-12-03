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
import type { CaptionLine, VideoData } from "../../shared/types";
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
import { fetchTimedTextCaptions } from "./timedtext";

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

/** POSTs to one YouTube endpoint. Returns null instead of throwing, so one failure does not sink the rest. */
async function post(url: string, body: Record<string, unknown>): Promise<unknown> {
  try {
    const response = await fetch(url, {
      method: "POST",
      // No cookies: the request is the same whether or not the user is signed in,
      // and nothing about the user's account is sent.
      credentials: "omit",
      headers: { "content-type": "application/json" },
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
 * Empty when the video has no captions, and also when both routes are refused or changed.
 * First the transcript panel; when it gives no lines, the caption track file (timedtext.ts).
 * Reading YouTube's on-page transcript panel was tried and dropped, because after moving to
 * another video it can still hold the previous video's lines.
 */
async function readCaptions(videoId: string): Promise<CaptionLine[]> {
  const panel = await post(endpoints.transcriptPanel, {
    panelId: captionsContent.transcriptPanelId,
    params: buildTranscriptParams(videoId),
  });
  const lines = parseTranscriptPanel(panel);
  if (lines.length > 0) return lines;
  return fetchTimedTextCaptions(videoId, {
    playerUrl: endpoints.player,
    clientName: captionsContent.timedTextClientName,
    clientVersion: captionsContent.timedTextClientVersion,
    language: captionsContent.language,
  });
}

/**
 * Video id, title, creator name (when known), duration, caption lines and chapters for the watch page that is open now.
 * Captions and chapters are empty arrays when the video has none (or they could not be read).
 * Throws only when the current page is not a watch page.
 */
export async function readVideoData(): Promise<VideoData> {
  const videoId = videoIdFromUrl(location.href);
  if (!videoId) throw new Error("Own Pace: not a YouTube watch page.");

  const [captions, player, next] = await Promise.all([
    readCaptions(videoId),
    post(endpoints.player, { videoId }),
    post(endpoints.next, { videoId }),
  ]);

  const details = parseVideoDetails(player, videoId);
  // Backups from the page itself. The <video> length is wrong while an advert plays, so it comes second.
  const pageDuration = document.querySelector("video")?.duration;
  const duration = details?.duration ?? (Number.isFinite(pageDuration) ? Math.round(pageDuration as number) : 0);
  // Order: creator chapters, then YouTube's auto chapters (if enabled), then timestamps in the description.
  const chapters = parseChapters(next, {
    creatorKey: captionsContent.creatorChaptersKey,
    autoKey: captionsContent.autoChaptersKey,
    useAuto: captionsContent.useAutoChapters,
  });

  return {
    videoId,
    title: details?.title ?? titleFromTabTitle(document.title, captionsContent.tabTitleSuffix),
    ...(details?.author ? { author: details.author } : {}),
    duration,
    captions,
    chapters:
      chapters.length > 0 || !captionsContent.useDescriptionChapters
        ? chapters
        : parseDescriptionChapters(descriptionFromPlayer(player, videoId), duration),
  };
}
