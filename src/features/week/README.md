# week
My Week, step 1 (issue #70): the data, and Import from YouTube. The panel that shows it is `src/pages/week/`
(Chrome's side panel, `public/week.html`); the service worker that opens it from the card is `src/background/`.
Reference look for the whole planner: `docs/design/my-week.png`.

**The data** (`types.ts`, plain JSON so a website can use the same shape later). Everything is one object in
`chrome.storage.local` under `unrush.week`:
- `Source`: a YouTube video brought in (video id, title, channel, length, cover, `cutStatus` "not-cut" | "cut",
  when it was added). Keyed by video id, so a video is in My Week at most once.
- `unscheduled`: the tray, video ids, newest first.
- `SavedSession`: ordered moves, each `{ sourceId, start, end, speed }`. Not made by anything yet (step 3).
- `Occurrence`: `{ sessionId, date "YYYY-MM-DD", startTime? "HH:MM" }`. Not made by anything yet (step 2).

- `model.ts` (pure): `addSources` (no duplicates; reports which were already there), `removeFromTray` (forgets the
  source unless a session uses it), `setCutStatuses`, `readWeek` (repairs or drops anything unreadable).
- `store.ts`: the same, saved. Changes in one page run one after another, so a double click never adds twice.
- `links.ts`: `parseImportInput` reads what was pasted: one video (through the classes feature's
  `parseVideoInput`, the one link parser), a playlist (`list=`), or a plain reason. Shorts are refused. A video
  link inside a Mix gives that video (a Mix is made per viewer and can never be read).
- `youtube-page.ts` (pure): reads YouTube's own pages, no API key. Playlist page → title, videos (title, channel,
  length, cover), next-page token; next page (YouTube's `youtubei/v1/browse`, as its page asks for it); watch page →
  one video's facts. Looks for the known names anywhere in the data (both the newer `lockupViewModel` and the older
  `playlistVideoRenderer`), so a small page change does not break it; anything unknown is "unreadable", never an
  error. Tested on saved pages in `fixtures/` (trimmed; saved 2026-12-03, signed out).
- `reader.ts`: runs in the content script on a YouTube tab. The panel sends `weekMessages.read`; the tab fetches the
  page from youtube.com itself (same site, so **no new permission**, and a signed-in user's own private playlists
  read too) and answers. Up to 300 videos per playlist (`maxPlaylistVideos`); 15 s per page.
- `current.ts`: "Add to My Week" for the open video (card "⋯" and the popup). Facts from the watch page; if that
  fails, the tab title and the player's length.

**Not cut on import.** A source starts "Not cut yet". The panel marks it "Cut" once the moves feature has a cut for
it (it reads `loadCut`, and redraws when a cut is saved), i.e. after Unrush was switched on for that video.

**Choices I made (smallest reasonable ones).** One video pasted goes straight into the tray (pasting it already
said "this one"); a playlist opens a picker with nothing ticked. Videos under a minute are refused alone and not
pickable in a list (a Short's watch link looks like any other). A video already in My Week is shown ticked and
marked "In My Week", never added twice.

Unit tested: links, page parsing on the saved pages, reader (with saved pages as the network), model, store,
current. Checked in headless Chrome for Testing with the built extension loaded and audio muted, including the
real side panel at its default 360 px; not yet in Rachel's Chrome.
