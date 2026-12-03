// Runs one model method over the test set and saves each answer under results/.
//   node run.mjs --method text|lines|video|frames|scenes [--model gemini-3.1-flash-lite] [--runs 2]
//                [--only <videoId>] [--fps 0.2] [--resolution high] [--chunk 300] [--thinking low] [--force 1]
// text   = b: captions with their times; the model answers with times
// lines  = b, hybrid: captions as numbered lines; the model answers with line numbers, times come from the captions
// video  = c: the model is handed the YouTube link and watches the video itself
//          --chunk 300 sends the video in 5-minute pieces (start/end offsets) and joins the answers
// frames = d: YouTube's storyboard thumbnails (one small frame per 10 s) plus the captions
// scenes = d, hybrid: cut-point candidates come from picture change between thumbnails (no model); the model
//          only keeps or drops each candidate and names the parts
// Answers already saved without an error are skipped, so a run stopped by a rate limit can be continued.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { descriptionWithoutChapters } from "./lib/chapters.mjs";
import { frames } from "./lib/frames.mjs";
import { ask, hasKey } from "./lib/gemini.mjs";
import { cost } from "./lib/prices.mjs";
import { candidateCuts } from "./lib/scenes.mjs";
import { RESULTS, cleanMoves, saveResult } from "./lib/store.mjs";
import { clock, transcript, videoInfo } from "./lib/youtube.mjs";
import { linesSchema, linesSystem, schema, system, toSeconds } from "./prompt.mjs";
import { videos } from "./videos.mjs";

const args = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((a) => a.trim().split(/\s+/)));
const method = args.method;
const model = args.model ?? "gemini-3.1-flash-lite";
const runs = Number(args.runs ?? 2);
const chunk = Number(args.chunk ?? 0);
if (!["text", "lines", "video", "frames", "scenes"].includes(method)) throw new Error("--method text|lines|video|frames|scenes");
if (!hasKey()) {
  console.error("No GEMINI_API_KEY found in .env.local or the shell. See .env.example.");
  process.exit(2);
}
const label = [method, args.fps ? `fps${args.fps}` : "", args.resolution ?? "", chunk ? `chunk${chunk}` : "", args.thinking ? `think-${args.thinking}` : "", model].filter(Boolean).join("-");

const header = (info) => `Video title: ${info.title}\nChannel: ${info.author}\nLength: ${clock(info.duration)}`;
const captionText = (lines) => lines.map((line) => `[${clock(line.start)}] ${line.text}`).join("\n");
const sameName = (a, b) => a.toLowerCase().replace(/[^a-z]/g, "") === b.toLowerCase().replace(/[^a-z]/g, "");

function videoPart(id, from, to) {
  const processing = { type: "static", ...(args.fps ? { fps: Number(args.fps) } : {}), ...(to ? { start_offset: `${from}s`, end_offset: `${to}s` } : {}) };
  return {
    type: "video",
    uri: `https://www.youtube.com/watch?v=${id}`,
    resolution: args.resolution ?? "low",
    ...(Object.keys(processing).length > 1 ? { processing } : {}),
  };
}

const timed = (json) => (json.moves ?? []).map((m) => ({ ...m, start: toSeconds(m.start), end: toSeconds(m.end) }));

