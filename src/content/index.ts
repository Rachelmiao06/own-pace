// Entry point of the content script. Keep it thin: it only assembles features.
import { readVideoData, videoIdFromUrl } from "../features/captions";
import { splitIntoMoves } from "../features/moves/moves";
import { mountPanel, unmountPanel } from "../features/panel/panel";
import {
  announce,
  attachKeys,
  createPlayer,
  findPlayerVideo,
  holdSpeech,
  listenForNavigation,
  pageChange,
} from "../features/playback";
import type { MoveList, PanelHandle, PlayerController, PlayerState } from "../shared/types";
import { contentSettings as s } from "./content";

/** Goes up on every page change. Work started for an older page compares and stops. */
let visit = 0;
let currentVideoId: string | null = null;
let panel: PanelHandle | null = null;
let player: PlayerController | null = null;
let detachKeys: (() => void) | null = null;

// The panel outlives a single video, so its buttons always talk to whichever player is current.
const handlers = {
  onNext: () => player?.next(),
  onAgain: () => player?.again(),
  onJump: (index: number) => player?.jumpTo(index),
  onStart: () => {
    if (currentVideoId) void startVideo(currentVideoId);
  },
  onStop: () => showOff(),
};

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
  unmountPanel();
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
 * Own Pace is off for this video: no pauses, no keys, nothing read or sent. Only the "start" pill shows.
 * This is how every video page begins; the user starts it, because most YouTube videos are not workouts.
 */
function showOff(): void {
  visit += 1;
  stopPlayer();
  panel ??= mountPanel(handlers);
  panel.render({ status: "off", moves: [] });
}

function startPlayer(video: HTMLVideoElement, list: MoveList, view: PanelHandle): void {
  const show = (state: PlayerState): void =>
    view.render({
      status: "ready",
      moves: list.moves,
      source: list.source,
      aiFailed: list.aiFailed,
      player: state,
    });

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
  panel ??= mountPanel(handlers);
  const view = panel;
  view.render({ status: "loading", moves: [] });

  try {
    const [video, data] = await Promise.all([waitForVideo(stale), readVideoData()]);
    if (stale() || data.videoId !== videoId) return;
    if (!video) throw new Error("Own Pace: no video element on this page.");

    const list = await splitIntoMoves(data);
    if (stale()) return;

    // With no captions, the only thing left is even "Part 1, Part 2" chunks, which help nobody.
    const nothingToGoOn = data.captions.length === 0 && list.source === "captions-heuristic";
    if (list.moves.length === 0 || nothingToGoOn) {
      view.render({ status: "no-captions", moves: [] });
      return;
    }
    startPlayer(video, list, view);
  } catch {
    // The panel shows its own plain message. Nothing is logged, so no key or page data reaches the console.
    if (!stale()) view.render({ status: "error", moves: [] });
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
