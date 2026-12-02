// Splits a video into moves. Tries the best source first and falls through on any failure:
// 1. "ai" (needs a saved key and captions)  2. "chapters"  3. "captions-heuristic" (rough guess).
import type { MoveList, VideoData } from "../../shared/types";
import { askForJson, getApiKey } from "../../lib/ai";
import { buildPrompt, movesFromReply } from "./ai-moves";
import { movesFromChapters } from "./chapters";
import { aiReplySchema } from "./content";
import { movesFromCaptions } from "./heuristic";

/** The outside world this feature touches. Replaced in tests; the defaults are the real thing. */
export interface MovesDeps {
  getApiKey: typeof getApiKey;
  askForJson: typeof askForJson;
}

const realDeps: MovesDeps = { getApiKey, askForJson };

/** Some videos report no length; the last caption is then the best guess for where the video ends. */
function videoLength(data: VideoData): number {
  if (data.duration > 0) return data.duration;
  return data.captions.length > 0 ? data.captions[data.captions.length - 1].start : 0;
}

export async function splitIntoMoves(data: VideoData, deps: MovesDeps = realDeps): Promise<MoveList> {
  const duration = videoLength(data);
  // Set when a key is saved and the AI was asked but gave nothing usable, so the panel can say so.
  let aiFailed = false;

  if (data.captions.length > 0) {
    try {
      const apiKey = await deps.getApiKey();
      if (apiKey) {
        aiFailed = true;
        const { system, user } = buildPrompt({ ...data, duration });
        const reply = await deps.askForJson({ apiKey, system, user, schema: aiReplySchema });
        return { moves: movesFromReply(reply, data.captions, duration), source: "ai" };
      }
    } catch {
      // Any AI problem (no network, bad key, odd reply) must not stop the session: use the next strategy.
      // The caller is told through `aiFailed`, so the panel does not hide that the AI was tried.
      // Nothing is logged here on purpose, so a key can never end up in the console.
    }
  }

  const fromChapters = movesFromChapters(data.chapters, duration);
  if (fromChapters) return { moves: fromChapters, source: "chapters", ...(aiFailed && { aiFailed }) };

  return {
    moves: movesFromCaptions(data.captions, duration),
    source: "captions-heuristic",
    ...(aiFailed && { aiFailed }),
  };
}