/** Each method returns { moves, usage, seconds, wallSeconds?, calls } or null when it has nothing to send. */
async function cut(video, info, tag) {
  const { lines } = await transcript(video.id);
  const about = descriptionWithoutChapters(info.description).slice(0, 1500);

  if (method === "text") {
    if (lines.length === 0) return null;
    const input = [{ type: "text", text: `${header(info)}\n\nDescription:\n${about}\n\nCaptions, each line with its time:\n${captionText(lines)}` }];
    const reply = await ask({ model, system, input, schema, thinking: args.thinking, tag });
    return { ...reply, moves: timed(reply.json), calls: 1 };
  }

  if (method === "lines") {
    if (lines.length === 0) return null;
    const numbered = lines.map((line, i) => `${i}: ${line.text}`).join("\n");
    const input = [{ type: "text", text: `${header(info)}\n\nDescription:\n${about}\n\nCaptions (${lines.length} numbered lines):\n${numbered}` }];
    const reply = await ask({ model, system: linesSystem, input, schema: linesSchema, thinking: args.thinking, tag });
    const moves = (reply.json.moves ?? []).filter((m) => lines[m.line]).map((m, i) => ({ ...m, start: i === 0 ? 0 : lines[m.line].start }));
    return { ...reply, moves, calls: 1 };
  }

  if (method === "video" && !chunk) {
    const input = [videoPart(video.id), { type: "text", text: `${header(info)}\n\nWatch the whole video and list its parts.` }];
    const reply = await ask({ model, system, input, schema, thinking: args.thinking, tag });
    return { ...reply, moves: timed(reply.json), calls: 1 };
  }

  if (method === "video") {
    const usage = { input: 0, output: 0, thought: 0 };
    let seconds = 0;
    let slowest = 0;
    let calls = 0;
    const moves = [];
    for (let from = 0; from < info.duration; from += chunk) {
      // A last piece under a minute is sent together with the piece before it.
      const to = info.duration - (from + chunk) < 60 ? info.duration : from + chunk;
      const text = `${header(info)}\n\nThis clip is only the part of the video from ${clock(from)} to ${clock(to)}. List the parts of this clip. Give every time on the FULL video's clock, so the first second of this clip is ${clock(from)}. The clip may begin or end in the middle of a part; list it anyway.`;
      const reply = await ask({ model, system, input: [videoPart(video.id, from, to), { type: "text", text }], schema, thinking: args.thinking, tag: `${tag}.${from}` });
      calls += 1;
      seconds += reply.seconds;
      slowest = Math.max(slowest, reply.seconds);
      for (const k of Object.keys(usage)) usage[k] += reply.usage[k];
      let piece = timed(reply.json).filter((m) => Number.isFinite(m.start));
      // If the model answered on the clip's own clock (every time fits inside the clip length), shift it.
      if (from > 0 && piece.length && piece.every((m) => m.start < to - from + 5) && piece.some((m) => m.start < from - 5)) {
        piece = piece.map((m) => ({ ...m, start: m.start + from, end: m.end + from }));
      }
      piece = piece.filter((m) => m.start >= from - 5 && m.start < to).map((m, i) => (i === 0 ? { ...m, start: from } : m));
      // The same part running across the join is one part.
      if (moves.length && piece.length && sameName(moves[moves.length - 1].name, piece[0].name)) piece.shift();
      moves.push(...piece);
      if (to === info.duration) break;
    }
    return { moves, usage, seconds, wallSeconds: slowest, calls };
  }

  const shots = await frames(video.id);
  if (shots.length === 0) return null;
  const every = Math.round(shots[1]?.seconds ?? 10);
  const input = [{ type: "text", text: `${header(info)}\n\nBelow is one small frame of the video every ${every} seconds, each after its time.` }];
  for (const shot of shots) {
    input.push({ type: "text", text: `[${clock(shot.seconds)}]` });
    input.push({ type: "image", data: shot.jpeg.toString("base64"), mime_type: "image/jpeg", resolution: "low" });
  }
  input.push({ type: "text", text: lines.length ? `Captions, each line with its time:\n${captionText(lines)}` : "This video has no captions; use the frames only." });
  if (method === "scenes") {
    const candidates = await candidateCuts(video.id);
    input.push({
      type: "text",
      text: `A program compared neighbouring frames and found these moments where the picture changes a lot: ${candidates.map(clock).join(", ")}.\nA part may only start at 0:00 or at one of these moments. Drop the moments that are not the start of a new part.`,
    });
    const reply = await ask({ model, system, input, schema, thinking: args.thinking, tag });
    const allowed = [0, ...candidates];
    const moves = timed(reply.json).filter((m) => Number.isFinite(m.start)).map((m) => ({ ...m, start: allowed.reduce((best, c) => (Math.abs(c - m.start) < Math.abs(best - m.start) ? c : best), 0) }));
    return { ...reply, moves: moves.filter((m, i) => i === 0 || m.start !== moves[i - 1].start), calls: 1, candidates: candidates.length };
  }
  const reply = await ask({ model, system, input, schema, thinking: args.thinking, tag });
  return { ...reply, moves: timed(reply.json), calls: 1 };
}

for (const video of videos) {
  if (args.only && args.only !== video.id) continue;
  const info = await videoInfo(video.id);
  for (let run = 1; run <= runs; run += 1) {
    const base = { method: label, model, videoId: video.id, run };
    const file = join(RESULTS, label, `${video.id}.run${run}.json`);
    if (!args.force && existsSync(file) && !JSON.parse(readFileSync(file, "utf8")).error) continue;
    try {
      const reply = await cut(video, info, `${label}.${video.id}.${run}`);
      if (!reply) {
        await saveResult({ ...base, seconds: 0, usage: null, costUsd: 0, moves: [], error: "nothing to send (no captions or no storyboard)", nothingToSend: true });
        console.log(label, video.id, run, "skipped: nothing to send");
        continue;
      }
      const moves = cleanMoves(reply.moves, info.duration);
      await saveResult({ ...base, seconds: reply.seconds, ...(reply.wallSeconds ? { slowestCallSeconds: reply.wallSeconds } : {}), calls: reply.calls, usage: reply.usage, costUsd: cost(model, reply.usage), moves });
      console.log(label, video.id, run, `${moves.length} parts, ${reply.seconds.toFixed(1)} s, ${reply.usage.input}+${reply.usage.output}+${reply.usage.thought} tokens`);
    } catch (error) {
      await saveResult({ ...base, seconds: error.seconds ?? 0, usage: error.usage ?? null, costUsd: cost(model, error.usage), moves: [], error: String(error.message) });
      console.log(label, video.id, run, "FAILED:", error.message);
    }
  }
}
