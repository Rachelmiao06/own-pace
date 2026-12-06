// Text and settings for the panel, kept as data so copy changes do not touch logic.
import type { Command, PaceMode, Speed, VoiceStatus } from "../../shared/types";

// ---------------------------------------------------------------------------------------------
// Version 2 card (panel-v2.ts). All of its words and timings live here.
// ---------------------------------------------------------------------------------------------

export const cardSettings = {
  /** How long the acknowledgement of a command stays on the card (ms). */
  ackMs: 1500,
  /** How long a short confirmation toast ("Added to My Week") stays (ms). */
  flashMs: 2500,
  /** How long the Schedule / Save to Library confirmation stays under the header (ms). */
  weekConfirmMs: 12000,
  /** A press on the header that moves less than this is a click (collapse), more is a drag (px). */
  dragThresholdPx: 5,
  /** While dragging, at least this much of the card's top stays inside the window (px). */
  dragKeepVisiblePx: 64,
  /** How small and how big the fullscreen timer can be dragged by its corner (1 = as drawn). */
  timerScaleMin: 0.75,
  /** Its size when it first shows: big enough to read from the mat (Rachel: 1 was too small). */
  timerScaleStart: 1.4,
  timerScaleMax: 2.5,
  /** The settings view keeps the card's height from the follow-along view, but never less than this (px), so the
   *  switches have room even on a short card. The window's height still caps it; then only the list scrolls. */
  settingsMinHeightPx: 380,
  /** Rows the move list shows before "All moves" opens the rest. */
  compactRows: 3,
  /** The YouTube player; the off switch is pinned inside its top-right corner. */
  playerSelector: "#movie_player",
  /** YouTube's own buttons in the player's top-right corner; the off switch stays left of them. */
  playerTopButtonsSelector: ".ytp-chrome-top-buttons",
  /** The off switch's distance from the player's top and right edges when nothing is there (px). */
  playerInsetPx: 12,
  /** Space between the off switch and YouTube's top-right buttons (px). */
  playerGapPx: 8,
  /** While off and the player is not built yet, look for it again after this long (ms). */
  playerRetryMs: 500,
  /** While the switch sits in the player, how often it checks that YouTube's buttons have not moved (ms). */
  playerRecheckMs: 1000,
  /** A second press on the same control within this long is ignored, as is the second click of a double (ms). A
   *  double press used to undo itself: Edit moves opened and closed, Duplicate made two copies (eval F3). */
  repeatPressMs: 400,
  /** Over the video the card folds itself only after the move has played this long, and never while the pointer
   *  is on it or Edit moves is open, so a double-click's second click never lands on YouTube (eval F6) (ms). */
  autoFoldDelayMs: 1000,
};

