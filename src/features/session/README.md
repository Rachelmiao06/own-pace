# session
Build my session: a named list of YouTube videos, each with its own pace (Wait for me, Flow, Just play), speed and
rest, saved in `chrome.storage.local` (`store.ts`). The page is `public/session.html` + `src/session-page/`. Start opens
the first video at `watch?v=<id>&unrush=<sessionId>&i=0`; on the video page `runner.ts` reads that, gives the item's
settings and progress, counts the rest down when the player says finished, then opens the next video, and saves moves
skipped there back into the session. Titles come from YouTube's public oEmbed; if that fails the video id shows.
**Checked 2026-12-02** in the built-in browser on a local copy of the built page with `chrome.storage` stubbed by
localStorage: paste with bad lines, titles, reorder by keyboard, settings, save, reload, Start's address, phone width.
**Unverified:** as a real extension page with real `chrome.storage`; oEmbed from an extension origin; whether YouTube
keeps `&unrush=&i=` in the address; the runner on a real video (it is not wired into the content script yet).
