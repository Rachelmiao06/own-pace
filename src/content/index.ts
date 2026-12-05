// Entry point of the content script. Keep it thin: it only assembles features.
import { readVideoSources, videoIdFromUrl } from "../features/captions";
import { loadSaved, loadVersion, movesOfVersion, resetVersion } from "../features/edit";
import { loadCut } from "../features/moves/cache";
import { readMyVersions } from "../features/panel/my-versions";
import { cutVideo, type CutHeader, type GeminiOutcome } from "../features/moves/moves";
import { readableScript } from "../features/moves/language";
import { cardContent, noMovesMessage, weekCardContent } from "../features/panel/content";
import { startMyVersion, type HeaderInfo, type MyVersion } from "../features/panel/controller";
import { mountPanelV2, unmountPanelV2, type CardHandle, type CardHandlers } from "../features/panel/panel-v2";
import { findAutoStart } from "../features/panel/session-start";
import { stuckSessionRunner } from "../features/panel/session-run";
import { listenForPopup, videoTitle, type MessageChrome } from "../features/panel/toolbar";
import { weekStatus } from "../features/panel/week-status";
import { listenForNavigation, pageChange, playerErrorShowing } from "../features/playback";
import {
  addVideoToWeek,
  isSetupUrl,
  isWeekChange,
  isoDay,
  listenForAddCurrent,
  loadWeek,
  listenForWeekReads,
  scheduleOpenVideo,
  shortDayLabel,
  weekMessages,
  type ListenChrome,
} from "../features/week";
import type { Move } from "../shared/types";
import { SETTINGS_MESSAGE } from "../shared/ids";
import { saveGeminiKey } from "../lib/gemini";
import { contentSettings as s } from "./content";
import { pageEnv, retireWhenCutOff } from "./orphan";

/** Goes up on every page change. Work started for an older page compares and stops. */
let visit = 0;
let currentVideoId: string | null = null;
let panel: CardHandle | null = null;
/** My version of the open video (editing and playing it), once FitQ is on and the moves are cut. */
let current: MyVersion | null = null;
/** FitQ is on for the open video (loading or playing), as the switch shows it. */
let isOn = false;
/** A My Week session whose open video could not start: only its "Next video" button runs. */
let stuckSession: ReturnType<typeof stuckSessionRunner> = null;

