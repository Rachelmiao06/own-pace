# Phone playback from the calendar: user flow (draft, 2026-12-05)

Status: design. The single-video play page now exists (issue 132); see Decisions below. Needs Rachel's yes on the open decisions at the end.

## Goal
Plan on the laptop, practise on the phone. A workout added to the calendar from My Week has one link; tapping it
on the phone plays the workout as the user's saved versions (their moves, order, copies, speeds), every video one
after another, without the extension.

## The one hard fact
Chrome extensions do not run on phone browsers (iPhone Safari / Chrome, Android Chrome). Today the calendar link is a
YouTube link with `#unrush-class=…`, so on a phone it opens the YouTube app and plays the plain video. Phone
playback therefore needs a small **web player page** on a real web address. This reverses "Chrome extension, not a
hosted web page" (DECISIONS.md, 2026-12-02) for playback only: the cut still happens on the laptop, where the
extension can read captions; the phone only plays what was already cut.

## How the saved version reaches the phone (no server)
The share code already exists (`src/features/edit/share.ts`): it packs a version (each step's start and end, copies,
speed, removed) into a short code. The calendar link carries one code per video:

`https://<player address>/play#w=<workout name>&v=<videoId>.<code>&v=<videoId>.<code>…`

Everything sits after `#`, so the page's server never sees it: no account, no database, no backend. The link is a
snapshot of the versions at the moment the workout was added to the calendar.

## The flow

1. **Laptop, My Week.** A workout on a day → "Add to calendar". Same Google Calendar prefilled page as today; the
   event's details now start with one line: "Play on your phone: <link>", then the videos in order (plain YouTube
   links as a fallback). Save in Google Calendar.
2. **Phone, the reminder.** Google Calendar (or the iPhone Calendar synced to it) shows "Tuesday mobility · 7:30".
   Open the event → tap the link. It opens in the phone's browser.
3. **Phone, Ready screen.** Workout name, the videos in order with their My version lengths, total time
   ("3 videos · 42 min"), one tip ("Prop your phone up sideways"), one big "Start". The tap is needed anyway: phone
   browsers only play video with sound after a tap.
4. **Phone, Playing.** The video fills the top (landscape: the whole screen). Under it, quiet: "Video 1 of 3 ·
   Move 4 of 12 · about 18 min left" and one slim bar. Removed parts are skipped, copies replay, each move at its
   speed. The screen stays awake while playing (Wake Lock).
5. **Move ends (Wait for me).** Chime, the video pauses on the last frame, and the lower half becomes one huge
   "Next" target (a tap anywhere on it) with a smaller "Again". Flow mode plays through with no stop. The pace
   mode is whatever the user saved on the laptop.
6. **Between videos.** "Up next: Main flow · 18 min" over the paused player, continues by itself after 5 s or on a
   tap. The next video loads in the same player, so there is no page change. YouTube may play an ad here.
7. **Done.** "Workout done · 42 min" and "Back to calendar" (closes the tab). Nothing is saved on the phone.

## When it cannot play as edited
- **Creator blocked embedding** (some videos cannot be played outside YouTube): that video's card says "This one
  only plays on YouTube" with "Open in YouTube" (plain video), then "Skip to next".
- **Link from before an edit**: it plays the snapshot. On the laptop, a workout edited after it was added to the
  calendar shows "Your calendar link is older than your edits · Add again".
- **Too long for one link** (a very long workout): the link keeps the first videos that fit and lists the rest as
  plain YouTube links. Needs the spike to find the real limit.

## What stays the same
The laptop flow (extension, card, My Week, Start on YouTube) does not change. On the laptop the same link also
works, but Start on YouTube stays the better path there (captions, edits, the card).

## To test before building (spike, one PR, no product code)
All unverified until tested on a real iPhone and Android phone:
1. YouTube's embedded player on iPhone Safari: plays inline, seeks to a move's start accurately, pauses at its end
   within ~0.3 s, accepts speeds like 0.85 (the embed may only offer 0.25 steps).
2. Opening the link from the Google Calendar app and the iPhone Calendar app keeps everything after `#`.
3. Longest link Google Calendar's prefilled page accepts with the codes inside.
4. Screen stays on (Wake Lock) on iPhone Safari.
5. Next video in the same player starts after one tap, or needs another.

## Build order after the spike (one feature = one PR)
1. Web player page: Ready, Playing, Next/Again, Between, Done, the fallbacks. Its own folder outside the extension
   build (for example `web/play/`), reusing `edit/share.ts` and the segment logic; tokens from `src/shared/tokens.css`.
   Touches `package.json` (a build script): shared file.
2. Hosting: a free static host (GitHub Pages or Vercel). Static files only, no keys.
3. My Week: the calendar event gets the "Play on your phone" link; the "older than your edits" line.

## Decisions (Rachel, 2026-12-05)
1. Yes: a small public website plays the workout on the phone (playback only; the cut stays in the extension).
2. Host: superseded. The phone play page was built in its own branch (issue 132, PR 133, `src/pages/play/`,
   `src/features/play/`) and hand-deployed to Vercel as a static site; that is where it lives. Multi-video playback
   (portrait and landscape, Rachel's three states) is specced in docs/design/phone-multi-video.md.
3. Snapshot link (versions inside the link, no server) for version 1.
4. No move names on the phone in version 1 ("Move 4 of 12").

How a user starts it: tap the link in the calendar event → the Ready page → one tap on Start (phone browsers only
play video with sound after a tap, so this tap cannot be skipped).
