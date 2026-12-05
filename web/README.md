# web/ — the small public site (https://fitq.app; the old https://unrush-play.vercel.app still works)

Everything FlowQ serves from the web. `node scripts/build-web.mjs` builds the phone play page into `dist-web/play/`
and copies this folder next to it, so `dist-web/` is the whole site.

- `index.html`, `t/index.html`: `/` forwards to `/play/` (keeping the #fragment); `/t/` is the tai chi test link.
- `api/feed.js`: the subscribed FlowQ calendar (2026-12-05). `POST /api/feed {key, ics}` saves a browser's coming
  plan; `GET /feed/<id>.ics` serves it to Google or Apple Calendar; `DELETE /api/feed {key}` removes it. Stored in a
  private Vercel Blob store (`fitq-feeds`, linked to the project, so `BLOB_READ_WRITE_TOKEN` is set by Vercel;
  never put it in the repo). The rules are in `api/_feed-core.js` (tested by `api/feed-core.test.js`, which
  `.vercelignore` keeps out of the deploy).
- `vercel.json`: the `/feed/<id>.ics` address. `package.json`: `@vercel/blob` for the function.

Deploy by hand (no Git integration): build, copy `dist-web/` into the folder linked to the `unrush-play` project
(it holds `.vercel/`), then `vercel deploy --prod --yes` there.