// The card outlives a single video, so its clicks always go to whichever video's version is current.
const handlers: CardHandlers = {
  onToggle: (on) => {
    if (!on) showOff();
    else if (currentVideoId) void startVideo(currentVideoId);
  },
  onCommand: (command) => current?.command(command),
  // A click on a part of the timeline.
  onJump: (index) => current?.jump(index),
  onEdit: (action) => current?.edit(action),
  onOption: (option, on) => current?.option(option, on),
  // Share, Add to class, the music mood, the shared-version question and the class rest. My Week's two are
  // answered here: they need the open video, not my version of it.
  onAction: (action) => {
    if (action.type === "saveToLibrary") void saveOpenVideo();
    else if (action.type === "schedule") void scheduleOpenVideoOn(action.date);
    else if (action.type === "viewWeek") void openWeek({ date: action.date, entry: action.entry });
    else if (action.type === "openWeek") void openWeek();
    else if (action.type === "saveGeminiKey") void saveKeyAndCut(action.key);
    else if (action.type === "openSettings") void (chrome as unknown as { runtime: { sendMessage(m: unknown): Promise<unknown> } }).runtime.sendMessage({ type: SETTINGS_MESSAGE }).catch(() => undefined);
    else if (action.type === "rest" && !current && stuckSession) {
      if (action.what === "skip") stuckSession.next();
      else stuckSession.stop();
    } else current?.action(action);
  },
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
  stuckSession?.destroy();
  stuckSession = null;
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
 * FitQ is off for this video: no pauses, no keys, nothing read or sent. Only the switch shows.
 * This is how every video page begins; the user starts it, because most YouTube videos are not workouts.
 */
function showOff(): void {
  visit += 1;
  isOn = false;
  stopPlayer();
  mountCard().render({ status: "off", moves: [], voice: "off" });
}

/**
 * FitQ on for this video. The card stops at Ready once the moves are there: the video paused, the list editable,
 * Start shown (also for a saved preference, which no longer plays by itself; Rachel, 2026-12-03, #96).
 * `play`: an explicit Start from My Week (Start on YouTube, Next video): my version plays from its first move at once.
 */
async function startVideo(videoId: string, play = false): Promise<void> {
  visit += 1;
  const ours = visit;
  const stale = (): boolean => ours !== visit;
  currentVideoId = videoId;
  isOn = true;
  stopPlayer();
  const view = mountCard();
  let header: HeaderInfo = { videoId };
  view.render({ status: "loading", moves: [], voice: "off", ...header });

  // Started now, so a running class or a shared version costs no extra wait later.
  const autoStart = findAutoStart(location.href, videoId);
  // The video can't start (no player, no moves, YouTube's own error screen). In a My Week session the card still
  // offers the next video (or "Skip this video"), so the session never stops here.
  const fail = async (status: "error" | "no-captions", message?: string, askKey = false): Promise<void> => {
    const start = await autoStart.catch(() => null);
    if (stale()) return;
    stopPlayer();
    const draw = (): void => {
      if (stale()) return;
      const session = stuckSession?.progress();
      view.render({ status, ...(message ? { message } : {}), ...(askKey ? { askKey } : {}), moves: [], voice: "off", ...header, session, playerError: playerErrorShowing() });
    };
    stuckSession = stuckSessionRunner(start, videoId, draw);
    draw();
    // YouTube may mark the page as unplayable a moment after the card gave up: look often at first, so the line
    // turns into "can't play" at once rather than after the runner's next refresh (the buttons would move under a click).
    if (!stuckSession) return;
    let shown = playerErrorShowing();
    let looks = 0;
    const watch = setInterval(() => {
      if (stale() || ++looks > s.stuckWatchTries) return clearInterval(watch);
      if (playerErrorShowing() !== shown) {
        shown = !shown;
        draw();
      }
    }, s.stuckWatchMs);
  };

  try {
    // Reading the video and finding its player run side by side; neither waits for the other.
    const videoReady = waitForVideo(stale);
    let video: HTMLVideoElement | null = null;
    // While Gemini makes a better cut for a list already on the card, the card says "Cutting into moves".
    let refining = false;
    let gemini: GeminiOutcome | undefined;
    // Each better list (see moves.ts) restarts my version on it; the video itself is never moved.
    let shownMoves: Move[] = [];
    const show = async (moves: Move[], info: CutHeader, betterCut = false): Promise<void> => {
      header = { videoId, author: info.author, duration: info.duration, videoTitle: info.title };
      shownMoves = moves;
      const [found, start] = await Promise.all([videoReady, autoStart]);
      if (stale() || shownMoves !== moves) return;
      if (!found) return fail("error");
      video = found;
      // A better cut for a card that is already playing carries on where the video is; at Ready it stays at Ready.
      const wasPlaying = betterCut && current !== null && !current.isReady();
      stopPlayer();
      const version = await startMyVersion({
        video,
        videoId,
        title: info.title,
        moves,
        render: view.render,
        header,
        stale,
        start,
        betterCut,
        begin: wasPlaying ? "carry" : play && !betterCut ? "top" : "ready",
        // Opened by My Week's "Set up": the move list is open, ready to edit and save as a preference.
        openList: isSetupUrl(location.href),
        cutting: () => refining,
      });
      if (stale() || shownMoves !== moves) version?.destroy();
      else current = version;
    };
    // A saved preference is played straight away: the video is not cut again and Gemini is not asked.
    const preference = await loadSaved(videoId);
    if (stale()) return;
    if (preference) {
      const [cut, entries] = await Promise.all([loadCut(videoId).catch(() => null), readMyVersions().catch(() => [])]);
      if (stale()) return;
      const entry = entries.find((e) => e.videoId === videoId);
      const moves = cut?.list.moves ?? movesOfVersion(preference);
      const title = cut?.title || entry?.title || videoTitle(document.title);
      const author = cut?.author || entry?.author || undefined;
      const duration = cut?.duration || entry?.durationSeconds || 0;
      await show(moves, { title, ...(author ? { author } : {}), duration });
      return;
    }
    /** Changes on the card that a better cut would wipe: a saved preference, or edits not saved yet. */
    const changed = async (): Promise<boolean> =>
      (current?.unsavedChanges() ?? false) || (await loadVersion(videoId, []).then((l) => l.fromSaved));
    // Kept so the no-moves line can say what the video had (captions, chapters) rather than guess.
    let read: ReturnType<typeof readVideoSources> | undefined;
    const result = await cutVideo(videoId, () => (read ??= readVideoSources(videoId)), {
      // The AI cut arriving after a quicker list says so once on the card ("Better moves are ready").
      show: (list, info) => void show(list.moves, info, list.source === "ai" && shownMoves.length > 0),
      // A better list may replace the one shown only while nothing is edited and the first move still plays.
      mayReplace: async (shown) => (video?.currentTime ?? 0) < (shown.moves[0]?.end ?? 0) && !(await changed()),
      hasEdits: changed,
      stale,
      refining: (on) => {
        refining = on;
        if (current) current.refresh();
        // Nothing on the card yet (a music-only video): Reading, and the line says Gemini is watching.
        else if (on && !stale()) view.render({ status: "loading", message: cardContent.geminiWatching, moves: [], voice: "off", ...header });
      },
      geminiOutcome: (outcome) => (gemini = outcome),
      // A better cut for a video with saved changes: the card asks; a yes clears those changes first.
      offerNew: (list, _header, reason) =>
        new Promise<boolean>((resolve) => {
          const ask = (triesLeft: number): void => {
            if (stale()) return;
            if (current) {
              const moves = reason === "coarser" ? list.moves.filter((m) => m.kind !== "talk").length : undefined;
              current.offerNewCut((use) => {
                if (!use) return resolve(false);
                void resetVersion(videoId, []).then(
                  () => resolve(true),
                  () => resolve(false),
                );
              }, moves);
            } else if (triesLeft > 0) setTimeout(() => ask(triesLeft - 1), s.offerRetryMs);
          };
          ask(s.offerRetries);
        }),
    });
    // No captions and too few chapters: even "Part 1, Part 2" chunks would help nobody.
    // It says what would help: a Gemini key when none is saved, or why Gemini gave nothing.
    if (!stale() && result === "nothing") {
      const [captions, chapters, tracks] = read ? await Promise.all([read.captions, read.chapters, read.captionTracks]) : [[], [], 0];
      // What the video had, in the words of issue 111: no captions, captions that could not be read, captions in a
      // script with no word list, or captions that name no moves.
      const had = captions.length > 0 ? (readableScript(captions) ? "read" : "script") : tracks > 0 ? "unreadable" : "none";
      if (!stale()) await fail("no-captions", noMovesMessage(gemini, { captions: had, chapters: chapters.length > 0 }), gemini === "no-key");
    }
  } catch {
    // The card shows its own plain message. Nothing is logged, so no key or page data reaches the console.
    if (!stale()) void fail("error");
  }
}

/**
 * "Save and cut" in the no-moves line: the key is saved where the options page keeps it (chrome.storage.local, never
 * logged), then this video is started again, so Gemini cuts it now with no reload.
 */
async function saveKeyAndCut(key: string): Promise<void> {
  const videoId = currentVideoId;
  if (!videoId) return;
  try {
    await saveGeminiKey(key);
  } catch {
    if (videoId === currentVideoId) mountCard().render({ status: "no-captions", message: cardContent.keyForm.failed, askKey: true, moves: [], voice: "off", videoId });
    return;
  }
  if (videoId === currentVideoId) void startVideo(videoId);
}

/** The open video, as My Week needs it, or null off a watch page. */
function openVideo(): { videoId: string; page: { title: string; durationSeconds: number } } | null {
  if (!currentVideoId) return null;
  const duration = findVideo()?.duration;
  return {
    videoId: currentVideoId,
    page: { title: videoTitle(document.title), durationSeconds: Number.isFinite(duration) ? (duration as number) : 0 },
  };
}

/** Save to Library: the open video with no date; the card confirms inline. */
async function saveOpenVideo(): Promise<void> {
  const open = openVideo();
  if (!open) return;
  const answer = await addVideoToWeek(open.videoId, open.page);
  panel?.weekConfirm(!answer.ok ? weekCardContent.failed : answer.added ? weekCardContent.saved : weekCardContent.alreadySaved, {});
  void showWeekStatus(open.videoId);
}

/** L15: the card says where the open video already is in My Week, and offers only what would add something. */
async function showWeekStatus(videoId: string): Promise<void> {
  const week = await loadWeek().catch(() => null);
  if (week && videoId === currentVideoId) panel?.weekStatus(weekStatus(week, videoId, isoDay(new Date())));
}

/** Schedule: the open video on that day; the card says "Scheduled for Sat, Dec 5" with "View in My Week →". */
async function scheduleOpenVideoOn(date: string): Promise<void> {
  const open = openVideo();
  if (!open) return;
  const answer = await scheduleOpenVideo(open.videoId, open.page, date);
  if (!answer.ok) return panel?.weekConfirm(weekCardContent.failed);
  panel?.weekConfirm(weekCardContent.scheduled(shortDayLabel(date)), { date, entry: answer.occurrenceId });
  void showWeekStatus(open.videoId);
}

/** Asks the extension's service worker to open My Week on the home page (or bring it forward), on a day if given. */
async function openWeek(at: { date?: string; entry?: string } = {}): Promise<void> {
  const api = chrome as unknown as { runtime: { sendMessage(message: unknown): Promise<unknown> } };
  await api.runtime.sendMessage({ type: weekMessages.open, ...at }).catch(() => undefined);
}

/** Set once FitQ was reloaded under this tab: this old copy does nothing more. */
let retired = false;

function onPage(): void {
  if (retired) return;
  // Several signals (and YouTube itself, more than once) report one navigation; the video id decides.
  const change = pageChange(currentVideoId, videoIdFromUrl(location.href));
  if (change?.type === "leave") leaveWatchPage();
  else if (change?.type === "video") {
    const videoId = change.videoId;
    currentVideoId = videoId;
    showOff();
    void showWeekStatus(videoId);
    // A class video, a link with a shared version, or a video with a saved preference switches FitQ on by itself;
    // every other video starts off. Only a My Week (or class) Start plays at once; the others wait at Ready.
    const ours = visit;
    void findAutoStart(location.href, videoId).then(async (start) => {
      if (ours !== visit) return;
      // A My Week workout (or class) video was started there: it plays from its first kept move, no second Start.
      // Opened by My Week (Start or Set up): the switch stays in sight, whatever YouTube's controls do.
      const fromWeek = start?.kind === "class" || isSetupUrl(location.href);
      panel?.keepVisible(fromWeek);
      if (start) return void startVideo(videoId, start.kind === "class");
      // "Set up": FitQ on at Ready (a fresh cut or the saved version), the move list open.
      if (isSetupUrl(location.href)) return void startVideo(videoId);
      // A saved preference: on at Ready, "Using your preference", waiting for Start.
      const preference = await loadSaved(videoId);
      if (preference && ours === visit) void startVideo(videoId);
    });
  }
}

// The toolbar popup shows and flips the same switch as the one on the player.
listenForPopup(chrome as unknown as MessageChrome, {
  isOn: () => (currentVideoId ? isOn : null),
  setOn: (on) => handlers.onToggle(on),
  title: () => videoTitle(document.title),
  toggleCard: () => panel?.toggleShown(),
});

// The My Week panel reads videos and playlists through this tab, and the popup can add the open video.
listenForWeekReads(chrome as unknown as ListenChrome);
listenForAddCurrent(chrome as unknown as ListenChrome, openVideo);

// Scheduled or saved on the My Week page meanwhile: the card's My Week row follows.
(chrome as unknown as { storage: { onChanged: { addListener(f: (changes: Record<string, unknown>) => void): void } } }).storage.onChanged.addListener(
  (changes) => {
    if (currentVideoId && isWeekChange(changes)) void showWeekStatus(currentVideoId);
  },
);

listenForNavigation(s.navigationEvent, onPage);
onPage();

// FitQ reloaded or updated while this tab stayed open: this copy can no longer reach the extension. Switch off,
// take the card away and stay quiet (a refresh of the tab brings the new copy), instead of filling Errors.
retireWhenCutOff(() => {
  retired = true;
  visit += 1;
  currentVideoId = null;
  try {
    void handlers.onToggle(false);
  } catch {
    // Switching off may itself need the extension; the card goes either way.
  }
  unmountPanelV2();
  panel = null;
}, pageEnv);
