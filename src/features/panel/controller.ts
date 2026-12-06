// The card's controller for one video: loads "my version", plays it with the segment player, applies the card's
// edits, saves them, and keeps the switches behind "⋯" (Wait for me, Mirror video, Spoken cues, Music). It also
// wires +15 s, sharing, the practice log, music and a running class onto the card. With class-run.ts and
// session-start.ts it is one of the panel files that use other features, and only through their index.ts.
// panel-v2.ts stays a pure view; src/content/index.ts only creates one of these per video and forwards the card's
// clicks to it.
import { featureFlags } from "../../shared/flags";
import type { Command, Move, PanelViewV2, PlayerController, PlayerStateV2 } from "../../shared/types";
import { saveAddVideo, saveNewClass, listClasses, classText, versionSeconds } from "../classes";
import {
  decodeVersion,
  encodeVersion,
  loadNewVideoSpeed,
  loadVersion,
  playOrder,
  removeSaved,
  sameVersion,
  saveVersion,
  withSpeed,
  shareUrl,
  type Segment,
  type VideoVersion,
} from "../edit";
import { recordPractice } from "../log";
import { loadMirror, setAndSaveMirror, setMirror } from "../mirror";
import {
  createMusicInstead,
  insteadSettings,
  isKind,
  loadKindOverride,
  loadMusicInstead,
  pageDescription,
  pageMusicSource,
  pageVideoMute,
  pickKind,
  saveKindOverride,
  saveMusicInstead,
  trackSettings,
  type MusicInstead,
  type MusicKind,
} from "../music";
import {
  attachKeys,
  createSegmentPlayer,
  findPlayerVideo,
  chime,
  playerErrorShowing,
  type SegmentPlayerController,
  type SegmentPlayerState,
} from "../playback";
import { createClassRunner, fillClassInfo, type ClassRunner } from "./class-run";
import { createSessionRunner } from "./session-run";
import { sessionContent, sessionSettings } from "./content";
import { dismissHint, hintFor, type HintStore } from "./hint-view";
import { editCardSettings, hintSettings, preferenceContent, undoContent, undoSettings, wiringContent, wiringSettings } from "./content";
import { describeEditList, isChanged, loadNote, type CardOption, type CardViewV2, type EditAction } from "./edit-view";
import { describeMoment, undoMs, undoText } from "./moment-view";
import { describeProgress, secondsLeft, totalSeconds } from "./progress-view";
import { forgetMyVersion, recordMyVersion } from "./my-versions";
import { preferenceLine } from "./preference-view";
import { applyEdit, freshVersion } from "./my-version";
import { dropFromAddress, type AutoStart } from "./session-start";
import {
  NEW_PRACTICE,
  actionAllowed,
  adMoment,
  canLonger,
  changedCount,
  countPractice,
  keyHandlers,
  shownOptions,
  plainNotice,
  practiceSummary,
  newCutNotice,
  sharedNotice,
  type CardAction,
  type CardNotice,
  type ClassChoice,
} from "./wiring-view";

/** What the card header shows about the video. */
export type HeaderInfo = Pick<PanelViewV2, "videoId" | "author" | "duration" | "videoTitle">;

export interface MyVersionArgs {
  video: HTMLVideoElement;
  videoId: string;
  /** The video's title, for the practice log, "My versions" and classes. */
  title: string;
  /** The cutter's moves, in time order. */
  moves: Move[];
  render(view: CardViewV2): void;
  header: HeaderInfo;
  /** True once the user has left this video; loading then stops and nothing is started. */
  stale(): boolean;
  /** A running class or a shared version this page was opened with (session-start.ts). */
  start?: AutoStart | null;
  /** True when these moves just replaced a quicker cut: the card says so once, quietly. */
  betterCut?: boolean;
  /** True while a better cut is being made for these moves. */
  cutting?: () => boolean;
  /**
   * How my version begins (Rachel, 2026-12-03, #96). "ready" (default): the video is paused, the list can be edited
   * and the card shows Start; Start begins at the first move of my order. "top": an explicit Start from My Week
   * already happened, so it plays from the first move at once. "carry": a better cut replaced a list that was
   * already playing; it carries on where the video is.
   */
  begin?: "ready" | "top" | "carry";
  /** Open the move list whatever it was last time (the page was opened by My Week's "Set up"). */
  openList?: boolean;
}

