// Text and settings for the panel, kept as data so copy changes do not touch logic.
import type { Command, PaceMode, Speed, VoiceStatus } from "../../shared/types";

// ---------------------------------------------------------------------------------------------
// Version 2 card (panel-v2.ts). All of its words and timings live here.
// ---------------------------------------------------------------------------------------------

export const cardSettings = {
  /** How long the acknowledgement of a command stays on the card (ms). */
  ackMs: 1500,
  /** A press on the header that moves less than this is a click (collapse), more is a drag (px). */
  dragThresholdPx: 5,
  /** While dragging, at least this much of the card's top stays inside the window (px). */
  dragKeepVisiblePx: 64,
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
};

export const cardContent = {
  wordmark: "unrush",
  name: "Unrush",
  switchOn: "Unrush on",
  switchOff: "Unrush off",
  headerTitle: "Click to fold the card, drag to move it",
  loading: "Reading the video...",
  noCaptionsFallback: "No captions or chapters could be read for this video, so the moves cannot be found.",
  errorFallback: "Something went wrong while reading this video.",
  noMoves: "No moves were found in this video.",
  beforeFirstMove: "Get ready",
  waitingPrefix: "Waiting for you",
  nextPrefix: "Next:",
  /** Drawn after the label of the pink Next button; decorative (hidden from screen readers). */
  nextArrow: "→",
  lastMove: "Last move",
  /** "Move 3 of 12": read out for the row of dots while playing (they show it without words). */
  progress: (n: number, total: number): string => `Move ${n} of ${total}`,
  /** The cover in the header. Only an 11-character video id ever goes into it. */
  thumbnailUrl: (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  /** "20 min": the video's length in the header line. */
  lengthLabel: (seconds: number): string => `${Math.max(1, Math.round(seconds / 60))} min`,
  /** "12 moves". */
  moveCount: (n: number): string => (n === 1 ? "1 move" : `${n} moves`),
  metaSeparator: " · ",
  /** Read out for the check mark on a move already done. */
  doneLabel: "done",
  again: "Again",
  next: "Next",
  go: "Go on",
  againLabel: "Again: replay this move",
  nextLabel: "Next move",
  /** "Next move: Low lunge". */
  nextToLabel: (name: string): string => `Next move: ${name}`,
  goLabel: "Go on from here",
  back: "Back",
  wait: "Wait",
  longer: "+15 s",
  skip: "Skip",
  backLabel: "Back to the previous move",
  waitLabel: "Wait here",
  longerLabel: "Hold this move 15 seconds longer",
  skipLabel: "Skip this move",
  toolsLabel: "More commands",
  finished: "Class done",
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
  next: () => "Next",
  again: () => "Again",
  back: () => "Back",
  wait: () => "Waiting",
  go: () => "Go",
  longer: () => "+15 s",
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
