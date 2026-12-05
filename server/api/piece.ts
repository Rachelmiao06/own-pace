// Vercel function: POST /api/piece. All logic is in ../core.ts; this file only reads the server's settings.
//
// Settings (Vercel → Project → Settings → Environment Variables):
// - GEMINI_API_KEY: Rachel's Gemini key. Required.
// - KV_REST_API_URL + KV_REST_API_TOKEN (set by Vercel's Upstash integration), or UPSTASH_REDIS_REST_URL +
//   UPSTASH_REDIS_REST_TOKEN: the store for kept pieces and daily caps. Required.
// - FITQ_INSTALL_DAILY, FITQ_IP_DAILY, FITQ_ALL_DAILY: optional caps in new pieces per day (see core.ts).
import { defaultSettings, handle, readSetting, upstashStore } from "../core.js";

declare const process: { env: Record<string, string | undefined> };

function deps() {
  const env = process.env;
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  return {
    geminiKey: env.GEMINI_API_KEY?.trim() || undefined,
    settings: {
      installDaily: readSetting(env.FITQ_INSTALL_DAILY, defaultSettings.installDaily),
      ipDaily: readSetting(env.FITQ_IP_DAILY, defaultSettings.ipDaily),
      allDaily: readSetting(env.FITQ_ALL_DAILY, defaultSettings.allDaily),
      keepSeconds: defaultSettings.keepSeconds,
    },
    now: () => Date.now(),
    fetch,
    store: url && token ? upstashStore(url, token, fetch) : null,
  };
}

export function POST(request: Request): Promise<Response> {
  return handle(request, deps());
}

export function OPTIONS(request: Request): Promise<Response> {
  return handle(request, deps());
}
