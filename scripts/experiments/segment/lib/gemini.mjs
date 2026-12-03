// One call to Google's Gemini API (Interactions endpoint), asking for JSON. Returns the parsed reply, the
// token usage and how long it took. Field names follow the official docs as read on 2026-12-03.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { key } from "./env.mjs";
import { CACHE } from "./youtube.mjs";

let lastCall = 0;
const URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

export function hasKey() {
  return key("GEMINI_API_KEY", "GOOGLE_API_KEY") !== null;
}

function textOf(reply) {
  const texts = [];
  const steps = reply.steps ?? reply.outputs ?? [];
  for (const step of steps) {
    if (step.type === "thought") continue;
    for (const part of step.content ?? (step.text ? [step] : [])) if (part.type === "text" && part.text) texts.push(part.text);
  }
  return texts.join("") || reply.output_text || "";
}

export async function ask({ model, system, input, schema, thinking, tag }) {
  const body = {
    model,
    input,
    system_instruction: system,
    response_format: { type: "text", mime_type: "application/json", schema },
    ...(thinking ? { generation_config: { thinking_level: thinking } } : {}),
    store: false,
  };
  let started = performance.now();
  let reply;
  // The free tier allows 15 requests a minute; stay under it.
  const wait = lastCall + 4500 - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  for (let attempt = 1; ; attempt += 1) {
    lastCall = Date.now();
    const response = await fetch(URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key("GEMINI_API_KEY", "GOOGLE_API_KEY"),
        "api-revision": "2026-05-20",
      },
      body: JSON.stringify(body),
    });
    reply = await response.json().catch(() => ({}));
    if (response.ok) break;
    const message = `${response.status} ${reply.error?.message ?? ""}`.slice(0, 300);
    // Rate limit or a busy server: wait (as long as the server asks, when it says) and try again.
    if (![429, 500, 503].includes(response.status) || attempt >= Number(process.env.ATTEMPTS ?? 8)) throw new Error(message);
    if (/per day|daily/i.test(message)) throw new Error(message);
    const asked = /retry in ([\d.]+)s/i.exec(message);
    await new Promise((resolve) => setTimeout(resolve, asked ? (Number(asked[1]) + 2) * 1000 : 30000 * attempt));
    started = performance.now();
  }
  const seconds = (performance.now() - started) / 1000;
  if (tag) {
    mkdirSync(join(CACHE, "raw"), { recursive: true });
    writeFileSync(join(CACHE, "raw", `${tag}.json`), JSON.stringify(reply, null, 1));
  }
  const u = reply.usage ?? {};
  const usage = {
    input: u.total_input_tokens ?? 0,
    output: u.total_output_tokens ?? 0,
    thought: u.total_thought_tokens ?? 0,
  };
  const text = textOf(reply);
  let json;
  try {
    json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw Object.assign(new Error(`reply was not JSON: ${text.slice(0, 120)}`), { usage, seconds });
  }
  return { json, usage, seconds };
}