/** One video's "my version" on the card. */
export interface MyVersion {
  command(command: Command): void;
  edit(action: EditAction): void;
  option(option: CardOption, on: boolean): void;
  action(action: CardAction): void;
  /**
   * A better cut is ready, but this video has saved changes: asks on the card and calls `answer` once, with true
   * for "Use the new cut" and false for "Keep mine". Nothing changes until then.
   */
  offerNewCut(answer: (use: boolean) => void, coarserMoves?: number): void;
  /** Plays part `index` of my order from its start (a click on the timeline). */
  jump(index: number): void;
  /** Draws the card again (the cutting state changed). */
  refresh(): void;
  /**
   * True when the version on the card differs from what is saved (or, with nothing saved, from the fresh cut): edits
   * that would be lost if a better cut replaced the list. Nothing is saved until "Save as preference".
   */
  unsavedChanges(): boolean;
  /** True while the card is at Ready (nothing has started). */
  isReady(): boolean;
  destroy(): void;
}

/** The segment player's state in the shape the card reads. Pace and speed are fixed: speed is per move now. */
function toV2(state: SegmentPlayerState, endedHere: boolean): PlayerStateV2 {
  return { ...state, mode: "wait", speed: 1, extraHoldLeft: state.extraSeconds, finished: state.finished || endedHere };
}

async function loadFlag(key: string): Promise<boolean | undefined> {
  try {
    const stored = await chrome.storage.local.get(key);
    const value = stored?.[key];
    return typeof value === "boolean" ? value : undefined;
  } catch {
    return undefined;
  }
}

const quietly = (promise: Promise<unknown>): void => {
  // Saving is best effort: the card already shows the change, and nothing is logged.
  promise.catch(() => {});
};

/** "Calm · Upbeat" under the music switch (the card's small choice, drawn like the old mood choice). */
const kindList = (Object.keys(trackSettings.kinds) as MusicKind[]).map((id) => ({ id, label: trackSettings.kinds[id].label }));

