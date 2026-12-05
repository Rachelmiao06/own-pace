// The FitQ calendar feed (2026-12-05). One subscribe link per person; Google or Apple Calendar fetches it on its own
// schedule. The extension saves its whole coming plan as an .ics file here whenever the plan changes.
//
//   POST /api/feed            { key, ics }  → { id }   save (the key is a secret only that browser knows)
//   GET  /feed/<id>.ics       (rewrite to /api/feed?id=<id>) → the calendar file
//
// Storage: a private Vercel Blob store ("fitq-feeds"), one file per feed, named by a hash of the key, so the
// subscribe link cannot be turned back into the key and nobody can write to a feed without it. What is stored:
// workout names, days, times and the phone play links. No account, no email.

import { del, get, put } from "@vercel/blob";
import { corsHeaders, feedIdOf, feedPath, feedRules, readSave } from "./_feed-core.js";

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
  await del(feedPath(await feedIdOf(body.key))).catch(() => undefined);
  return json(200, { ok: true });
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!feedRules.idPattern.test(id)) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", ...corsHeaders } });
  const found = await get(feedPath(id), { access: "private", useCache: false }).catch(() => null);
  if (!found || found.statusCode !== 200) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", ...corsHeaders } });
  return new Response(found.stream, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="fitq.ics"',
      "Cache-Control": `public, max-age=${feedRules.cacheSeconds}`,
      ...corsHeaders,
    },
  });
}
