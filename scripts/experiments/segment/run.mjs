// Runs one model method over the test set and saves each answer under results/.
//   node run.mjs --method text|video|frames [--model gemini-3.5-flash-lite] [--runs 2] [--only <videoId>]
//                [--fps 0.2] [--thinking low] [--label extra-name]
// text   = b: captions only (the description is given with its timestamp lines removed)
// video  = c: the model is handed the YouTube link and watches the video itself
// frames = d: YouTube's storyboard thumbnails (one small frame per 10 s) plus the captions
import { descriptionWithoutChapters } from "./lib/chapters.mjs";
import { frames } from "./lib/frames.mjs";
import { ask, hasKey } from "./lib/gemini.mjs";
import { cost } from "./lib/prices.mjs";
import { cleanMoves, saveResult } from "./lib/store.mjs";
import { clock, transcript, videoInfo } from "./lib/youtube.mjs";
import { schema, system, toSeconds } from "./prompt.mjs";
import { videos } from "./videos.mjs";

const args = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((a) => a.trim().split(/\s+/)));
const method = args.method;
const model = args.model ?? "gemini-3.5-flash-lite";
const runs = Number(args.runs ?? 2);
if (!["text", "video", "frames"].includes(method)) throw new Error("--method text|video|frames");
if (!hasKey()) {
  console.error("No GEMINI_API_KEY found in .env.local or the shell. See .env.example.");
  process.exit(2);
}
const label = [method, args.fps ? `fps${args.fps}` : "", args.label ?? "", model].filter(Boolean).join("-");

const header = (info) => `Video title: ${info.title}\nChannel: ${info.author}\nLength: ${clock(info.duration)}`;
const captionText = (lines) => lines.map((line) => `[${clock(line.start)}] ${line.text}`).join("\n");

async function inputFor(video, info) {
  const { lines } = await transcript(video.id);
  if (method === "text") {
    if (lines.length === 0) return null;
    const about = descriptionWithoutChapters(info.description).slice(0, 1500);
    return [{ type: "text", text: `${header(info)}\n\nDescription:\n${about}\n\nCaptions, each line with its time:\n${captionText(lines)}` }];
  }
  if (method === "video") {
    return [
      {
        type: "video",
        uri: `https://www.youtube.com/watch?v=${video.id}`,
        resolution: "low",
        ...(args.fps ? { processing: { type: "static", fps: Number(args.fps) } } : {}),
      },
      { type: "text", text: `${header(info)}\n\nWatch the whole video and list its parts.` },
    ];
  }
  const shots = await frames(video.id);
  if (shots.length === 0) return null;
  const input = [{ type: "text", text: `${header(info)}\n\nBelow is one small frame of the video every ${Math.round(shots[1]?.seconds ?? 10)} seconds, each after its time.` }];
  for (const shot of shots) {
    input.push({ type: "text", text: `[${clock(shot.seconds)}]` });
    input.push({ type: "image", data: shot.jpeg.toString("base64"), mime_type: "image/jpeg", resolution: "low" });
  }
  input.push({
    type: "text",
    text: lines.length ? `Captions, each line with its time:\n${captionText(lines)}` : "This video has no captions; use the frames only.",
  });
  return input;
}

for (const video of videos) {
  if (args.only && args.only !== video.id) continue;
  const info = await videoInfo(video.id);
  const input = await inputFor(video, info);
  for (let run = 1; run <= runs; run += 1) {
    const base = { method: label, model, videoId: video.id, run };
    if (!input) {
      await saveResult({ ...base, seconds: 0, usage: null, costUsd: 0, moves: [], error: "nothing to send (no captions or no storyboard)" });
      console.log(label, video.id, run, "skipped: nothing to send");
      continue;
    }
    try {
      const { json, usage, seconds } = await ask({ model, system, input, schema, thinking: args.thinking, tag: `${label}.${video.id}.${run}` });
      const moves = cleanMoves((json.moves ?? []).map((m) => ({ ...m, start: toSeconds(m.start), end: toSeconds(m.end) })), info.duration);
      await saveResult({ ...base, seconds, usage, costUsd: cost(model, usage), moves });
      console.log(label, video.id, run, `${moves.length} moves, ${seconds.toFixed(1)} s, ${usage.input}+${usage.output}+${usage.thought} tokens`);
    } catch (error) {
      await saveResult({ ...base, seconds: error.seconds ?? 0, usage: error.usage ?? null, costUsd: cost(model, error.usage), moves: [], error: String(error.message) });
      console.log(label, video.id, run, "FAILED:", error.message);
    }
  }
}