/** Copies text to the clipboard: the async clipboard first, then the old copy command. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Loads my version of the video and starts playing it. null if the user left while it loaded. */
export async function startMyVersion(args: MyVersionArgs): Promise<MyVersion | null> {
  const { videoId, moves, header } = args;
  const [loaded, savedWait, savedMirror, savedCues, newVideoSpeed, savedListOpen, savedSkipTalk, savedFullTimer, savedMusic, savedKind] = await Promise.all([
    loadVersion(videoId, moves),
    loadFlag(editCardSettings.waitForMeKey),
    loadMirror(),
    loadFlag(wiringSettings.cuesKey),
    loadNewVideoSpeed(),
    loadFlag(editCardSettings.listOpenKey),
    loadFlag(editCardSettings.skipTalkKey),
    loadFlag(editCardSettings.fullTimerKey),
    // With the music hidden (`featureFlags.music`) the saved choice is not even read: it never starts.
    featureFlags.music ? loadMusicInstead() : Promise.resolve(false),
    featureFlags.music ? loadKindOverride(videoId) : Promise.resolve(null),
  ]);
  /** "Skip intro and talk" (⋯, issue 104): off unless the user turned it on; new versions then start with talk skipped. */
  let skipTalk = savedSkipTalk ?? false;
  /** "Time left in fullscreen" (the gear): off unless turned on. Fullscreen otherwise shows nothing while a move plays. */
  let fullTimer = savedFullTimer ?? false;
  /** The move list open or closed: open the first time, then as the list icon last left it. */
  let listOpen = args.openList ? true : (savedListOpen ?? true);
  if (args.stale()) return null;

  // Nothing saved (or unreadable): a new version (talk plays, unless "Skip intro and talk" is on), at the options
  // page's speed for new videos. A saved preference is played as it was saved: its own speeds and skips win.
  let fresh = withSpeed(freshVersion(videoId, moves, skipTalk), newVideoSpeed);
  let version: VideoVersion = loaded.fromSaved ? loaded.version : fresh;
  // --- The saved preference (Rachel's design, 2026-12-03). Edits change only this practice until "Save". ---
  let savedVersion: VideoVersion | null = loaded.fromSaved ? loaded.version : null;
  let justSaved = false;
  /** "Use original this time": the plain cut plays now; the preference stays for next time. */
  let usingOriginal = false;
  /** The preference just removed, while "Preference removed · Undo" shows. */
  let undoPreference: VideoVersion | null = null;
  const plainCut = (): VideoVersion => freshVersion(videoId, moves, skipTalk);
  let note = loadNote(loaded.dropped.length, loaded.problem);
  let mirror = savedMirror;
  // The mirror follows the saved choice only while FlowQ is on for this video; destroy() takes it off again.
  setMirror(mirror);

  let segments: Segment[] = [];
  let segmentMoves: Move[] = [];
  let player: SegmentPlayerController;
  let holding = false;
  let cuesOn = savedCues ?? true;
  let destroyed = false;
  /** The one-time tip at the top of the list: claimed once per browser (hint-view.ts); × puts it away. */
  let hintShown = false;
  const hintStore: HintStore = {
    get: async () => (await chrome.storage.local.get(hintSettings.seenKey))[hintSettings.seenKey],
    set: (seen) => chrome.storage.local.set({ [hintSettings.seenKey]: seen }),
  };
  void hintFor(hintStore, videoId, moves.length).then((show) => {
    if (!show || destroyed) return;
    hintShown = true;
    render();
  });

  // --- Quiet notice ("Link copied", "Use the shared version?"). ---
  let notice: CardNotice | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  // Undo after an edit: the version before it, while "Round added · Undo" (and the like) shows.
  let undoVersion: VideoVersion | null = null;
  /** The row whose speed the Undo on show is about, so a run of slider steps on it is undone as one change. */
  let undoSpeedFor: string | null = null;
  function showNotice(next: CardNotice | undefined, fade = true, ms = wiringSettings.noticeMs): void {
    clearTimeout(noticeTimer);
    notice = next;
    // Any other notice (or none) ends the chance to undo.
    undoVersion = null;
    undoSpeedFor = null;
    undoPreference = null;
    if (next && fade) {
      noticeTimer = setTimeout(() => {
        notice = undefined;
        undoVersion = null;
        undoPreference = null;
        render();
      }, ms);
    }
    render();
  }
  function offerUndo(before: VideoVersion, text: string, restart = false, ms = restart ? undoSettings.restartMs : undoSettings.undoMs): void {
    const answers: CardNotice["answers"] = [{ answer: "undo", label: undoContent.undo }];
    // A move now sits before the one playing: offer to go back to the first move (only on this click).
    if (restart) answers.push({ answer: "restart", label: undoContent.restart });
    showNotice({ text, answers }, true, ms);
    undoVersion = before;
  }

  // --- "Music instead of the video's sound" (Playback settings): the plumbing is music/instead.ts, the music is
  // the track source (music/source.ts). Which kind plays (Calm or Upbeat) comes from the video's title and
  // description, unless the person picked one for this video. It starts after the player is built (below), so an ad
  // already playing is known. ---
  let kind: MusicKind = savedKind ?? pickKind(args.title, pageDescription(videoId));
  const musicSource = pageMusicSource();
  if (featureFlags.music) musicSource.setTracks(trackSettings.kinds[kind].tracks);
  let instead: MusicInstead | null = null;
  /** The chime, with the music lowered under it. Nothing during an ad. */
  const ding = (): void => {
    if (adNow) return;
    if (instead?.playing()) musicSource.duck(wiringSettings.duckMs);
    chime();
  };

  // --- Practice log. ---
  let practice = NEW_PRACTICE;
  /** True while YouTube's player shows its own error screen; looked at once a second with the practice count. */
  let playerBroken = false;
  function tickPractice(): void {
    if (!player) return;
    const broken = playerErrorShowing();
    if (broken !== playerBroken) {
      playerBroken = broken;
      render();
    }
    const state = player.getState();
    const video = findPlayerVideo() ?? args.video;
    // An ad is not practice: its seconds are not counted.
    const playing = state.phase === "playing" && !state.finished && !state.ad && !broken && !video.paused && !video.ended;
    practice = countPractice(practice, Date.now(), playing, state.index);
    // The progress line moves with the video, which reports no change of its own: draw again when its words or the
    // bar (in steps of half a percent) would change.
    if (playing && progressKey() !== shownProgress) render();
  }
  /** The time still to play and the whole order's time, speed applied, for the card's progress line. */
  function timeLeft(): { left: number; total: number } | undefined {
    if (!player) return undefined;
    const state = player.getState();
    // During an ad the video's clock is the ad's: keep the last real answer.
    if (state.ad) return lastTimeLeft;
    const video = findPlayerVideo() ?? args.video;
    lastTimeLeft = { left: secondsLeft(segments, state.index, video.currentTime, state.extraSeconds), total: totalSeconds(segments) };
    return lastTimeLeft;
  }
  let lastTimeLeft: { left: number; total: number } | undefined;
  /** Each part's playing length in my order and how far into the current one the video is, speed applied. */
  function timelineInput(index: number): { lengths: number[]; index: number; into: number } {
    const lengths = segments.map((s) => (s.end - s.start) / (s.speed || 1));
    const current = segments[index];
    const video = findPlayerVideo() ?? args.video;
    // During an ad the video's clock is the ad's: the playhead waits at the start of the part.
    const into = current && !player?.getState().ad ? (video.currentTime - current.start) / (current.speed || 1) : 0;
    return { lengths, index, into };
  }

  // --- Ads. While one plays the card says so, and nothing of ours is seen or heard on it: the ad is not mirrored
  // and the music is quiet. Both come back when it ends. ---
  let adNow = false;
  /** True once my version has played outside an ad, so an ad after that is "in the middle". */
  let hasPlayed = false;
  function followAd(ad: boolean): void {
    if (!ad) hasPlayed = true;
    if (ad === adNow) return;
    adNow = ad;
    // The music stops for the ad; the video's mute is not touched (YouTube keeps its own mute through the ad).
    instead?.ad(ad);
    if (ad) setMirror(false);
    else if (!destroyed) setMirror(mirror);
  }
  let shownProgress = "";
  function progressKey(): string {
    const t = timeLeft();
    const index = player?.getState().index ?? -1;
    const p = describeProgress(index, segments.length, t?.left, t?.total);
    // The countdown ("0:24 left") and the playhead change every second.
    const t2 = timelineInput(index);
    return `${p.position}|${p.left}|${Math.round(p.fraction * 200)}|${Math.ceil(t2.into)}`;
  }
  function logPractice(finished: boolean): void {
    tickPractice();
    const summary = practiceSummary(practice, finished, segments.length);
    if (!summary) return;
    practice = NEW_PRACTICE;
    quietly(recordPractice({ videoId, title: args.title || videoId, author: header.author ?? "", ...summary }));
  }
  const practiceTimer = setInterval(tickPractice, 1000);

  // --- A running class. ---
  const start = args.start ?? null;
  let classRun: ClassRunner | null = null;
  let classDone = false;
  if (start?.kind === "class" && start.week) {
    // A My Week session: "Next video" waits for a click; after the last video the card says "Workout complete".
    classRun = createSessionRunner({
      cls: start.cls,
      run: start.run,
      videoId,
      onChange: () => render(),
      open: (url) => location.assign(url),
      onDone: () => dropFromAddress("class"),
    });
    // The next video of a session was opened by a click on the last page; if the browser still keeps it paused,
    // a clear "Start workout" on the card (a click there is a fresh user gesture).
    if (start.run.index > 0) {
      setTimeout(() => {
        const video = findPlayerVideo() ?? args.video;
        if (destroyed || !video.paused || video.ended || player?.getState().ad) return;
        showNotice({ text: sessionContent.blocked, answers: [{ answer: "startVideo", label: sessionContent.startNext }] }, false);
      }, sessionSettings.blockedCheckMs);
    }
  } else if (start?.kind === "class") {
    fillClassInfo(start.cls, videoId, { title: args.title, creator: header.author ?? "", durationSeconds: header.duration ?? 0 });
    classRun = createClassRunner({
      cls: start.cls,
      run: start.run,
      onChange: () => render(),
      open: (url) => location.assign(url),
      onStop: () => {
        dropFromAddress("class");
        showNotice(plainNotice(wiringContent.classStopped));
      },
      onClassDone: () => {
        classDone = true;
        dropFromAddress("class");
      },
    });
  }

  // --- "Add to class" list. ---
  let classChoices: ClassChoice[] | undefined;

  const render = (): void => {
    if (destroyed || !player) return;
    const state = player.getState();
    const waitForMe = player.getWaitForMe();
    const ready = player.isReady();
    args.render({
      status: "ready",
      ready,
      moves: segmentMoves,
      player: toV2(state, endedHere),
      voice: "off",
      ...header,
      session: classDone ? undefined : classRun?.progress(),
      edit: describeEditList(version, segments, ready ? -1 : state.index, state.finished, note, skipTalk),
      options: shownOptions({ waitForMe, skipTalk, mirror, fullTimer, cues: cuesOn, music: instead?.isOn() ?? false }),
      canLonger: canLonger(state, waitForMe, segments.length),
      notice,
      moods: kindList,
      mood: kind,
      musicWaiting: instead?.waiting() ?? false,
      classChoices,
      restLine: classRun?.restLine(),
      moment: describeMoment(state, version.steps, segments, Date.now()),
      timeLeft: timeLeft(),
      ad: adMoment(state.ad, state.finished || endedHere, hasPlayed),
      playerError: playerBroken,
      timeline: timelineInput(state.index),
      cutting: args.cutting?.() ?? false,
      preference: preferenceLine(
        { saved: savedVersion !== null, same: savedVersion !== null && sameVersion(version, savedVersion), original: usingOriginal, justSaved, edited: isChanged(version, skipTalk) },
        usingOriginal && sameVersion(version, plainCut()),
      ),
      preferenceSaved: savedVersion !== null,
      drawerOpen: listOpen,
      hint: hintShown,
    });
    shownProgress = progressKey();
  };

  let wasFinished = false;
  /**
   * True when the last part runs into the video's own end and the guard below stopped it there. The segment player
   * waits for the part's end time, which a part ending at (or after) the video's last frame never reaches; the video
   * would end and YouTube's autoplay would open some other video, ending a class.
   */
  let endedHere = false;
  function versionEnded(finished: boolean): void {
    if (finished && !wasFinished) {
      logPractice(true);
      classRun?.finished();
    } else if (!finished && wasFinished) classRun?.resumed();
    wasFinished = finished;
  }
  const onChange = (state: SegmentPlayerState): void => {
    if (endedHere && state.index !== segments.length - 1) endedHere = false;
    followAd(state.ad);
    render();
    // A hold has started (Wait for me is on): one chime, once. The video is silent then.
    const nowHolding = state.phase === "holding" && state.extraSeconds === 0 && player?.getWaitForMe();
    if (nowHolding && !holding && cuesOn) ding();
    holding = Boolean(nowHolding);
    versionEnded(state.finished || endedHere);
  };
  /** Stops the video just before its own end on the last part, and picks up a replay after that. */
  const guardEnd = (event: Event): void => {
    const video = findPlayerVideo() ?? args.video;
    if (event.target !== video || !player) return;
    const state = player.getState();
    // During an ad the video's time and length are the ad's: the end of an ad is not the end of my version.
    if (state.ad) return;
    const onLast = state.index === segments.length - 1 && !state.finished;
    if (event.type === "timeupdate" && onLast && !endedHere && video.duration - video.currentTime < wiringSettings.endGuardSeconds) {
      endedHere = true;
      video.pause();
      onChange(player.getState());
    } else if (event.type === "play" && endedHere) {
      endedHere = false;
      onChange(player.getState());
    }
  };
  document.addEventListener("timeupdate", guardEnd, true);
  document.addEventListener("play", guardEnd, true);

  /** The play order of the current version, and the moves the card shows for it. */
  function order(): void {
    segments = playOrder(moves, version).segments;
    segmentMoves = segments.map(({ name, start, end }) => ({ name, start, end }));
  }

  /** Builds the play order and the one player for this video. Edits later change its list with setSegments. */
  function build(waitForMe: boolean | undefined): void {
    order();
    holding = false;
    const begin = args.begin ?? "ready";
    // Ready: the player pauses the video (after an ad, never during one) and waits for Start or a click on a move.
    player = createSegmentPlayer(findPlayerVideo() ?? args.video, segments, onChange, {
      waitForMe,
      findVideo: findPlayerVideo,
      ...(begin === "top" ? { startIndex: 0 } : begin === "ready" ? { ready: true } : {}),
      cueMuted: !cuesOn,
      cue: ding,
    });
    // Switched on while an ad plays (a pre-roll): the card says so from its first drawing.
    followAd(player.getState().ad);
  }

  /** Saves the version on the card as this video's preference, and the card's entry for the home page. */
  function save(): void {
    savedVersion = version;
    quietly(saveVersion(version));
    quietly(
      recordMyVersion({
        videoId,
        title: args.title,
        author: header.author ?? "",
        durationSeconds: header.duration ?? 0,
        changed: changedCount(version, skipTalk),
        seconds: versionSeconds(version) ?? 0,
        updatedAt: Date.now(),
      }),
    );
  }

  /**
   * Swaps in another version (an edit, the shared one, or an undo) without rebuilding the player: setSegments keeps
   * the part that is playing (with its hold or countdown) and the video where it is, and moves on softly only when
   * that part was just removed. So an edit while practising never jumps or stutters.
   */
  function replaceVersion(next: VideoVersion): void {
    version = next;
    // Nothing is saved here: an edit changes this practice only, until "Save changes".
    justSaved = false;
    order();
    player.setSegments(segments);
    render();
  }

  build(savedWait);
  if (featureFlags.music) {
    instead = createMusicInstead(
      {
        source: musicSource,
        mute: (onUnmutedByHand) => pageVideoMute(() => findPlayerVideo() ?? args.video, onUnmutedByHand),
        save: (on) => quietly(saveMusicInstead(on)),
        volume: insteadSettings.volume,
        onChange: () => render(),
      },
      savedMusic,
      adNow,
      (findPlayerVideo() ?? args.video).paused,
    );
  }

  // The music plays only while the video plays (Rachel, 2026-12-06: it went on with the video paused). A pause
  // counts once it has lasted `pauseGraceMs`, so a jump between parts doesn't cut the music.
  let pauseTimer = 0;
  const followPlay = (event: Event): void => {
    const video = findPlayerVideo() ?? args.video;
    if (event.target !== video || !instead) return;
    clearTimeout(pauseTimer);
    if (event.type === "pause") pauseTimer = window.setTimeout(() => video.paused && instead?.videoPaused(true), insteadSettings.pauseGraceMs);
    else instead.videoPaused(false);
  };
  document.addEventListener("pause", followPlay, true);
  document.addEventListener("playing", followPlay, true);

  /** The saved-preference line and "Remove saved preference" in ⋯. */
  function preference(what: "save" | "original" | "mine" | "remove"): void {
    if (what === "save") {
      save();
      usingOriginal = false;
      justSaved = true;
      if (undoVersion) showNotice(undefined);
      render();
    } else if (what === "original") {
      if (!savedVersion) return;
      usingOriginal = true;
      replaceVersion(plainCut());
    } else if (what === "mine") {
      if (!savedVersion) return;
      usingOriginal = false;
      replaceVersion(savedVersion);
    } else {
      const removed = savedVersion;
      if (!removed) return;
      savedVersion = null;
      usingOriginal = false;
      justSaved = false;
      quietly(removeSaved(videoId));
      quietly(forgetMyVersion(videoId));
      // The practice on the card goes on as it is; only next time is different. Undo saves it again.
      showNotice({ text: preferenceContent.removed, answers: [{ answer: "undo", label: undoContent.undo }] }, true, undoSettings.undoMs);
      undoPreference = removed;
    }
  }

  // The keys always talk to whichever player is current.
  const keys: PlayerController & { longer?: () => void } = {
    next: () => player.next(),
    again: () => player.again(),
    jumpTo: (index) => player.jumpTo(index),
    getState: () => player.getState(),
    // With "Hold longer" hidden the L key is left to YouTube (keys.ts takes it only when there is a `longer`).
    ...keyHandlers(() => player),
    destroy: () => {},
  };
  const detachKeys = attachKeys(keys);

  // A link with a shared version asks once whether to use it; my own version is never replaced without that yes.
  let shared: VideoVersion | null = null;
  if (start?.kind === "shared") {
    const decoded = decodeVersion(start.code, moves, videoId);
    const mine = encodeVersion(version);
    const theirs = encodeVersion(decoded.version);
    const same = mine.ok && theirs.ok && mine.text === theirs.text;
    if (decoded.fromShared && !same) {
      shared = decoded.version;
      notice = sharedNotice(loaded.fromSaved);
    } else dropFromAddress("shared");
  }
  // The AI cut waiting for an answer (offerNewCut).
  let newCutAnswer: ((use: boolean) => void) | null = null;
  if (args.betterCut && !notice) showNotice(plainNotice(wiringContent.newCutShown), true, wiringSettings.newCutNoticeMs);
  render();

  async function addToClass(classId: string | null): Promise<void> {
    classChoices = undefined;
    const info = { title: args.title, creator: header.author ?? "", durationSeconds: header.duration ?? 0 };
    try {
      const cls = classId ?? (await saveNewClass(classText.defaultName)).id;
      const result = await saveAddVideo(cls, videoId, info);
      showNotice(plainNotice(result.ok ? wiringContent.addedTo(result.cls.name) : result.problem));
    } catch {
      showNotice(plainNotice(wiringContent.addFailed));
    }
  }

  return {
    command(command) {
      if (command === "next" || command === "go") player.next();
      else if (command === "again") player.again();
      else if (command === "longer" && featureFlags.holdLonger) player.longer();
    },
    edit(action) {
      if (action.type === "play") {
        const index = segments.findIndex((segment) => segment.stepId === action.id);
        if (index >= 0) player.jumpTo(index);
        return;
      }
      const before = version;
      const next = applyEdit(before, action, skipTalk);
      if (next === before) return;
      // Steps of the speed slider (keys, a drag) on one row are one change: Undo goes back to the speed before the
      // first of them, and the notice is shown once, not once per step.
      const undoBefore = action.type === "speed" && undoVersion && undoSpeedFor === action.id ? undoVersion : before;
      const playedBefore = new Set(segments.slice(0, Math.max(0, player.getState().index)).map((segment) => segment.stepId));
      note = "";
      replaceVersion(next);
      // Every edit acts at once and offers Undo for a few seconds, instead of asking first; Undo puts back the
      // version before this one edit. Not while the card still asks about a shared version: that question stays
      // until it is answered.
      const undo = shared ? null : undoText(action, before);
      // Playing, and a reorder put a move before the current one that did not play before it (the dragged row, or
      // one the current move was dragged past): Restart from first move is offered. The video only goes back on it.
      const state = player.getState();
      const movedAhead =
        action.type === "move" &&
        !player.isReady() &&
        !state.finished &&
        segments.slice(0, Math.max(0, state.index)).some((segment) => !playedBefore.has(segment.stepId));
      if (undo) {
        offerUndo(undoBefore, undo, movedAhead, undoMs(action, movedAhead));
        undoSpeedFor = action.type === "speed" ? action.id : null;
      } else if (undoVersion) showNotice(undefined);
    },
    option(option, on) {
      if (option === "waitForMe") {
        player.setWaitForMe(on);
        quietly(chrome.storage.local.set({ [editCardSettings.waitForMeKey]: on }));
      } else if (option === "skipTalk") {
        // Remembered for every video. This card follows at once only while it shows an unedited new version (or the
        // plain cut this time): a saved preference keeps its own skips, and edits are never undone behind the user.
        const before = fresh;
        const plainBefore = plainCut();
        skipTalk = on;
        quietly(chrome.storage.local.set({ [editCardSettings.skipTalkKey]: on }));
        fresh = withSpeed(freshVersion(videoId, moves, skipTalk), newVideoSpeed);
        if (!savedVersion && sameVersion(version, before)) replaceVersion(fresh);
        else if (usingOriginal && sameVersion(version, plainBefore)) replaceVersion(plainCut());
      } else if (option === "mirror") {
        mirror = on;
        quietly(setAndSaveMirror(on));
        // The choice is saved, but an ad is never flipped; it shows once the ad is over.
        if (adNow) setMirror(false);
      } else if (option === "fullTimer") {
        fullTimer = on;
        quietly(chrome.storage.local.set({ [editCardSettings.fullTimerKey]: on }));
      } else if (option === "cues") {
        cuesOn = on;
        player.setCueMuted(!on);
        quietly(chrome.storage.local.set({ [wiringSettings.cuesKey]: on }));
      } else if (featureFlags.music) {
        // The click on the switch is the user gesture the browser asks for before any sound. During an ad the
        // choice is saved and the music waits for the ad to end; switching off gives the sound back at once.
        instead?.set(on);
      }
      render();
    },
    action(action) {
      // An action of a hidden extra (`featureFlags`) does nothing; its control is not drawn either.
      if (!actionAllowed(action)) return;
      switch (action.type) {
        case "share": {
          const link = shareUrl(videoId, version);
          if (!link.ok) showNotice(plainNotice(link.problem));
          else void copyText(link.text).then((ok) => showNotice(plainNotice(ok ? wiringContent.linkCopied : wiringContent.copyFailed)));
          return;
        }
        case "pickClass":
          if (classChoices) {
            classChoices = undefined;
            render();
            return;
          }
          void listClasses()
            .catch(() => [])
            .then((list) => {
              classChoices = list.map((cls) => ({ id: cls.id, name: cls.name }));
              render();
            });
          return;
        case "addToClass":
          void addToClass(action.classId);
          return;
        case "mood":
          // "Calm · Upbeat": remembered for this video; a playing track blends into the other kind.
          if (!isKind(action.mood) || action.mood === kind) return;
          kind = action.mood;
          musicSource.setTracks(trackSettings.kinds[kind].tracks);
          quietly(saveKindOverride(videoId, kind));
          render();
          return;
        case "answer":
          if (action.answer === "startVideo") {
            showNotice(undefined);
            void (findPlayerVideo() ?? args.video).play().catch(() => {});
            return;
          }
          if (action.answer === "undo" && undoPreference) {
            // "Preference removed · Undo": save it again, as it was.
            const back = undoPreference;
            savedVersion = back;
            quietly(saveVersion(back));
            quietly(
              recordMyVersion({
                videoId,
                title: args.title,
                author: header.author ?? "",
                durationSeconds: header.duration ?? 0,
                changed: changedCount(back, skipTalk),
                seconds: versionSeconds(back) ?? 0,
                updatedAt: Date.now(),
              }),
            );
            showNotice(plainNotice(preferenceContent.restored));
            return;
          }
          if (action.answer === "restart") {
            // Only on this click does the video go back: to the first move of the new order.
            showNotice(undefined);
            player.jumpTo(0);
            return;
          }
          if (action.answer === "undo") {
            const back = undoVersion;
            if (!back) return;
            note = "";
            replaceVersion(back);
            showNotice(plainNotice(undoContent.undone));
            return;
          }
          if (action.answer === "useNewCut" || action.answer === "keepMyCut") {
            const answer = newCutAnswer;
            newCutAnswer = null;
            showNotice(undefined);
            answer?.(action.answer === "useNewCut");
            return;
          }
          dropFromAddress("shared");
          if (action.answer === "useShared" && shared) {
            const next = shared;
            shared = null;
            note = "";
            replaceVersion(next);
            showNotice(plainNotice(wiringContent.sharedUsed));
          } else {
            shared = null;
            showNotice(undefined);
          }
          return;
        case "rest":
          if (action.what === "skip") classRun?.skipRest();
          else classRun?.stop();
          return;
        case "preference":
          preference(action.what);
          return;
        case "dismissHint":
          hintShown = false;
          dismissHint();
          render();
          return;
        case "list":
          listOpen = action.open;
          quietly(chrome.storage.local.set({ [editCardSettings.listOpenKey]: action.open }));
          return;
      }
    },
    jump(index) {
      if (index >= 0 && index < segments.length) player.jumpTo(index);
    },
    refresh() {
      render();
    },
    unsavedChanges() {
      return !sameVersion(version, savedVersion ?? fresh);
    },
    isReady() {
      return player.isReady();
    },
    offerNewCut(answer, coarserMoves) {
      // The shared-version question comes first; the new cut then waits for another visit.
      if (destroyed || shared) return;
      newCutAnswer = answer;
      showNotice(newCutNotice(coarserMoves), false);
    },
    destroy() {
      // Switching off or leaving the video ends the practice: it is logged if it was long enough.
      logPractice(false);
      destroyed = true;
      clearInterval(practiceTimer);
      document.removeEventListener("timeupdate", guardEnd, true);
      document.removeEventListener("play", guardEnd, true);
      clearTimeout(noticeTimer);
      classRun?.destroy();
      detachKeys();
      player.destroy();
      setMirror(false);
      document.removeEventListener("pause", followPlay, true);
      document.removeEventListener("playing", followPlay, true);
      clearTimeout(pauseTimer);
      instead?.destroy();
    },
  };
}
