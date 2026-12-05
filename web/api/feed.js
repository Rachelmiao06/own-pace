// The FlowQ calendar feed (2026-12-05). One subscribe link per person; Google or Apple Calendar fetches it on its own
// schedule. The extension saves its whole coming plan as an .ics file here whenever the plan changes.
//
//   POST /api/feed            { key, ics }  → { id }   save (the key is a secret only that browser knows)
//   GET  /feed/<id>.ics       (rewrite to /api/feed?id=<id>) → the calendar file; a calendar app's fetch is noted
//   GET  /api/feed?id=<id>&status=1 → { seen: { at, by } | null }  whether a calendar app has fetched it yet
//
// Storage: a private Vercel Blob store ("fitq-feeds"), one file per feed, named by a hash of the key, so the
// subscribe link cannot be turned back into the key and nobody can write to a feed without it. What is stored:
// workout names, days, times and the phone play links. No account, no email.

import { del, get, put } from "@vercel/blob";
import { calendarClient, corsHeaders, feedIdOf, feedPath, feedRules, readSave, seenPath } from "./_feed-core.js";

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { problem: "body is not JSON" });
  }
  const read = readSave(body);
  if (read.problem) return json(400, { problem: read.problem });
  const id = await feedIdOf(read.key);
  await put(feedPath(id), read.ics, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "text/calendar; charset=utf-8",
    cacheControlMaxAge: 60,
  });
  return json(200, { id });
}

/** Turning the calendar off: the extension sends its key and the feed is deleted. */
export async function DELETE(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { problem: "body is not JSON" });
  }
  if (typeof body?.key !== "string" || !feedRules.keyPattern.test(body.key)) return json(400, { problem: "bad key" });
  const id = await feedIdOf(body.key);
  await del([feedPath(id), seenPath(id)]).catch(() => undefined);
  return json(200, { ok: true });
}

/** The last calendar fetch noted for a feed, or null. */
async function readSeen(id) {
  const found = await get(seenPath(id), { access: "private", useCache: false }).catch(() => null);
  if (!found || found.statusCode !== 200) return null;
  const seen = await new Response(found.stream).json().catch(() => null);
  return seen && typeof seen.at === "string" ? { at: seen.at, by: String(seen.by ?? "calendar") } : null;
}

export async function GET(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!feedRules.idPattern.test(id)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", ...corsHeaders } });
  if (url.searchParams.get("status") === "1") {
    return new Response(JSON.stringify({ seen: await readSeen(id) }), {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
    });
  }
  const found = await get(feedPath(id), { access: "private", useCache: false }).catch(() => null);
  if (!found || found.statusCode !== 200) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", ...corsHeaders } });
  // Read the file before noting the fetch: the store's stream does not survive waiting on another request.
  const body = await new Response(found.stream).text();
  const by = calendarClient(request.headers.get("user-agent"));
  if (by) {
    await put(seenPath(id), JSON.stringify({ at: new Date().toISOString(), by }), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    }).catch(() => undefined);
  }
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="fitq.ics"',
      // private: no shared cache in front, so every calendar fetch reaches this function and is noted.
      "Cache-Control": `private, max-age=${feedRules.cacheSeconds}`,
      ...corsHeaders,
    },
  });
}
