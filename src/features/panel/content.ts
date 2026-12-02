// Text and settings for the panel, kept as data so copy changes do not touch logic.
import type { MoveSource } from "../../shared/types";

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
