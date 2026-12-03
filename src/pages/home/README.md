# pages/home

The Unrush home page: an extension page (`public/home.html`, built `dist/home.html`) that opens when you click the
toolbar icon. It shows this week's count, your recent practice from the practice log (`src/features/log/`), an
empty state, and two marked, empty sections that later work fills.

Not a feature folder: like `src/content/index.ts`, a page assembles features and only imports from them
(`readPractice` from `src/features/log`, the classes feature, and the card's "My versions" list).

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
- **Classes** (issue #27), **a placeholder for now**: a plain list of classes, most recently changed first, each with
  its name, "2 videos · 38 min" and Start class (saves the run and opens the first video with the class fragment in
  a new tab). Classes are made and filled with "Add to class" under "⋯" on the YouTube card. Rachel is redesigning
  this section (an editor-style strip of videos on top, details below); a follow-up PR builds it, with rename,
  reorder, adding by link and delete (the classes feature already has `saveRename`, `saveMoveVideo`, `saveAddVideo`,
  `deleteClass`). The length counts a video with a saved version as that version (seconds from the card's list), else
  the whole video, plus the rests between videos; "at least" when a length is not known yet. Coming back to the tab
  redraws the page.

## Why the toolbar icon opens a tab (and what changed in the manifest)
- `"action": { "default_title": "Open Unrush" }` with no `default_popup`, so a click fires `chrome.action.onClicked`
  instead of opening a small popup (a popup closes when you click away; this page is meant to stay open). No
  permission.
- `"background": { "service_worker": "background.js" }`: four lines that call `chrome.tabs.create` with the page's
  URL. `tabs.create` needs no permission. No permission added in total; the manifest still asks only for `storage`.
- Not done: reusing an already open home tab. Finding it needs the `tabs` permission, so each click opens a new tab.
- Covers come from `i.ytimg.com`; an extension page may show outside images without a host permission, and the
  image request is sent with no referrer.

**Checked 2026-12-02** as a loaded extension in a headless Chromium (see `src/features/panel/README.md`): a logged
practice, My versions, the class list and Start class (which ran a two-video class); screenshot
`docs/screenshots/wiring/06-home.png`. **Unverified:** in Rachel's own Chrome. The screenshots (`docs/screenshots/home/`) are the
built page in Chrome with `chrome.storage` faked and sample data; the toolbar click is covered only by a unit test.

Issue: #16. Owner: Rachel.
