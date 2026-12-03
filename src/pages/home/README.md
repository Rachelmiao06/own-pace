# pages/home

The Unrush home page: an extension page (`public/home.html`, built `dist/home.html`) that opens when you click the
toolbar icon. It shows this week's count, your recent practice from the practice log (`src/features/log/`), an
empty state, "My versions", and the class builder.

Not a feature folder: like `src/content/index.ts`, a page assembles features and only imports from them
(`readPractice` from `src/features/log`, the classes and edit features, and from the card its "My versions" list and
its edit list).

## Files
- `home.ts`: puts the page on screen. Reads the log once on open; builds every row with `textContent`.
- `view.ts` (pure, tested in `view.test.ts`): week start (Monday, local midnight), `weekSummary`, `dayLabel`
  ("Today", "Yesterday", "Mon 30 Nov", with the year for another year), and the rows for the list.
- `content.ts`: the words, the cover and watch URLs, the "Find a yoga video" link, week start, list length.
- `background.ts` (tested in `background.test.ts`): the service worker. Clicking the toolbar icon opens
  `home.html` in a new tab.
- Styles live in `public/home.html` and use only `src/shared/tokens.css` (the copy the build puts next to the page),
  like the options page. DM Sans from `fonts/`.

## What it shows
- **This week:** practices and minutes since Monday 00:00 local time; a gentle line when there are none.
- **Recent practice:** up to 30, newest first. Each row: the video's cover (`i.ytimg.com/vi/<id>/mqdefault.jpg`),
  title, creator, day, minutes and "9 of 12 moves". The row opens the video on YouTube in a new tab. If a cover
  cannot load, a quiet block stays in its place.
- **Empty state:** a line figure, "Your practice will show up here" and a "Find a yoga video" button (a YouTube
  search for follow-along yoga).
- **My versions** (issue #27): every video with a saved version, most recently saved first: cover, title, creator,
  "3 changed moves" (or "Original") and Open (the watch page in a new tab). Read from the card's own list
  (`readMyVersions` in `src/features/panel/my-versions.ts`), because a saved version has no title. A version saved
  before #27 shows up after its next edit.
- **Classes** (issue #31): the class builder. See below.

## The class builder (issue #31)
Rachel's approved design: a strip of videos on top, the selected video's moves below.
- **Class tabs**: one per class (name and "3 videos · 42 min"), the open one outlined, and "+ New class" (makes "My
  class" and puts the cursor in its name). The open class's name is a text field: change it and it is saved
  (`saveRename`). "Delete class" at the bottom asks for a second click (`deleteClass`). The open class is kept in the
  address (`#class=<id>`).
- **Header**: the name, "3 videos · at least 21 min with rests", and a pink **Start class** (saves the run and opens
  the first video with the class fragment in a new tab, the existing flow).
- **The strip**: one block per video, in play order: its cover with the length on a badge, title, creator. Each
  block is as wide as the video plays (my version when one is saved), with a floor so a short or unknown one can
  still show its cover. A small "0:30" rest chip sits between two videos. Click a block to select it; drag it left
  or right to reorder (a pink line shows where it lands); or focus it and use the left and right arrows (the move is
  read out). More videos than fit scroll sideways.
- **Adding videos**: drop a YouTube link (from another tab's address bar, a link on a page; `text/uri-list` first,
  then `text/plain`) anywhere on the page, and the dashed "Add a video" zone at the end of the strip lights up;
  or paste a link (Cmd+V anywhere except the name field, or into the small field in the zone); or "Add to class"
  on the card. Links go through the classes feature's `parseVideoInput`, so a non-YouTube link, a playlist or an
  empty drop gets a short, kind line instead. A new video borrows its title, creator and length from the card's
  "My versions" list when it is there; otherwise it shows "YouTube video" and its cover until the class plays it.
- **The scrubber**: the whole class in time, videos and rests in proportion, the selected video in soft pink. Click
  or drag along it (or focus it and use the arrows, Shift for a minute, Home and End): the line above says
  "2 · Hip opener · 4:05" or "Rest · 0:20", the video under it is selected, and its move list marks the move at that
  point.
- **The selected video**: its title, creator and length, "Open on YouTube" and "Remove from class"; then **its
  moves**, as the card's own edit list (grip, stick figure, name, tags, time; click a row for speed 0.75 / 1 /
  1.25, "+ Copy", Remove or Put back, "Play from here" opens YouTube at that move). Edits save to that video's
  version, the same data the card plays, and update the block, the total and the "My versions" entry at once.
  A video with no saved version shows "Open it once on YouTube to cut its moves" with a button that opens it.

Files: `builder.ts` (draws the builder, handles drag, drop, paste and keys), `builder-view.ts` (pure, tested in
`builder-view.test.ts`: block widths, the timeline and scrubber mapping, reading a dropped or pasted link, the class
length from each version, the "changed moves" count). The edit list comes from `src/features/panel/` by import
(`edit-list.ts`, `edit-view.ts`, `my-version.ts`, `panel-v2.css` in a shadow root); nothing there was changed.
Lengths use the classes feature's `classLength` with whole saved versions (removed parts out, copies in, speed
applied). Limits and the reasons behind them: `docs/DECISIONS.md` (class builder).

## Why the toolbar icon opens a tab (and what changed in the manifest)
- `"action": { "default_title": "Open Unrush" }` with no `default_popup`, so a click fires `chrome.action.onClicked`
  instead of opening a small popup (a popup closes when you click away; this page is meant to stay open). No
  permission.
- `"background": { "service_worker": "background.js" }`: four lines that call `chrome.tabs.create` with the page's
  URL. `tabs.create` needs no permission. No permission added in total; the manifest still asks only for `storage`.
- Not done: reusing an already open home tab. Finding it needs the `tabs` permission, so each click opens a new tab.
- Covers come from `i.ytimg.com`; an extension page may show outside images without a host permission, and the
  image request is sent with no referrer.

**Class builder checked 2026-12-02** as a loaded extension in a headless Chromium (YouTube muted, no sound
through the speakers): made and renamed a class; added one video with "Add to class" on the card (after one edit
there), one by a real drag of a link onto the page (CDP drag events), one by a real Cmd+V paste; a Vimeo link was
refused kindly; reordered by pointer drag and by arrow key; scrubbed into a video (the move at that point was marked)
and into a rest; on the selected video set one move to 0.75× and copied another (the total went from 19 to 21 min
and stayed after a reload; "My versions" showed 3 changed moves); deleted a class; Start class opened the first
video with the class fragment and the card said "Video 1 of 3". Screenshots in `docs/screenshots/class-builder/`.
**Unverified:** in Rachel's own Chrome; dragging a link from a real second window (the drop was simulated through
the browser's own drag events); screen readers; touch.

**Checked 2026-12-02** as a loaded extension in a headless Chromium (see `src/features/panel/README.md`): a logged
practice, My versions, the class list and Start class (which ran a two-video class); screenshot
`docs/screenshots/wiring/06-home.png`. **Unverified:** in Rachel's own Chrome. The screenshots (`docs/screenshots/home/`) are the
built page in Chrome with `chrome.storage` faked and sample data; the toolbar click is covered only by a unit test.

Issue: #16. Owner: Rachel.
