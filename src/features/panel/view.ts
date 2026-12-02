// Pure decisions: turns a PanelView into the exact words and flags the panel shows.
// No DOM here, so all of it can be unit tested in node.
import type { Move, PanelView } from "../../shared/types";
import { aiFailedLines, panelContent, sourceLines } from "./content";

/** Seconds as m:ss (or h:mm:ss past an hour). Bad input shows as 0:00 instead of "NaN". */
export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export interface PanelText {
  /** "off": only the "start" pill. "status": one message, no list or buttons. "moves": the full panel. */
  mode: "off" | "status" | "moves";
  /** The message for "status" mode. Empty in "moves" mode. */
  statusText: string;
  /** The small line under the header. Empty when there is nothing to say. */
  sourceText: string;
  /** Index of the highlighted move, or -1 when none is. Always a valid index or -1. */
  currentIndex: number;
  /** The very large text: the current move's name. */
  headline: string;
  holding: boolean;
  /** "Holding 0:12" during a hold, otherwise empty. */
  timerText: string;
  /** The line under the headline or timer. */
  hint: string;
  /** Text on the small pill when the panel is collapsed. */
  pillText: string;
}

export function describeView(view: PanelView): PanelText {
  const status = (statusText: string): PanelText => ({
    mode: "status",
    statusText,
    sourceText: "",
    currentIndex: -1,
    headline: "",
    holding: false,
    timerText: "",
    hint: "",
    pillText: panelContent.title,
  });

  if (view.status === "off") return { ...status(""), mode: "off", pillText: panelContent.start };
  if (view.status === "loading") return status(panelContent.loading);
  if (view.status === "no-captions") return status(view.message || panelContent.noCaptionsFallback);
  if (view.status === "error") return status(view.message || panelContent.errorFallback);
  if (view.moves.length === 0) return status(panelContent.noMoves);

  // An index outside the list is treated as "before the first move" rather than crashing.
  const raw = view.player ? view.player.index : -1;
  const currentIndex = Number.isInteger(raw) && raw >= 0 && raw < view.moves.length ? raw : -1;
  const current = currentIndex >= 0 ? view.moves[currentIndex] : undefined;
  const holding = current !== undefined && view.player?.phase === "holding";
  const headline = current ? current.name : panelContent.beforeFirstMove;
  // A fallback list after a failed AI call says so, instead of asking for a key that is already saved.
  const sourceLine =
    view.source === undefined
      ? ""
      : view.aiFailed && view.source !== "ai"
        ? aiFailedLines[view.source]
        : sourceLines[view.source];
  const timerText = holding ? `${panelContent.holdingPrefix} ${formatTime(view.player?.holdSeconds ?? 0)}` : "";

  return {
    mode: "moves",
    statusText: "",
    sourceText: sourceLine,
    currentIndex,
    headline,
    holding,
    timerText,
    hint: holding ? panelContent.holdHint : current ? panelContent.playingHint : "",
    pillText: holding ? `${headline} · ${formatTime(view.player?.holdSeconds ?? 0)}` : headline,
  };
}

/**
 * A short fingerprint of the move list. render() is called about once a second,
 * so the list is rebuilt only when this changes.
 */
export function movesSignature(moves: Move[]): string {
  return moves.map((m) => `${m.start}|${m.name}`).join("\n");
}

/**
 * Where a dragged edge ends up: where it started plus the drag, kept between 0 and `max`
 * so the panel cannot be dropped outside the window. Pure.
 */
export function dragTo(start: number, delta: number, max: number): number {
  return Math.min(Math.max(start + delta, 0), Math.max(max, 0));
}