export const cardContent = {
  wordmark: "unrush",
  name: "FlowQ",
  switchOn: "FlowQ on",
  switchOff: "FlowQ off",
  /** A click on the header no longer folds the card (Rachel: clicking the title folded everything); the arrow does. */
  headerTitle: "Drag to move the card",
  /** The header while the card is folded by hand: a click opens it again. */
  headerFoldedTitle: "Click to open the card, drag to move it",
  foldLabel: "Fold the card",
  unfoldLabel: "Open the card",
  /** The header's hover text while the card folded itself so the video stays visible (a narrow window, a move playing). */
  headerOpenTitle: "Folded so you can see the video · click to open the card",
  /** The small chip the card becomes in fullscreen: its words open the card. */
  /** Fullscreen while on: the chip names the move and its time left; without a move, just the name. */
  chipOpen: "FlowQ",
  /** Fullscreen, when FlowQ has paused the video for you: the chip names what comes next, and a click goes on. */
  chipPaused: "Paused",
  /** The fullscreen timer's corner. */
  fullTimerResize: "Drag to make it bigger or smaller",
  fullTimerClose: "Close the timer",
  fullTimerMove: "Drag to move. Drag the corner to resize",
  /** The card's ×: hides the card; FlowQ keeps running. */
  hideCardLabel: "Hide FlowQ (it keeps running; the toolbar icon brings it back)",
  chipOpenLabel: "Show the card with my moves",
  loading: "Reading the video…",
  /** The loading state's words: the title (three blinking dots follow it) and a small line under it. */
  loadingTitle: "Reading the video",
  loadingHint: "Finding the moves · the video keeps playing",
  noCaptionsFallback: "Couldn't read this video's captions or chapters, so there are no moves to show. The video plays as usual.",
  /** No moves and no Gemini key: what would help. Settings are reached from the FlowQ icon in Chrome's toolbar. */
  noMovesNoKey:
    "This video has no captions or chapters. FlowQ can still cut it if you add a Gemini key in Settings (the gear on this card).",
  /** The no-moves line, first words: what the video had (issue 111), one case each. */
  found: {
    nothing: "This video has no captions or chapters.",
    none: "This video has no captions",
    unreadable: "This video's captions couldn't be read",
    script: "This video's captions are in a language FlowQ can't read yet",
    chaptersToo: ", and its chapters aren't moves.",
    read: "This video's captions don't name the moves.",
    readBoth: "This video's captions and chapters don't name the moves.",
    reload: "Reload the page to try again.",
  },
  /** …then what would help (no Gemini key saved), or that nothing changes. */
  addKeyHint: "FlowQ can still cut it, in any language, if you add a Gemini key in Settings (the gear on this card).",
  playsAsUsual: "There are no moves to show; the video plays as usual.",
  /** Today's limit for new cuts is used up: FlowQ's server cap (src/lib/flowq-server.ts), or the user's own key's. */
  noMovesLimit: "Today's limit for cutting new videos is used up. Try again tomorrow; videos already cut still work.",
  /** A Gemini key is saved and Gemini did not answer within a minute. */
  noMovesTimeout: "Gemini took too long to cut this video. Try again later.",
  /** The Reading state while Gemini watches a video nothing else could cut. */
  geminiWatching: "Gemini is watching the video · about 15 s",
  /** A Gemini key is saved and Gemini gave nothing for another reason. */
  noMovesGeminiFailed: "Gemini couldn't cut this video right now. Try again later.",
  /** The Reading and Cutting states on the timeline. */
  readingTitle: "Reading the video",
  readingHint: "Finding where each move starts…",
  cuttingTitle: "Cutting into moves",
  cuttingHint: "Refining move boundaries…",
  /** "0:24 left": the word after the countdown. */
  left: "left",
  /** The list icon's label: it shows or hides the list of moves. */
  /** The button that shows and hides the move list. */
  movesPill: "Moves",
  listShow: "Show my moves",
  listHide: "Hide my moves",
  /** A part of the timeline, for a screen reader and the tooltip: "Jump to Downward dog". */
  timelineLabel: "My version, part by part",
  jumpToPart: (name: string): string => `Jump to ${name}`,
  errorFallback: "Something went wrong while reading this video.",
  noMoves: "No moves were found in this video.",
  beforeFirstMove: "Get ready",
  /** Ready (#96): under the first move's name until Start. */
  readyText: "Ready · the video waits for Start",
  start: "Start",
  startLabel: "Start my version from its first move",
  /** While a move plays: what plays after it in my order. */
  upNext: (name: string): string => `Up next: ${name}`,
  waitingPrefix: "Waiting for you",
  nextPrefix: "Next:",
  /** Drawn after the label of the pink Next button; decorative (hidden from screen readers). */
  nextArrow: "→",
  lastMove: "Last move",
  /** "Move 3 of 12": the progress line while a move plays. */
  progress: (n: number, total: number): string => `Move ${n} of ${total}`,
  /** The extra-hold badge after Hold longer, counting down: "Holding 15 s longer". */
  holdingLonger: (amount: string): string => `Holding ${amount} longer`,
  /** "15 s": an extra hold under a minute (a longer one is written "1:15"). */
  seconds: (n: number): string => `${n} s`,
  /** The cover in the header. Only an 11-character video id ever goes into it. */
  thumbnailUrl: (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  /** "20 min": how long my version plays, in the header line (the video's own length when that is not known). */
  lengthLabel: (seconds: number): string => `${Math.max(1, Math.round(seconds / 60))} min`,
  /** "12 moves". */
  moveCount: (n: number): string => (n === 1 ? "1 move" : `${n} moves`),
  metaSeparator: " · ",
  /** Read out for the check mark on a move already done. */
  doneLabel: "done",
  again: "Repeat",
  next: "Next move",
  /** The primary button's word when no move name follows it (Reading, Cutting, the last move). */
  nextShort: "Next",
  go: "Go on",
  againLabel: "Play this move again from its start",
  nextLabel: "Skip to the next move now",
  /** "Next move: Low lunge". */
  nextToLabel: (name: string): string => `Next move: ${name}`,
  goLabel: "Go on from here",
  back: "Back",
  wait: "Wait",
  longer: "Hold longer",
  skip: "Skip",
  backLabel: "Back to the previous move",
  waitLabel: "Wait here",
  longerLabel: "Pause 15 seconds longer at the end of this move, then go on",
  skipLabel: "Skip this move",
  toolsLabel: "More commands",
  finished: "Done",
  finishedHint: "Well done. Take a breath.",
  restPrefix: "Rest",
  /** "Video 2 of 3". */
  sessionPosition: (n: number, total: number): string => `Video ${n} of ${total}`,
  paceLabel: "Pace",
  speedLabel: "Speed",
  moves: "Moves",
  movesOpen: "All moves",
  movesClose: "Fewer moves",
  movesOpenLabel: "Show all moves",
  movesCloseLabel: "Show fewer moves",
  listLabel: "Moves in this video",
  jumpLabel: (name: string, time: string): string => `Jump to ${name}, ${time}`,
  voiceToggleOn: "Voice on",
  voiceToggleOff: "Voice off",
  voiceToggleLabel: "Voice commands",
};

/** The pace modes, in the order the control shows them. */
export const paceModes: { mode: PaceMode; label: string }[] = [
  { mode: "wait", label: "Wait for me" },
  { mode: "flow", label: "Flow" },
  { mode: "play", label: "Just play" },
];

/** Speed labels: "0.75x". */
export const speedLabel = (speed: Speed): string => `${speed}x`;

/** The short acknowledgement shown after a command. Speed commands also say the new speed. */
export const commandAcks: Record<Command, (speed: Speed) => string> = {
  next: () => "Next move",
  again: () => "Repeat move",
  back: () => "Back",
  wait: () => "Waiting",
  go: () => "Go",
  longer: () => "15 s longer",
  slower: (speed) => `Slower: ${speedLabel(speed)}`,
  faster: (speed) => `Faster: ${speedLabel(speed)}`,
  skip: () => "Skipped",
};

/** The word beside the voice dot. "off" shows no dot and no word. */
export const voiceWords: Record<VoiceStatus, string> = {
  off: "",
  listening: "Listening",
  heard: "Heard",
  denied: "Mic blocked",
  unavailable: "Voice not available",
};

// ---------------------------------------------------------------------------------------------
// Edit my version (edit-view.ts, edit-list.ts, controller.ts). All of its words and settings live here.
// ---------------------------------------------------------------------------------------------

export const editCardSettings = {
  /**
   * chrome.storage.local key for whether the move list is open. Missing: open, so a new user sees the list the first
   * time a video is Ready; after that the list icon's last choice is kept (Rachel via coach, 2026-12-03).
   */
  listOpenKey: "ownPace.listOpen",
  /** chrome.storage.local key for the "Wait for me" switch (one global choice, this computer only). */
  waitForMeKey: "ownPace.waitForMe",
  /** chrome.storage.local key: "Skip intro and talk" (issue 104). Missing means off: talk plays like any move. */
  skipTalkKey: "ownPace.skipTalk",
  /** "Time left in fullscreen" (the gear): off unless the user turns it on. */
  fullTimerKey: "ownPace.fullTimer",
  /** A press on a row becomes a drag once the pointer moved more than this (px); less is a click that plays it. */
  dragThresholdPx: 5,
  /** While dragging a row, the list scrolls when the pointer is this close to its top or bottom (px). */
  dragScrollEdgePx: 32,
  /** …but never more than this share of the list's height at each end: in a list one or two rows tall (150% zoom)
   *  a 32 px band covered it all and a drag ran to the top (eval F5). */
  dragScrollEdgeShare: 0.2,
  /** The most the list scrolls per frame near an edge (px); less the nearer the pointer is to the middle. */
  dragScrollStepPx: 6,
  /**
   * The speed slider in an open row moves in steps this fine while dragging (the speed itself is rounded to the
   * edit feature's `speedStep`), so the thumb glides instead of jumping.
   */
  speedSliderStep: 0.01,
  /** A drag that lands within this much of 1× snaps to 1× (gentle: 0.95× and 1.05× can still be reached). */
  speedSnap: 0.04,
  /** The feel of a drag (Rachel, 2026-12-03: "like Reminders or Linear"). Set on the list as CSS variables. */
  drag: {
    /** The row lifts: scale and shadow come in over this long (ms). */
    liftMs: 120,
    /** How much bigger a lifted row is. */
    liftScale: 1.02,
    /** A slight tilt of the lifted row (degrees); 0 is calmer and was chosen. */
    liftTiltDeg: 0,
    /** The other rows slide out of the way over this long (ms), ease-out. */
    slideMs: 180,
    slideEase: "cubic-bezier(0.2, 0, 0, 1)",
    /** The dropped row settles into its slot over this long (ms), a short spring with a tiny overshoot. */
    settleMs: 200,
    settleEase: "cubic-bezier(0.34, 1.32, 0.64, 1)",
  },
  /** Gap between a row's button and the menu or speed choice it opens (px). */
  popGapPx: 4,
};

export const editContent = {
  listLabel: "My version of this video. Click a move to play it. In Edit moves: drag to reorder, the copy icon repeats a move, Skip leaves it out.",
  /** The read-only list's link into editing, and back (the reference card). */
  editMoves: "Edit moves",
  editMovesLabel: "Edit moves: reorder, repeat, skip, or change a move's speed",
  done: "Done editing",
  doneLabel: "Done editing moves",
  /** Above the speed column while editing, so "1× ▾" reads as something to change. */
  speedHead: "Speed",
  /** Above the slider in the speed menu. */
  speedCustom: "Custom",
  /** Edit mode (the reference): a title, each row's ⋯ opening Speed / Duplicate / Skip, Save as preference below. */
  editTitle: "Edit moves",
  moreLabel: (name: string): string => `Speed, duplicate or skip ${name}`,
  duplicate: "Duplicate",
  saveAsPreference: "Save as preference",
  updatePreference: "Update preference",
  savedPreference: "✓ Saved as your preference",
  saveAsPreferenceHint: "Use these edits next time you play this video.",
  /** The row (name and length): plays that move now; Alt with the up or down arrow moves it. */
  playLabel: (name: string, length: string, removed: boolean, place: number, total: number): string =>
    `${removed ? `${name}, ${length} long, removed` : `Play ${name}, ${length} long`}. Place ${place} of ${total}`,
  /** Read with the row (aria-description): how to move it by keyboard. */
  rowHint: "Alt plus up or down arrow moves it.",
  /** The speed chip: opens the speed choice. */
  speedChipLabel: (name: string, speed: string): string => `${tooltipContent.speed}: ${name}, ${speed}`,
  /** The row's + and −, and Restore on a skipped row. */
  /** + and − said what they do only in a tooltip; now: a copy icon ("Duplicate move") and the word "Skip". */
  plus: "",
  minus: "Skip",
  skipLabel: (name: string): string => `${tooltipContent.skip}: ${name}`,
  removeCopyLabel: (name: string): string => `${tooltipContent.removeCopy}: ${name}`,
  restore: "Restore",
  restoreLabel: (name: string): string => `${tooltipContent.restore}: ${name}`,
  /** The speed choice's three quick values. */
  speedPresets: [0.75, 1, 1.25],
  /** Said after a row moved by keyboard or drag. */
  movedTo: (name: string, place: number, total: number): string => `${name} moved to place ${place} of ${total}.`,
  /** The row button's accessible name; it opens the row's settings. */
  rowLabel: (name: string, length: string, removed: boolean): string =>
    `${name}, ${length} long${removed ? ", removed" : ""}. Settings`,
  speedLabel: "Speed for this move",
  /** "0.85×": the value next to the speed slider and the tag on a changed row. */
  speed: (speed: number): string => `${speed}×`,
  /** The small link under the slider when the speed is not 1×. */
  speedReset: "Reset to 1×",
  speedResetLabel: (name: string): string => `Set ${name} back to normal speed`,
  /** Said after the speed changed by keyboard or the reset link. */
  speedSet: (name: string, speed: string): string => `${name} at ${speed}.`,
  copy: "+ Copy",
  copyLabel: (name: string): string => `${tooltipContent.plus}: ${name}`,
  remove: "Remove",
  removeLabel: (name: string): string => `Remove ${name}; it stays in the list and can be put back`,
  putBack: "Put back",
  putBackLabel: (name: string): string => `Put ${name} back`,
  deleteCopy: "Delete copy",
  deleteCopyLabel: (name: string): string => `Delete this copy of ${name}`,
  playFrom: "Play from here",
  playFromLabel: (name: string): string => `Play from ${name}`,
  /** Tag on a copy. No number: after a drag "copy 2" could sit before the original. */
  copyTag: "Copy",
  /** Tag on a part the cutter marked as talk; such parts start removed. */
  /** Tag on a part the cutter marked as talk, by where it sits (issue 104): before the first move, between, after. */
  talkTags: { intro: "Intro", talk: "Talk", outro: "Outro" },
  /** Tooltip on that tag. */
  talkTagLabels: {
    Intro: "Intro: the teacher talking before the first move",
    Talk: "Talk: the teacher talking between moves",
    Outro: "Outro: the teacher talking after the last move",
  } as Record<string, string>,
  reset: "Reset to original",
  resetLabel: "Reset to original: every move back, in order, at normal speed, no copies. Undo stays for a few seconds",
  /** Shown once after loading when saved changes no longer fit the video's moves. */
  droppedNote: (n: number): string =>
    n === 1
      ? "1 saved move no longer matched this video and was left out."
      : `${n} saved moves no longer matched this video and were left out.`,
  unreadableNote: "Your saved version could not be read, so this is the original.",
  allRemoved: "Every move is removed. Put one back to play.",
  /** The gear: its accessible name is its tooltip. */
  settingsLabel: "Playback settings",
  /** The settings button is a gear now (Rachel: "⋯" did not read as settings); this is only its fallback text. */
  settingsButton: "",
  waitForMe: "Pause after each move",
  /** Rachel 2026-12-06: the label alone was unclear, so it gets a hint line like the Cues rows. */
  waitForMeHint: "The video stops when a move ends and waits until you press Next",
  /** ⋯ switch (issue 104): off by default, remembered across videos. */
  skipTalk: "Skip the talking",
  skipTalkHint: "Jump past intro, chat and outro",
  /** In place of that hint when the switch is on but no row is intro, talk or outro (nothing to skip). */
  noTalk: "No talking in this video",
  /** Under the title while Mirror is on, so a flipped picture is never a surprise; a click turns it off. */
  mirroredTag: "Mirrored",
  mirroredTagLabel: "Mirror is on. Click to turn it off",
  /** Added to "Up next: Neck rolls" while Wait for me is on. */
  waitsForYou: "waits for you",
  /** The same switch, one click away on the list's head whenever the video has intro, talk or outro. */
  skipTalkChip: "Skip the talking",
  skipTalkChipOn: "✓ Talking skipped",
  skipTalkChipLabel: (on: boolean): string => (on ? "The talking is skipped. Click to play it again" : "Skip the intro, chat and outro"),
  mirror: "Mirror video",
  mirrorHint: "Flips the video left to right, so it moves like your mirror",
  fullTimer: "On-screen timer",
  fullTimerHint: "Which move you're on and how much time is left, even in fullscreen",
  /** The settings view (the gear): its title, the way back, its one group heading, and the link to the full page. */
  settingsTitle: "Playback settings",
  settingsBack: "Back",
  settingsBackLabel: "Back to the moves",
  cuesHeading: "Cues",
  allSettings: "All settings",
  allSettingsLabel: "Open all FlowQ settings in a new tab",
};

// ---------------------------------------------------------------------------------------------
// Finding the card's features (issue: card features are hard to discover): tooltips on the icon controls, feedback
// after +, − and a drop, and one tip line the first time a cut finishes on this browser.
// ---------------------------------------------------------------------------------------------

/** One short, plain line per icon control. The control's accessible name starts with the same words. */
export const tooltipContent = {
  grip: "Drag to reorder",
  more: "Speed, duplicate, skip",
  plus: "Duplicate move",
  skip: "Skip move",
  removeCopy: "Remove this copy",
  restore: "Play this move again",
  speed: "Speed for this move",
  settings: "Playback settings",
  power: "FlowQ on/off",
};

export const tooltipSettings = {
  /** Hover this long before a tooltip shows (ms). Keyboard focus shows it at once. */
  delayMs: 400,
  /** Gap between the tooltip and what it must not cover (px). */
  gapPx: 6,
  /** Closest the tooltip comes to the card's sides (px). */
  edgePx: 4,
  /** After a press, tooltips wait until the pointer has moved this far (px): the list redraws under it. */
  quietPx: 8,
  /** Once one tooltip has shown, another within this long shows at once and without a fade (ms; motion pass tip 3). */
  warmMs: 800,
};

/**
 * The edit list's springy motion (Rachel, 2026-12-05: the drag is the core experience; it should feel cute, elastic,
 * jelly-like, very smooth). One spring language (spring.ts): stiffness pulls, damping calms, lower damping wobbles.
 * The lifted row grows with a little squash, hangs from the pointer and tilts with its speed, the other rows spring
 * out of the way, and on drop it settles with a small bounce. Entering and leaving Edit moves, a new copy and the skip
 * strike use the `slide` spring too. None of it moves under prefers-reduced-motion.
 */
export const editMotion = {
  /** How much bigger the lifted row is. */
  liftScale: 1.04,
  /** The squash on lift and on drop: how hard the row is flattened for a moment (scale units per second). */
  squashKick: 1.4,
  /** Tilt while dragging: degrees per px/ms of pointer speed, and the most it ever tilts. */
  tiltPerSpeed: 2.2,
  maxTiltDeg: 3,
  /** How little the grab point's distance from the row's middle can count (0–1): the row always tilts a bit. */
  minLever: 0.35,
  /** Stretch along the drag with speed: share per px/ms, and the most. */
  stretchPerSpeed: 0.035,
  maxStretch: 0.05,
  /** How quickly the measured pointer speed follows the real one each frame (0–1); lower is smoother. */
  speedSmoothing: 0.3,
  springs: {
    /** The lifted row's scale (grow, squash, settle back to 1 with a bounce). */
    lift: { stiffness: 600, damping: 22, mass: 1 },
    /** The lifted row's tilt: soft, so it wobbles once when the pointer stops. */
    tilt: { stiffness: 260, damping: 12, mass: 1 },
    /** The other rows sliding out of the way: quick, with a slight overshoot. Also edit mode, copy and strike. */
    slide: { stiffness: 500, damping: 30, mass: 1 },
    /** The dropped row gliding into its slot. */
    settle: { stiffness: 420, damping: 24, mass: 1 },
  },
  /** Entering Edit moves, the rows' grips and ⋯ come in one after another, this much apart (ms), at most this many. */
  staggerMs: 18,
  staggerRows: 8,
  /** If the page stops drawing frames (a hidden tab), a drop still finishes after this long (ms). */
  settleTimeoutMs: 1200,
};

/** The one-time tip line at the top of the move list. */
export const hintContent = {
  text: "Drag the handles to reorder moves. Use the copy icon to repeat a move.",
  dismiss: "×",
  dismissLabel: "Dismiss this tip for good",
};

export const hintSettings = {
  /** chrome.storage.local key: true once the tip has been shown on this browser (it never shows again). */
  seenKey: "ownPace.editTipSeen",
};

// ---------------------------------------------------------------------------------------------
// Wiring the merged features onto the card (issue #27): +15 s, spoken cues, share, practice log, music, classes.
// All words and settings live here (wiring-view.ts, practice.ts, my-versions.ts, controller.ts, class-run.ts).
// ---------------------------------------------------------------------------------------------

export const wiringSettings = {
  /** chrome.storage.local key for the "Spoken cues" switch (one global choice; missing = playback's default). */
  cuesKey: "ownPace.cues",
  /** chrome.storage.local key for the card's own list of videos with a saved version (for the home page). */
  myVersionsKey: "ownPace.myVersions",
  /** Bumped when the saved shape of the list above changes; another number reads as empty. */
  myVersionsFormat: 1,
  /** How long a quiet notice such as "Link copied" stays (ms). */
  noticeMs: 2500,
  /** "Better moves are ready" stays a little longer: the list under it has just changed. */
  newCutNoticeMs: 5000,
  /** How long the music stays lowered for a spoken line (ms): chime plus "Next: Downward dog". */
  duckMs: 2600,
  /** Switching off (or leaving the video) logs a practice only after this much playing (seconds). */
  minPracticeSecondsWhenStopped: 60,
  /** A version that plays to its end logs a practice after this much playing (seconds), so a scrub to the end does not. */
  minPracticeSecondsWhenFinished: 30,
  /** Playing time is counted once a second; a longer gap (a sleeping laptop) counts as at most this (ms). */
  maxTickGapMs: 5000,
  /** On the last part, the video is stopped this close to its own end (seconds). YouTube counts a video paused within about 0.5 s of its end as ended and its autoplay opens another video, which would end a class. */
  endGuardSeconds: 1.5,
};

export const wiringContent = {
  settings: "Settings",
  settingsLabel: "Open FlowQ settings (the Gemini key, and more)",
  /** The one line the card shows while YouTube plays an ad (Rachel's rule: say it, never look frozen). */
  adBeforeStart: "An ad is playing. Your practice starts when it ends.",
  /** The same, for an ad in the middle of the practice. */
  adInMiddle: "An ad is playing. Your practice carries on when it ends.",
  /** The one line the card shows while YouTube's player shows its own error screen instead of the video. */
  playerError: "YouTube can't play this video right now. Reload the page to try again.",
  /** The quiet button while a move plays; its small hint says how much it adds. */
  longer: "Hold longer",
  longerHint: "+15 s",
  /** Its tooltip and accessible label: one plain sentence of what happens. */
  longerLabel: "Pause 15 seconds longer at the end of this move, then go on",
  cues: "Chime",
  cuesHint: "A soft ding before the next move",
  /** Playback settings (2026-12-06): the one music switch. It mutes the video and plays FlowQ's Calm music instead. */
  music: "Music instead of the video's sound",
  musicHint: "Mutes the video and plays calm, chill or upbeat music. The chime still marks each new move.",
  /** In place of that hint while the browser keeps the page silent until a click (the video is not muted yet). */
  musicWaiting: "The music starts when you click or press a key on the page.",
  /** The small "Calm · Upbeat" choice under the music switch. */
  moodLabel: "Kind of music",
  share: "Share my version",
  shareLabel: "Copy a link to my version of this video",
  linkCopied: "Link copied",
  copyFailed: "Could not copy the link",
  addToClass: "Add to class",
  addToClassLabel: "Add this video to a class",
  pickClass: "Add to which class?",
  /** My Week (issue #70): the open video into the Unscheduled tray, and My Week on the home page. */
  addToWeek: "Add to My Week",
  addToWeekLabel: "Put this video in My Week's Unscheduled list",
  addedToWeek: "Added to My Week",
  alreadyInWeek: "Already in My Week",
  addToWeekFailed: "Couldn't add it to My Week",
  openWeek: "Open My Week",
  openWeekLabel: "Open My Week, where you plan your week",
  newClass: "+ New class",
  /** "Added to Morning". */
  addedTo: (name: string): string => `Added to ${name}`,
  addFailed: "Could not add it to the class",
  sharedAsk: "Use the shared version?",
  sharedYes: "Yes",
  sharedKeepMine: "Keep mine",
  sharedNo: "No thanks",
  sharedUsed: "Using the shared version",
  /** The AI cut replaced the quick cut (nothing was edited). */
  newCutShown: "Better moves are ready",
  /** The AI cut is ready, but this video has saved changes: ask first. Taking it starts my version afresh. */
  newCutAsk: "Better moves are ready. Using them clears your changes to this video.",
  newCutYes: "Use the new cut",
  newCutNo: "Keep mine",
  /** Gemini's cut is clearly coarser than the one playing: offered, never swapped in ("Gemini found 6 moves"). */
  coarserAsk: (n: number): string => (n === 1 ? "Gemini found 1 move" : `Gemini found ${n} moves`),
  coarserYes: "Use them",
  coarserNo: "Keep these",
  skipRest: "Skip rest",
  skipRestLabel: "Open the next video now",
  stopClass: "Stop",
  stopClassLabel: "Stop the class here",
  classStopped: "Class stopped",
};

// ---------------------------------------------------------------------------------------------
// Card polish (issue #30): the calm "Next" moment during a jump, the "Skipping…" line, and Undo after a remove or a
// reset. All words and settings live here (moment-view.ts, controller.ts, panel-v2.ts).
// ---------------------------------------------------------------------------------------------

export const momentContent = {
  /** The small word above the next move's name while the video jumps there. */
  next: "Next",
  /** While a short removed stretch plays fast and quiet: "Skipping Plank…". */
  skippingMove: (name: string): string => `Skipping ${name}…`,
  /** The removed stretch was talk. */
  skippingTalk: "Skipping the talk…",
  /** The removed stretch has no move of its own (a short pause between two moves). */
  skippingPause: "Skipping a short pause…",
};

export const undoSettings = {
  /** How long "Removed · Undo" stays on the card (ms). After that the change stays. */
  undoMs: 5000,
  /** "Copy added · Undo": the new row is highlighted too, so a little shorter (ms). */
  copyMs: 4000,
  /** The same notice when it also offers Restart from first move: a little longer, two choices to read (ms). */
  restartMs: 8000,
};

export const undoContent = {
  undo: "Undo",
  /** After a reorder that put a move before the one playing: go back to the first move of the new order. */
  restart: "Restart from first move",
  /** "Plank removed". */
  removed: (name: string): string => `${name} removed`,
  copyDeleted: "Copy deleted",
  /** + on a row (the new row is highlighted, so it needs no name). */
  copied: "Copy added",
  /** − on a move from the cut, and on a copy. */
  skipped: (name: string): string => `${name} skipped`,
  copyRemoved: "Copy removed",
  restored: (name: string): string => `${name} restored`,
  /** Once a speed change is committed: "Squats at 0.85×". */
  speedChanged: (name: string, speed: string): string => `${name} at ${speed}`,
  /** After a drag or Move up / Move down. */
  reordered: "Move reordered",
  reset: "Back to the original",
  undone: "Undone",
};

// ---------------------------------------------------------------------------------------------
// Progress while a move plays (issue: card controls and progress are unclear): "Move 4 of 12", "about 18 min left"
// and one slim bar, in place of the row of dots.
// ---------------------------------------------------------------------------------------------

export const progressContent = {
  position: cardContent.progress,
  /** "about 18 min left": from the play order, speed applied. */
  minutesLeft: (n: number): string => `about ${n} min left`,
  underAMinute: "under a minute left",
  /** The slim bar's accessible name. */
  barLabel: "How far through the practice",
};

/** What the video had when nothing on it named moves (issue 111, docs/experiments/caption-language.md). */
export interface FoundSources {
  /** none: YouTube lists no captions; unreadable: it lists some, neither route could read them; script: they are
   * in a script FlowQ has no words for; read: they were read and name no moves. */
  captions: "none" | "unreadable" | "script" | "read";
  /** True when the video has chapters (too few, or not moves). */
  chapters: boolean;
}

/** The first words of the no-moves line: what is true about this video, one plain sentence. */
export function whatWasFound(found: FoundSources): string {
  const c = cardContent.found;
  if (found.captions === "read") return found.chapters ? c.readBoth : c.read;
  const lead = { none: c.none, unreadable: c.unreadable, script: c.script }[found.captions];
  if (found.captions === "none" && !found.chapters) return c.nothing;
  return found.chapters ? `${lead}${c.chaptersToo}` : `${lead}.`;
}

/** The no-moves line: what the video had, then what the user can do, from how the Gemini route went. Without
 * `found` the older wording. */
export function noMovesMessage(gemini: "no-key" | "limit" | "timeout" | "failed" | undefined, found?: FoundSources): string {
  if (gemini === "limit") return cardContent.noMovesLimit;
  if (gemini === "timeout") return cardContent.noMovesTimeout;
  if (gemini === "failed") return cardContent.noMovesGeminiFailed;
  if (!found) return gemini === "no-key" ? cardContent.noMovesNoKey : cardContent.noCaptionsFallback;
  const retry = found.captions === "unreadable" ? `${cardContent.found.reload} ` : "";
  return `${whatWasFound(found)} ${retry}${gemini === "no-key" ? cardContent.addKeyHint : cardContent.playsAsUsual}`;
}

// ---------------------------------------------------------------------------------------------
// Saved preference for a video (Rachel's design, 2026-12-03): nothing is saved silently. preference-view.ts,
// controller.ts and panel-v2.ts.
// ---------------------------------------------------------------------------------------------

export const preferenceContent = {
  // 2026-12-04 (Rachel): "Save as preference" under the edit list read as "save this row". Saving the whole video
  // now lives only here, on the card after editing, in words that say it is about next time.
  saveAs: "Save for next time",
  saveChanges: "Update saved version",
  /** Above Save for next time / Update saved version when the list differs from what is saved (or from the cut). */
  unsaved: "Use these edits next time you play this video?",
  saveHint: "Play this video this way every time you open it",
  /** issue 128: the small badge once a preference is saved and the card plays it (just saved, or opened with it). */
  badge: "My version",
  useOriginal: "Use original this time",
  useOriginalHint: "Play the plain cut now; your preference stays for next time",
  originalThisTime: "Original this time",
  useMine: "Use my preference",
  useMineHint: "Go back to your saved preference",
  /** In the ⋯ menu, only when a preference is saved. */
  remove: "Remove saved preference",
  removeHint: "Forget this video's preference; it opens with a new cut next time",
  removed: "Preference removed",
  /** Undo after removing it. */
  restored: "Preference saved again",
};

/** L15: a one-video routine named after its video says nothing (YouTube shows the title right above). */
function sameName(name: string, title: string): boolean {
  const a = name.trim().toLowerCase();
  const b = title.trim().toLowerCase();
  return a === "" || (b !== "" && (a === b || a.startsWith(b) || b.startsWith(a)));
}

/** A My Week item on the card (issue #80): a video, or a routine of several (the UI says "routine" since 2026-12-06,
 * the data still says session). */
export const sessionContent = {
  /** The progress line: "1 of 3 · Warm-up" (the open video's title, else the routine's name); a one-video item
   * shows its name only. */
  context: (name: string, n: number, total: number, title = ""): string =>
    total > 1 ? `${n} of ${total} · ${title || name}` : sameName(name, title) ? "" : name,
  /** The primary button after a video's last kept move. */
  nextVideo: (title: string): string => `Next video: ${title}`,
  nextVideoLabel: (title: string): string => `Open the next video of this routine: ${title}`,
  /** While the next video's page opens. */
  opening: (title: string): string => `Opening ${title}…`,
  /** After the last video. */
  done: (minutes: number): string => `All done · ${minutes} min`,
  doneHint: "Well done. Take a breath.",
  backToWeek: "Back to My Week",
  backToWeekLabel: "Open My Week",
  /** Under Start session on the home page, and on the card while a session's first video waits on an ad. */
  adsNote: "YouTube may play an ad before each video.",
  /** When the browser kept the next video paused after the page change. */
  blocked: "The browser paused the next video.",
  startNext: "Start",
  /** YouTube can't play a session's video (unavailable, age-restricted, embedding off, no network): the card says
   * so and still offers the next video, so the session never stops there. */
  cantPlay: "This video can't play here. Retry, or go on with the routine.",
  /** The button for that, on the session's last video. */
  skipVideo: "Skip video",
  skipVideoLabel: "Skip this video and finish the routine",
  /** Next to the button: reload the page and try the same video again. */
  retry: "Retry",
  retryLabel: "Reload this video and try again",
};

export const sessionSettings = {
  /** After the next video of a session opens, how long to wait before saying the browser kept it paused (ms). */
  blockedCheckMs: 3500,
};

/** Schedule and Save to Library on the card (issue #86, docs/design/schedule-card.png). */
export const weekCardContent = {
  /** issue 128: always shown, also once the video is on a day: another day is a new entry, the same day is not doubled. */
  schedule: "Schedule this video",
  scheduleLabel: "Schedule this video on a day",
  save: "Save to Library",
  saveLabel: "Save this video to My Week's Library, with no date",
  pickerLabel: "Pick a day",
  prevWeek: "Previous week",
  nextWeek: "Next week",
  /** A day button's label: "Schedule for Sat, Dec 5". */
  dayLabel: (day: string): string => `Schedule for ${day}`,
  /** "Scheduled for Sat, Dec 5". */
  scheduled: (day: string): string => `Scheduled for ${day}`,
  saved: "Saved to Library",
  alreadySaved: "Already in My Week",
  failed: "Couldn't save it. Reload the page and try again.",
  view: "View in My Week",
  viewLabel: "Open My Week on that day",
  /** issue 128: always shown under Schedule; opens My Week on the video's next day (its card ringed), else this week. */
  viewWeek: "My Week",
  viewWeekLabel: "Open My Week on this week",
  /** Beside "View My Week →" when the video is on a day from today on: "Fri, Dec 4", or "Today". */
  today: "Today",
  viewWeekOnLabel: (day: string): string => `Open My Week on ${day}, where this video is scheduled`,
  /** Once the video is on a day (the reference card): one grey bar, "Scheduled for today" (click: another day) … "My Week ↗". */
  scheduledOn: (day: string): string => (day === "Today" ? "Scheduled for today" : `Scheduled for ${day}`),
  scheduledOnLabel: (day: string): string => `${day === "Today" ? "Scheduled for today" : `Scheduled for ${day}`}. Schedule it on another day`,
  myWeek: "My Week",
};

