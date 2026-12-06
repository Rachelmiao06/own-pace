# Permission justifications

For the "Privacy practices" tab of the Chrome Web Store dashboard. Checked 2026-12-03 against
`public/manifest.json`; updated 2026-12-05 for `activeTab` (added 2026-12-04) and the cut server.

## What the manifest asks for

```json
"permissions": ["storage", "activeTab"],
"content_scripts": [{ "matches": ["https://www.youtube.com/*"], "js": ["content.js"], "run_at": "document_idle" }],
"background": { "service_worker": "background.js" },
"options_ui": { "page": "options.html", "open_in_tab": true },
"action": { "default_title": "FlowQ", "default_popup": "popup.html" }
```

- No `host_permissions`. No `tabs`, `scripting`, `webRequest`, `cookies`, `history`,
  `identity` or `<all_urls>`.
- `web_accessible_resources` (2026-12-06): only `music/*.ogg`, only for `https://www.youtube.com/*`, so the card's
  "Calm music instead of the video's sound" can play FlowQ's own CC0 tracks on YouTube. Not a permission and needs no
  justification box; side effect: a YouTube page can tell that FlowQ is installed. Fonts and the loading picture are
  still inlined into `content.js` by `scripts/build.mjs`.
- No `externally_connectable`, no `content_security_policy` override.

The dashboard asks for a justification for each entry under `permissions` and for each host the extension can
reach (here: the content script's match pattern). The background worker, options page and popup need no
permission and get no box.

## storage

Paste:

```
FlowQ saves the user's own work in chrome.storage.local on their computer: the moves of each video they cut,
their edited version of a video (order, removed and repeated moves, speeds), their My Week sessions and days,
their settings (for example "Wait for me", the chime, the speed for new videos), a random install number used
only for FlowQ's daily limit and, only if they choose to add one, their own Gemini API key. Nothing is synced or
sent anywhere by this permission.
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

## activeTab

Paste:

```
Only when the user clicks the FlowQ icon, activeTab lets the popup see the address of that one tab. If it is a
YouTube video opened before FlowQ was installed or updated (so FlowQ is not running there yet), the popup offers a
"Refresh page" button to start FlowQ on it. FlowQ does not read or change any other tab.
```

Checked in code: `src/pages/popup/popup.ts` (reads the active tab's URL, `tabs.reload`); decision in
`docs/DECISIONS.md`, 2026-12-04 "activeTab". activeTab shows no warning at install.

## Host access: https://www.youtube.com/*

The store form shows the content script's match pattern as host access. Paste:

```
FlowQ only works on YouTube watch pages: its content script adds the FlowQ card next to the YouTube player,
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
- To find the moves, the content script calls FlowQ's own server, https://flowq-server.vercel.app/api/piece
  (`src/lib/gemini.ts`, `src/lib/flowq-server.ts`), or Google's Gemini API directly when the user saved their own
  key. Neither needs a host permission: both servers allow calls from youtube.com (CORS). The FlowQ server call was
  tested from a real youtube.com page on 2026-12-05; the Google call in Chrome on 2026-12-03.

## Remote code

Answer: **No, I am not using remote code.**

Paste if a reason box appears:

```
All JavaScript is bundled into the package by esbuild (content.js, options.js, home.js, popup.js,
background.js). Nothing is loaded from a server and nothing is evaluated at run time. The only network replies
are data: YouTube's page data and captions, and a JSON list of moves (from FlowQ's server, or from Google's Gemini
API when the user adds their own key) that is parsed and validated as data.
```

Checked in code: no `eval(`, `new Function`, dynamic `import(` or remote `<script src>` anywhere in `src/` or
`public/`; the HTML pages load only local `*.js` files; `scripts/build.mjs` bundles every entry point with
`bundle: true`; fonts are local woff2 files.

## Things the form does not ask about but a reviewer may notice

- **The service worker** (`src/background/background.ts`) only opens or focuses the extension's own home page
  at My Week, when asked by the card or the popup. No permission needed.
- **The popup and home page use `chrome.tabs`** (`query`, `sendMessage`, `create`, `update`, `remove`) without
  the `tabs` permission. Without it, Chrome hides tab addresses and titles; FlowQ never reads them. It finds a
  YouTube tab by sending a message that only its own content script answers (`src/pages/popup/popup.ts`,
  `src/pages/home/my-week.ts`).
- **My Week may open youtube.com in a background tab** when the user imports a video or playlist and no YouTube
  tab is open, then closes it (`src/pages/home/my-week.ts`, `askYouTube`). Worth knowing in case a reviewer asks.
