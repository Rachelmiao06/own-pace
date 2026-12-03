# Permission justifications

For the "Privacy practices" tab of the Chrome Web Store dashboard. Checked 2026-12-03 against
`public/manifest.json` and the code on `main` at 0ba2e81. If the manifest changes before submitting (another
session is working on importing from YouTube), check this page again.

## What the manifest asks for

```json
"permissions": ["storage"],
"content_scripts": [{ "matches": ["https://www.youtube.com/*"], "js": ["content.js"], "run_at": "document_idle" }],
"background": { "service_worker": "background.js" },
"options_ui": { "page": "options.html", "open_in_tab": true },
"action": { "default_title": "Unrush", "default_popup": "popup.html" }
```

- No `host_permissions`. No `tabs`, `scripting`, `activeTab`, `webRequest`, `cookies`, `history`,
  `identity` or `<all_urls>`.
- No `web_accessible_resources` (fonts and the loading picture are inlined into `content.js` by
  `scripts/build.mjs`).
- No `externally_connectable`, no `content_security_policy` override.

The dashboard asks for a justification for each entry under `permissions` and for each host the extension can
reach (here: the content script's match pattern). The background worker, options page and popup need no
permission and get no box.

## storage

Paste:

```
Unrush saves the user's own work in chrome.storage.local on their computer: the moves of each video they cut,
their edited version of a video (order, removed and repeated moves, speeds), their My Week sessions and days,
their settings (for example "Wait for me", the chime, the speed for new videos) and, only if they choose to add
one, their own Gemini API key. Nothing is synced or sent anywhere by this permission.
```

Checked in code (every `chrome.storage` call is `chrome.storage.local`; there is no `storage.sync` or
`storage.session`):

| What | Where |
| --- | --- |
| A video's cut, so a second visit is instant | `src/features/moves/cache.ts` |
| The edited version ("saved preference") of a video | `src/features/edit/storage.ts` |
| The list of videos with a saved version, for the home page | `src/features/panel/my-versions.ts` |
| Card settings: list open, Wait for me, chime | `src/features/panel/controller.ts`, keys in `src/features/panel/content.ts` |
| Speed for new videos | `src/features/edit` (`loadNewVideoSpeed` / `saveNewVideoSpeed`), used by `src/options/options.ts` |
| My Week (sources, sessions, days) | `src/features/week/store.ts` |
| Gemini key (optional) | `src/lib/gemini.ts` |
| Anthropic key (optional, older) | `src/lib/ai.ts` |
| Hidden features (off): music, classes, practice log | `src/features/music/settings.ts`, `src/features/classes/store.ts`, `src/features/log/storage.ts` |

## Host access: https://www.youtube.com/*

The store form shows the content script's match pattern as host access. Paste:

```
Unrush only works on YouTube watch pages: its content script adds the Unrush card next to the YouTube player,
reads the video's chapters and captions from the YouTube page to cut the video into moves, and controls that
page's video (jumping between moves, pausing after a move, speed). It needs no other site. It does nothing until
the user switches it on for a video (or opens a video they already saved a version of).
```

Checked in code:
- The match pattern is exactly `https://www.youtube.com/*` (not `*://*.youtube.com/*`, not `<all_urls>`).
- `src/content/index.ts` assembles the card; `src/features/playback/` controls the `<video>` element;
  `src/features/captions/` reads captions and chapters by asking YouTube's own endpoints from the YouTube page
  (`credentials: "omit"`, so no cookies are sent, `src/features/captions/index.ts`, `timedtext.ts`).
- The content script also reads videos and playlists for My Week from YouTube, from the YouTube page
  (`src/features/week/reader.ts`, `credentials: "include"` so a signed-in user's own private playlists read;
  those requests go to youtube.com only).
- With a Gemini key, the content script also calls Google's Gemini API directly (`src/lib/gemini.ts`). This needs
  no host permission because Google's API allows such calls from web pages (CORS); this was tested in Chrome on
  2026-12-03 (comment in `buildGeminiRequest`).

## Remote code

Answer: **No, I am not using remote code.**

Paste if a reason box appears:

```
All JavaScript is bundled into the package by esbuild (content.js, options.js, home.js, popup.js,
background.js). Nothing is loaded from a server and nothing is evaluated at run time. The only network replies
are data: YouTube's page data and captions, and, when the user adds their own key, a JSON answer from Google's
Gemini API that is parsed and validated as data.
```

Checked in code: no `eval(`, `new Function`, dynamic `import(` or remote `<script src>` anywhere in `src/` or
`public/`; the HTML pages load only local `*.js` files; `scripts/build.mjs` bundles every entry point with
`bundle: true`; fonts are local woff2 files.

## Things the form does not ask about but a reviewer may notice

- **The service worker** (`src/background/background.ts`) only opens or focuses the extension's own home page
  at My Week, when asked by the card or the popup. No permission needed.
- **The popup and home page use `chrome.tabs`** (`query`, `sendMessage`, `create`, `update`, `remove`) without
  the `tabs` permission. Without it, Chrome hides tab addresses and titles; Unrush never reads them. It finds a
  YouTube tab by sending a message that only its own content script answers (`src/pages/popup/popup.ts`,
  `src/pages/home/my-week.ts`).
- **My Week may open youtube.com in a background tab** when the user imports a video or playlist and no YouTube
  tab is open, then closes it (`src/pages/home/my-week.ts`, `askYouTube`). Worth knowing in case a reviewer asks.
