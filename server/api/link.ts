// Vercel function: /api/link, short links for routines on the phone (POST from My Week, GET from the phone page).
// All logic is in ../core.ts (`handleLink`). Uses the same Upstash store as /api/piece; no Gemini key needed.
import { handleLink, upstashStore } from "../core.js";

declare const process: { env: Record<string, string | undefined> };

function deps() {
  const env = process.env;
  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  return { now: () => Date.now(), store: url && token ? upstashStore(url, token, fetch) : null };
}

export function GET(request: Request): Promise<Response> {
  return handleLink(request, deps());
}

export function POST(request: Request): Promise<Response> {
  return handleLink(request, deps());
}

export function OPTIONS(request: Request): Promise<Response> {
  return handleLink(request, deps());
}
