// Entry point of the content script. Keep it thin: it only assembles features.
import { readVideoData, videoIdFromUrl } from "../features/captions";
import { splitIntoMoves } from "../features/moves/moves";
import { startMyVersion, type HeaderInfo, type MyVersion } from "../features/panel/controller";
import { mountPanelV2, unmountPanelV2, type CardHandle, type CardHandlers } from "../features/panel/panel-v2";
import { listenForNavigation, pageChange } from "../features/playback";
import { contentSettings as s } from "./content";

/** Goes up on every page change. Work started for an older page compares and stops. */
let visit = 0;
let currentVideoId: string | null = null;
let panel: CardHandle | null = null;
/** My version of the open video (editing and playing it), once Unrush is on and the moves are cut. */
let current: MyVersion | null = null;

// The card outlives a single video, so its clicks always go to whichever video's version is current.
const handlers: CardHandlers = {
  onToggle: (on) => {
    if (!on) showOff();
    else if (currentVideoId) void startVideo(currentVideoId);
  },
  onCommand: (command) => current?.command(command),
  // The edit list replaces the jump list; "Play from here" in a row is an edit action.
  onJump: () => {},
  onEdit: (action) => current?.edit(action),
  onOption: (option, on) => current?.option(option, on),
  // Pace, whole-video speed and voice are not drawn (features off).
  onSettings: () => {},
  onVoice: () => {},
};

function mountCard(): CardHandle {
  // No features: Back / Wait / +15 s / Skip, pace, speed, voice and session are not drawn.
  panel ??= mountPanelV2(handlers, { features: {} });
  return panel;
}

function stopPlayer(): void {
  current?.destroy();
  current = null;
}

function leaveWatchPage(): void {
  visit += 1;
  currentVideoId = null;
  stopPlayer();
  unmountPanelV2();
  panel = null;
}

function findVideo(): HTMLVideoElement | null {
  for (const selector of s.videoSelectors) {
    const video = document.querySelector<HTMLVideoElement>(selector);
    if (video) return video;
  }
  return null;
}

/** The video element, once YouTube has built it. null if the page changed or it never appeared. */
function waitForVideo(stale: () => boolean): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const deadline = Date.now() + s.videoWaitMs;
    const look = (): void => {
      const video = stale() ? null : findVideo();
      if (video || stale() || Date.now() > deadline) resolve(video);
      else setTimeout(look, s.videoPollMs);
    };
    look();
  });
}

/**
 * Unrush is off for this video: no pauses, no keys, nothing read or sent. Only the switch shows.
 * This is how every video page begins; the user starts it, because most YouTube videos are not workouts.
 */
function showOff(): void {
  visit += 1;
  stopPlayer();
  mountCard().render({ status: "off", moves: [], voice: "off" });
}

async function startVideo(videoId: string): Promise<void> {
  visit += 1;
  const ours = visit;
  const stale = (): boolean => ours !== visit;
  currentVideoId = videoId;
  stopPlayer();
  const view = mountCard();
  let header: HeaderInfo = { videoId };
  view.render({ status: "loading", moves: [], voice: "off", ...header });

  try {
    const [video, data] = await Promise.all([waitForVideo(stale), readVideoData()]);
    if (stale() || data.videoId !== videoId) return;
    if (!video) throw new Error("Unrush: no video element on this page.");
    header = { videoId, author: data.author, duration: data.duration };

    const list = await splitIntoMoves(data);
    if (stale()) return;

    // With no captions, the only thing left is even "Part 1, Part 2" chunks, which help nobody.
    const nothingToGoOn = data.captions.length === 0 && list.source === "captions-heuristic";
    if (list.moves.length === 0 || nothingToGoOn) {
      view.render({ status: "no-captions", moves: [], voice: "off", ...header });
      return;
    }
    const version = await startMyVersion({ video, videoId, moves: list.moves, render: view.render, header, stale });
    if (stale()) version?.destroy();
    else current = version;
  } catch {
    // The card shows its own plain message. Nothing is logged, so no key or page data reaches the console.
    if (!stale()) view.render({ status: "error", moves: [], voice: "off", ...header });
  }
}

function onPage(): void {
  // Several signals (and YouTube itself, more than once) report one navigation; the video id decides.
  const change = pageChange(currentVideoId, videoIdFromUrl(location.href));
  if (change?.type === "leave") leaveWatchPage();
  else if (change?.type === "video") {
    currentVideoId = change.videoId;
    showOff();
  }
}

listenForNavigation(s.navigationEvent, onPage);
onPage();
