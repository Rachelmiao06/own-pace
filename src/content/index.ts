// Entry point of the content script. Keep it thin: it only assembles features.
import { readVideoData, videoIdFromUrl } from "../features/captions";
import { splitIntoMoves } from "../features/moves/moves";
import { startMyVersion, type HeaderInfo, type MyVersion } from "../features/panel/controller";
import { mountPanelV2, unmountPanelV2, type CardHandle, type CardHandlers } from "../features/panel/panel-v2";
import { findAutoStart } from "../features/panel/session-start";
import { listenForPopup, videoTitle, type MessageChrome } from "../features/panel/toolbar";
import { listenForNavigation, pageChange } from "../features/playback";
import { contentSettings as s } from "./content";

/** Goes up on every page change. Work started for an older page compares and stops. */
let visit = 0;
let currentVideoId: string | null = null;
let panel: CardHandle | null = null;
/** My version of the open video (editing and playing it), once Unrush is on and the moves are cut. */
let current: MyVersion | null = null;
/** Unrush is on for the open video (loading or playing), as the switch shows it. */
let isOn = false;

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
  // Share, Add to class, the music mood, the shared-version question and the class rest.
  onAction: (action) => current?.action(action),
  // Pace, whole-video speed and voice are not drawn (features off).
  onSettings: () => {},
  onVoice: () => {},
};

function mountCard(): CardHandle {
  // Only the class line ("Video 1 of 2"): Back / Wait / Skip, pace, speed and voice are not drawn.
  // "+15 s" is a quiet word next to Again and Next, drawn when the controller says it can act.
  panel ??= mountPanelV2(handlers, { features: { session: true } });
  return panel;
}

function stopPlayer(): void {
  current?.destroy();
  current = null;
}

function leaveWatchPage(): void {
  visit += 1;
  isOn = false;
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
  isOn = false;
  stopPlayer();
  mountCard().render({ status: "off", moves: [], voice: "off" });
}

async function startVideo(videoId: string): Promise<void> {
  visit += 1;
  const ours = visit;
  const stale = (): boolean => ours !== visit;
  currentVideoId = videoId;
  isOn = true;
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
    // A running class or a shared version this page was opened with (both also switch Unrush on by themselves).
    const start = await findAutoStart(location.href, videoId);
    if (stale()) return;
    const version = await startMyVersion({
      video,
      videoId,
      title: data.title,
      moves: list.moves,
      render: view.render,
      header,
      stale,
      start,
    });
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
    const videoId = change.videoId;
    currentVideoId = videoId;
    showOff();
    // A class video or a link with a shared version switches Unrush on by itself; every other video starts off.
    const ours = visit;
    void findAutoStart(location.href, videoId).then((start) => {
      if (start && ours === visit) void startVideo(videoId);
    });
  }
}

// The toolbar popup shows and flips the same switch as the one on the player.
listenForPopup(chrome as unknown as MessageChrome, {
  isOn: () => (currentVideoId ? isOn : null),
  setOn: (on) => handlers.onToggle(on),
  title: () => videoTitle(document.title),
});

listenForNavigation(s.navigationEvent, onPage);
onPage();
