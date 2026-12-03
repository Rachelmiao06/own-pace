// One tiny text request to see whether Google's model answers at all right now (not a video). Prints the status only.
//   node ping.mjs [model]
import { key } from "../segment/lib/env.mjs";
const model = process.argv[2] ?? "gemini-3.1-flash-lite";
const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
  method: "POST",
  headers: { "content-type": "application/json", "x-goog-api-key": key("GEMINI_API_KEY", "GOOGLE_API_KEY") },
  body: JSON.stringify({ model, input: [{ type: "text", text: "Say ok" }], store: false }),
});
const body = await r.json().catch(() => ({}));
console.log(model, r.status, String(body?.error?.message ?? "answered").slice(0, 160));
