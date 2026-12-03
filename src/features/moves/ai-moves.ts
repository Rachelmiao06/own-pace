// Strategy 1, "ai": the model names the moves and says on which caption LINE each starts.
// The start TIME is looked up here from the line number, because models drift on times.
import type { CaptionLine, Move, VideoData } from "../../shared/types";
import { aiMoveCountLine, aiSystemPrompt, movesSettings } from "./content";
import { capMoveCount, targetMoveRange } from "./move-count";
import { keepAMove, kindFromAi } from "./talk";
import { mergeShortMoves, talkOnly, withEndTimes, type MoveStart } from "./timing";

/** Builds the two texts sent to the AI. Pure. */
export function buildPrompt(data: VideoData): { system: string; user: string } {
  const minutes = Math.max(1, Math.round(data.duration / 60));
  const lines = data.captions.map((line) => `${line.index}: ${oneLine(line.text)}`);
  // An explicit target count keeps the model from splitting every breathing cue into its own move.
  const range = targetMoveRange(data.duration);
  const user = [
    `Video title: ${oneLine(data.title)}`,
    // No timestamps are given on purpose; the length is only there so the model can pace its moves.
    `The video is about ${minutes} minutes long and has ${lines.length} caption lines.`,
    aiMoveCountLine(range.min, range.max),
    "",
    "Captions:",
    ...lines,
  ].join("\n");
  return { system: aiSystemPrompt, user };
}

/** Captions can contain line breaks; each must stay on its own numbered line. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Checks the AI's reply and turns it into moves. Pure.
 * Each part keeps the model's "talk" label (see talk.ts); a missing or odd label means a move.
 * Drops entries with an unknown line number, a line number that does not go up, or an empty name.
 * Throws when fewer than two usable moves are left, so the caller falls back.
 */
export function movesFromReply(reply: unknown, captions: CaptionLine[], duration: number): Move[] {
  const list = (reply as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(list)) throw new Error("AI reply has no list of moves.");

  const startByLine = new Map(captions.map((line) => [line.index, line.start]));
  const starts: MoveStart[] = [];
  let lastLine = -Infinity;
  for (const item of list as Array<{ name?: unknown; line?: unknown; kind?: unknown } | null>) {
    if (!item || typeof item.name !== "string" || typeof item.line !== "number") continue;
    const name = oneLine(item.name);
    const start = startByLine.get(item.line);
    if (name === "" || start === undefined) continue;
    if (item.line <= lastLine) continue;
    // Caption times should rise with line numbers; skip one that does not, rather than make a negative-length move.
    if (starts.length > 0 && start <= starts[starts.length - 1].start) continue;
    if (start >= duration) continue;
    lastLine = item.line;
    // "talk" only when the model said so and the name does not clearly name exercise; anything else is a move.
    starts.push({ name, start, ...talkOnly(kindFromAi(item.kind, name)) });
  }

  const short = mergeShortMoves(starts, duration, movesSettings.minMoveSeconds);
  // Clearly over-split (well above the target)? Merge the shortest neighbours. Fewer than the target is fine.
  const merged = capMoveCount(short, duration, targetMoveRange(duration).max);
  if (merged.length < 2) throw new Error("AI reply had too few usable moves.");
  return withEndTimes(keepAMove(merged), duration);
}
