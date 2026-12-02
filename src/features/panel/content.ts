// Text and settings for the panel, kept as data so copy changes do not touch logic.
import type { Command, MoveSource, PaceMode, Speed, VoiceStatus } from "../../shared/types";

/** The small line under the header: where the move list came from, so the user knows how far to trust it. */
export const sourceLines: Record<MoveSource, string> = {
  ai: "Moves found from captions",
  chapters: "Moves from the video's chapters",
  "captions-heuristic": "Rough guess from captions. Add a key in the extension's options for a better list.",
};

/** Shown instead when a key is saved but the AI gave no usable list, so the fallback is not a silent one. */
export const aiFailedLines: Record<Exclude<MoveSource, "ai">, string> = {
  chapters: "The AI did not answer (check the key in the extension's options). Using the video's chapters.",
  "captions-heuristic":
    "The AI did not answer (check the key in the extension's options). Rough guess from captions.",
};

export const panelSettings = {
  /** While dragging, at least this much of the panel's top stays inside the window (px). */
  dragKeepVisiblePx: 64,
};

export const panelContent = {
  title: "Own Pace",
  // The pill shown while Own Pace is off. It never starts by itself.
  start: "Start Own Pace",
  startLabel: "Start Own Pace on this video",
  stop: "Off",
  stopLabel: "Turn Own Pace off for this video",
  dragTitle: "Drag to move",
  loading: "Reading the video...",
  // Used only when the caller gives no message of its own.
  noCaptionsFallback: "No captions or chapters could be read for this video, so the moves cannot be found.",
  errorFallback: "Something went wrong while reading this video.",
  noMoves: "No moves were found in this video.",
  // Shown in the big text before the first move starts.
  beforeFirstMove: "Get ready",
  nowLabel: "Now",
  playingHint: "The video pauses when this move ends. Space pauses it now.",
  holdingPrefix: "Holding",
  holdHint: "Space for next · A for again",
  again: "Again",
  next: "Next",
  againLabel: "Again: replay this move",
  nextLabel: "Next move",
  listLabel: "Moves in this video",
  collapse: "Hide",
  collapseLabel: "Shrink the Own Pace panel",
  expandLabel: "Open the Own Pace panel",
  /** Read by screen readers for each row of the list: "Jump to Downward dog, 1:05". */
  jumpLabel: (name: string, time: string): string => `Jump to ${name}, ${time}`,
};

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
  lastMove: "Last move",
  /** "Move 3 of 12": the progress hint while playing. */
  progress: (n: number, total: number): string => `Move ${n} of ${total}`,
  again: "Again",
  next: "Next",
  go: "Go on",
  againLabel: "Again: replay this move",
  nextLabel: "Next move",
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
  movesOpenLabel: "Show the list of moves",
  movesCloseLabel: "Hide the list of moves",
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

/** The quiet line under the move name while it plays; depends on the pace mode. */
export const playingLines: Record<PaceMode, string> = {
  wait: "Pauses when this move ends",
  flow: "Plays on · Space to wait",
  play: "Just playing · move names only",
};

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
