// Entry point of the content script. Keep it thin: it only assembles features.
import { readVideoData, videoIdFromUrl } from "../features/captions";
import { splitIntoMoves } from "../features/moves/moves";
import { mountPanelV2, unmountPanelV2 } from "../features/panel/panel-v2";
import {
  announce,
  attachKeys,
  createPlayer,
  findPlayerVideo,
  holdSpeech,
  listenForNavigation,
  pageChange,
} from "../features/playback";
import type {
  MoveList,
  PanelHandleV2,
  PanelHandlersV2,
  PanelViewV2,
  PlayerController,
  PlayerState,
  PlayerStateV2,
} from "../shared/types";
import { contentSettings as s } from "./content";

/** Goes up on every page change. Work started for an older page compares and stops. */
let visit = 0;
let currentVideoId: string | null = null;
let panel: PanelHandleV2 | null = null;
let player: PlayerController | null = null;
let detachKeys: (() => void) | null = null;

// The card outlives a single video, so its buttons always talk to whichever player is current.
// Only the commands the v1 player has are wired; the card does not draw the others (features off).
const handlers: PanelHandlersV2 = {
  onToggle: (on) => {
    if (!on) showOff();
    else if (currentVideoId) void startVideo(currentVideoId);
  },
  onCommand: (command) => {
    if (command === "next") player?.next();
    else if (command === "again") player?.again();
  },
  onJump: (index) => player?.jumpTo(index),
  // Pace, speed and voice do not exist on this branch yet.
  onSettings: () => {},
  onVoice: () => {},
};

/** The v1 player's state in the shape the v2 card reads. Pace, speed and voice are fixed for now. */
function toV2(state: PlayerState): PlayerStateV2 {
  return { ...state, mode: "wait", speed: 1, extraHoldLeft: 0, finished: false };
}

function mountCard(): PanelHandleV2 {
  // No features: Back / Wait / +15 s / Skip, pace, speed, voice and session are not drawn.
  panel ??= mountPanelV2(handlers, { features: {} });
  return panel;
}

function stopPlayer(): void {
  detachKeys?.();
  detachKeys = null;
  player?.destroy();
  player = null;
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

/** What the card header shows about the video: its cover (from the id), creator and length. */
type HeaderInfo = Pick<PanelViewV2, "videoId" | "author" | "duration">;

function startPlayer(video: HTMLVideoElement, list: MoveList, view: PanelHandleV2, header: HeaderInfo): void {
  const show = (state: PlayerState): void =>
    view.render({ status: "ready", moves: list.moves, player: toV2(state), voice: "off", ...header });

  let holding = false;
  const onChange = (state: PlayerState): void => {
    show(state);
    // A hold has started: chime and say so, once. The video is silent now, so the user can tell a
    // hold from a stalled video without looking up, and nothing is spoken over the teacher.
    const nowHolding = state.phase === "holding";
    if (nowHolding && !holding) announce(holdSpeech(list.moves, state.index));
    holding = nowHolding;
  };
  // findVideo lets the player follow YouTube if it swaps the <video> element mid-page. It looks only inside
  // #movie_player, never at a bare "video", which can be YouTube's hover-preview player.
  player = createPlayer(video, list.moves, onChange, { findVideo: findPlayerVideo });
  detachKeys = attachKeys(player);
  show(player.getState());
}

async function startVideo(videoId: string): Promise<void> {
  visit += 1;
  const mine = visit;
  const stale = (): boolean => mine !== visit;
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
    startPlayer(video, list, view, header);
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
