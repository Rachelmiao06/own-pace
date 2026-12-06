# play
The phone play link (issue 132). Phones cannot run the extension, so a small web page (`src/pages/play/`) plays
one video as "my version" through YouTube's embedded player. This folder holds the pure parts: the link and the
stepping. No DOM, no chrome.*.

- `link.ts`: `encodePlay` / `decodePlay` (the link's `#fragment`), `planFrom(videoId, title, moves, version)` (the
  extension's cut and saved version turned into a plan, through `playOrder` from `edit`), `playUrl(pageUrl, plan)`
  and `planSeconds`. The link is self-contained: the phone has no cut, so it carries the video id, the title and the
  segments in play order, each with start, end, speed and a short name (40 characters at most; the title 80). The
  format is in the file's top comment and in `docs/DECISIONS.md` (2026-12-04, issue 132). An optional `x=` field
  names the moves that never play (skipped), for the page's "My version" sheet; added 2026-12-05 without a format
  bump, left out when it would push the link past 1,500 characters.
- `workout.ts`: a workout of several videos in one link (format 2): `encodeWorkout`, `decodeWorkout` (a one-video
  link reads as a workout of one), `workoutUrl(pageUrl, name, videos)` for My Week's calendar events, and
  `workoutSeconds`. Whole videos are kept within 1,500 characters; the rest are named in `o=`.
  When some do not fit, My Week keeps the whole routine on FlowQ's server and the link is `#r=<16 hex>`
  (`shortLinkUrl`, `shortLinkId`; the page fetches it with `readLink` from `src/lib/flowq-server.ts`).
- `changes.ts`: `changesOf(plan)`, what "My version" changes, from the link alone: skipped moves, other speeds,
  repeats, and whether the order changed. The page puts these into words.
- `names.ts`: `shortName(name)`, the move's name for the small landscape timer (drops brackets, the Chinese half of a
  bilingual name, "on both sides", leading verbs), and `shortTitle(title)`, the video title's short form for the
  page's top line.
- `steps.ts`: `firstStep` and `stepAt(segments, index, time)`, what the page does at each check of the time (stay,
  go on to the next part with or without a seek, or end), plus `secondsLeft`, `partProgress`, `clock` and
  `minutes`. A time well outside the current part means the user moved the video with YouTube's own bar; the page follows them.
- `content.ts`: limits and timings.

Length, measured 2026-12-04: a 20-move link is 1,220 characters for the real tai chi video in the tests (names in
English and Chinese; each Chinese character is 9 characters once encoded) and 662 for 20 plain English names of
about 20 letters, page address included.

Not wired into the extension yet: the calendar link switches to this page in a later PR (after PR 130).
