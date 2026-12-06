# FlowQ cut server

Lets FlowQ cut videos with Gemini without anyone pasting in a key. The extension sends the Gemini request here; the
server adds Rachel's key, keeps each answer for everyone and caps new cuts per day. Logic: `core.ts` (tested in
`core.test.ts`). Vercel entry: `api/piece.ts`. Decision and numbers: `docs/DECISIONS.md`, 2026-12-05 (cut server).

- Vercel project: `flowq-server`, deployed from this folder with the Vercel CLI (not linked to GitHub).
- Address: https://flowq-server.vercel.app/api/piece (set in `src/lib/flowq-server.ts`).

## One-time setup (Rachel)

1. **Gemini key.** Vercel → `flowq-server` → Settings → Environment Variables → add `GEMINI_API_KEY` with your key
   (from https://aistudio.google.com/apikey), for Production.
2. **Store.** Vercel → `flowq-server` → Storage → Create Database → Upstash for Redis (free plan) → connect it to
   `flowq-server`. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` itself.
3. **Redeploy** so the settings are read: Deployments → the latest → ⋯ → Redeploy.

Until steps 1 and 2 are done the server answers 503 and FlowQ uses its quick cut, as before.

Check it is set up (should say `{"error":"video url"}`, not `not set up`):

```bash
curl -s -X POST https://flowq-server.vercel.app/api/piece -H "content-type: application/json" -H "x-flowq-install: check-0000000000000" -d '{"model":"gemini-3.1-flash-lite","system_instruction":"x","response_format":{"mime_type":"application/json","schema":{}},"input":[{"type":"video","uri":"x"},{"type":"text","text":"x"}]}'
```

## Routine links (/api/link)

Phone links for routines too long for one link (2026-12-06). My Week POSTs the routine's whole link fragment
(`{"fragment":"p=2&…"}`, only from the extension's pages) and gets a short id; the phone page GETs
`/api/link?id=<16 hex>` and plays it. Kept in the same Upstash store under `fitq:link:v1:<id>` for about a year after
it was last made; the id is a hash of the routine, so the same routine gets the same id. Caps: 100 new links per
install and 5,000 in total per day (`linkLimits` in `core.ts`). Nothing about the person is kept with a link.
Until this is deployed, My Week falls back to the link that fits (it names the videos it left out).

## Optional settings

Daily caps on new (uncached) 5-minute pieces, per UTC day. A 20-minute video is about 4 pieces, about $0.0066 each.

| Setting | Default | What it caps |
| --- | --- | --- |
| `FLOWQ_INSTALL_DAILY` | 40 | one Chrome install |
| `FLOWQ_IP_DAILY` | 120 | one network address |
| `FLOWQ_ALL_DAILY` | 500 | everyone together (about $3.30 a day at most) |

## Deploy

```bash
cd server && vercel deploy --prod
```
