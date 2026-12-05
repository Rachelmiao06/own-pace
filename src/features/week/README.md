# week
My Week, step 1 (issue #70): the data, and Import from YouTube. It is shown on its own full-width page, the weekly
planner (`src/pages/week/my-week.ts`, `public/week.html`, issue #88); the YouTube card stays the
place to edit moves inside one video and to practise. The service worker that opens the home page from the card and
the popup is `src/background/`. Reference look for the whole planner: `docs/design/my-week.png`.

**The data** (`types.ts`, plain JSON so a website can use the same shape later). Everything is one object in
`chrome.storage.local` under `unrush.week`:
- `Source`: a YouTube video brought in (video id, title, channel, length, cover, `cutStatus` "not-cut" | "cut",
  when it was added). Keyed by video id, so a video is in My Week at most once.
- `unscheduled`: the tray of loose videos (in no session), video ids, newest first.
- `SavedSession`: `{ id, name, sourceIds }`: whole videos in play order (for example warm-up → main → cool-down).
  It holds video ids only, never move edits: each video plays as its own saved "my version" (the edit feature keeps
  one per video), so the same video on Tuesday and on Saturday plays the same way. Made by "Add as a new session".
- `Occurrence`: `{ id, sessionId, date "YYYY-MM-DD", startTime? "HH:MM" }`: a session on a day. A day can hold
  several; one session can be on several days (each occurrence only points at it).
- `goals`: one line per day ("Loosen up after class · 20 min"), keyed by "YYYY-MM-DD".

- `model.ts` (pure): `addSources` (no duplicates; reports which were already there), `createSession` (videos in the
  given order; they leave the tray), `deleteSession` (its videos go back to the tray, its days go), `removeFromTray`
  (forgets the source unless a session uses it), `setCutStatuses`, `readWeek` (repairs or drops anything unreadable).
- Step 2 (issue #74), also in `model.ts`: `scheduleSession`, `scheduleVideo` (a loose video becomes a one-video
  session), `moveOccurrence` (only that date changes), `removeOccurrence` / `restoreOccurrence` (Undo),
  `setStartTime`, `setGoal`, `renameSession`, `occurrencesOn` (timed first), `daysOf`, and `sessionLength`: each
  video as its saved version plays (the caller gives `versionSeconds` from the classes feature: removed parts out,
  copies in, speed applied, so 60 s at 0.75× is 80 s), else its full length. `dates.ts`: local days, Monday-first
  weeks.
- Step 3 (issue #80), also in `model.ts`: `moveSessionVideo`, `addSessionVideo` (from Unscheduled, which it
  leaves, or a new video), `removeSessionVideo` (back to Unscheduled unless another session uses it).
- Step 4, `run.ts`: practising a session on YouTube reuses the classes feature's run state, not a second one: a
  run is `{ classId, index }` with the session id as `classId`, carried in the address fragment
  `#unrush-class=<id>&i=<n>` and saved as the playing run. `sessionAsClass` shows a session to that machinery
  (videos in order, no rest); `startSessionUrl` gives the first video's address; `nextInSession` reads the next
  video from the session as it is saved at that moment, so a reorder during a session counts from the next video.
  The card side is `src/features/panel/session-run.ts`.
- `calendar.ts` (issue #82, reworded 2026-12-05): Google Calendar's prefilled event link for a day's session
  (`googleCalendarUrl`, `eventDates` for all-day and timed events across midnight). `sessionEventTitle` gives
  "<workout> · FlowQ"; `sessionDetails` gives "▶ Start workout:" with the play-page link when My Week passes one, then "On a computer with FlowQ in Chrome:" with the session link, "3 videos · 42 min"
  and the videos in order with their lengths (no plain video links). The way back is the first video's YouTube link
  with the session fragment (an extension page link is blocked by Chrome from a web page). The page offers it in one
  place only: a workout's details, under "Scheduled".
- `ics.ts` (2026-12-05): the week bar's "Add week to calendar": `weekIcs` writes the shown week's coming workouts as
  one .ics file (UTC times, all-day dates, folded lines, a stable UID per plan day); `weekIcsName` names it.
- Issue #86: `scheduleVideoFacts` (the card's Schedule: a one-video session on a day, reused if it exists),
  `pickerWeek` / `shortDayLabel` in `dates.ts` (the Schedule picker and "Sat, Dec 5"), `weekPageHash` /
  `readWeekPageHash` in `links.ts` (opening My Week on a day at an entry), `scheduleOpenVideo` in `current.ts`.
  The tray is called Library on the page.
- `store.ts`: the same, saved (`saveWeekChange` applies any of the pure changes in turn). Changes in one page run one after another, so a double click never adds twice.
- `links.ts`: `parseImportInput` reads what was pasted: one video (through the classes feature's
  `parseVideoInput`, the one link parser), several video links (one per line, or spaces / commas), a playlist
  (`list=`), or a plain reason. Shorts are refused. A video
  link inside a Mix gives that video (a Mix is made per viewer and can never be read).
- `youtube-page.ts` (pure): reads YouTube's own pages, no API key. Playlist page → title, videos (title, channel,
  length, cover), next-page token; next page (YouTube's `youtubei/v1/browse`, as its page asks for it); watch page →
  one video's facts. Looks for the known names anywhere in the data (both the newer `lockupViewModel` and the older
  `playlistVideoRenderer`), so a small page change does not break it; anything unknown is "unreadable", never an
  error. Tested on saved pages in `fixtures/` (trimmed; saved 2026-12-03, signed out).
- `reader.ts`: runs in the content script on a YouTube tab. The home page sends `weekMessages.read` to each open tab; the tab fetches the
  page from youtube.com itself (same site, so **no new permission**, and a signed-in user's own private playlists
  read too) and answers. Up to 300 videos per playlist (`maxPlaylistVideos`); 15 s per page.
- Issue #97: `addPlaylist` takes the playlist's full order, so a group keeps YouTube's order whatever order its videos were ticked in.
- `current.ts`: "Add to My Week" for the open video (card "⋯" and the popup). Facts from the watch page; if that
  fails, the tab title and the player's length.

**Not cut on import.** A source starts `cutStatus` "not-cut" and the page sets "cut" once the moves feature has a cut for
it (it reads `loadCut`, and redraws when a cut is saved), i.e. after FlowQ was switched on for that video. Since step 2
the page shows no label for it (Rachel: users cannot act on it); the field stays for later steps.

**Choices I made (smallest reasonable ones).** One video pasted goes straight into the tray (pasting it already
said "this one"). A playlist opens a picker with nothing ticked; several links open it with all ticked. The picker
offers "Add N as a new session" (named after the playlist, else "New session", "New session 2"…) and "Add to
Unscheduled". A new session plays the videos in the order they were ticked (each ticked row shows its number), so
ticking warm-up, main class, cool-down builds that session. A video already in My Week is marked "In My Week" and
can still go into a session; it is never added twice. Videos under a minute are refused alone and not pickable in
a list (a Short's watch link looks like any other). A "My version" badge marks any video with saved edits, read
from the panel feature's "My versions" record (`readMyVersions`), never copied.

Unit tested: links, page parsing on the saved pages, reader (with saved pages as the network), model, store,
current, and the home page's pure view. Checked in headless Chrome for Testing with the built extension loaded and
audio muted; not yet in Rachel's Chrome.
