# Error analysis: plan → Google Calendar → phone, 2026-12-05

Same method as `2026-12-03-error-analysis.md`: dimensions → synthetic users → journeys → traces → the **first**
failure in each trace → group into failure modes → fix or hand over. Run overnight while Rachel slept.

**In one line:** after the fixes, 12 of 13 laptop journeys pass; the one left (no calendar cue on the card) is the
price of having one entry, and is now signposted. On the phone, playback itself held up in portrait, small screen and
landscape; what fails is everything *around* one video: there is no way yet to see or switch the other videos of a
workout, landscape Ready needs a scroll, and the calendar event still links to YouTube, not to the play page.

## How it was run
- **Laptop:** `scripts/evals/walk-calendar.mjs`, the built extension in headless Chrome for Testing (`start.sh`,
  `--mute-audio`, fresh profile). Each journey seeds My Week, then acts with real CDP mouse, keyboard or touch events.
  Google Calendar is never opened: `chrome.tabs.create` is replaced by a recorder, so the event is read from the link
  the page asked for. Traces: `2026-12-05-calendar/traces/` (before fixes) and `2026-12-05-calendar/after/`.
- **Phone:** `scripts/evals/walk-phone.mjs` on the deployed play page (https://unrush-play.vercel.app, the tai chi
  test link `/t/`), an emulated iPhone (Safari user agent, touch, 390×844, 375×667, 844×390, rotation mid-play),
  YouTube muted. Traces: `2026-12-05-calendar/phone/`.
- **Not verified:** a real iPhone or Android; the Google Calendar and iPhone Calendar apps; Rachel's own Chrome;
  screen readers; the multi-video play page (being built in the play-page session).

## Dimensions
| Dimension | Values |
|---|---|
| Device | laptop 1440 · laptop 900 · touch laptop (no hover) · iPhone 390×844 · iPhone SE 375×667 · landscape 844×390 |
| Input | mouse · keyboard only · touch · double click · fast repeated taps |
| Data | one video · 3-video workout · 6-video playlist workout · empty workout · long bilingual titles |
| Schedule | one day with time · no time · recurring (3 or 6 coming days) · past days only |
| Way in | calendar card · card ⋯ · Library Schedule then card · Workouts list · calendar link on the phone |
| Habit | explorer · ⋯ / right-click first · impatient · edits after adding |

## Synthetic users
Maya (first-timer, wants a reminder) · Leo (routine builder, 3 to 6 days) · Ana (small window, keyboard, impatient)
· Kenji (Chinese and English titles, long playlists) · Grace (touch screen; phone on a stand) · Omar (⋯ first, edits
and breaks things, old links) · Priya (schedules then wants it in her calendar; practises on the phone) · Sam
(missed a day; taps everything) · Lin (small iPhone).

## First failure per trace (before fixes)
| # | Who | First failure | Mode |
|---|---|---|---|
| C01 | Maya | the card shows nothing about Google Calendar | A |
| C06 | Omar | ⋯ has no Google Calendar and says nothing about where it went | A |
| C07 | Priya | after Schedule the toast says only "Core in 15 is on Saturday." | A |
| C09 | Sam | past-only workout: no Scheduled, no word on why there is no Google Calendar | B |
| C11 | Maya | empty workout: Add gives an event with empty details | C |
| C12 | Ana | a double click opens two Google Calendar tabs | D |
| C08 | Leo | opened from the 6th day: rows jump from Mon to Thu, "+ 2 more later" points the wrong way (found reading the trace) | E |
| P02 | Priya | landscape: a tap on the picture shows nothing, no way to see where in the workout she is | F |
| P07 | Grace | landscape Ready: Start is below the fold (561 px of 390) | G |
| (all phone) | everyone | the event's link is a YouTube link: on a phone it opens the YouTube app with the whole video, not My version | H |
| C02 C03 C04 C05 C10 C13, P01 P03 P04 P05 P06 | | passed | |

## Failure modes and fixes
| Mode | What it is | Count | Fix | Where |
|---|---|---|---|---|
| **A. The one entry is not signposted** | people look on the card, in ⋯, or right after scheduling | 3 | Kept one entry. Two signposts, no new buttons: the schedule toast now says "Open it to add it to Google Calendar."; ⋯ ends with a muted line "Google Calendar: click the card, then Scheduled". C01 stays a known cost. | My Week, PR 135 |
| **B. Dead end without a coming day** | a workout only on past days hides Scheduled silently | 1 | "Not on a coming day. Schedule it to add it to Google Calendar." in its place | My Week, PR 135 |
| **C. Nothing to play** | an empty workout made an empty event | 1 | the day is listed without Add | My Week, PR 135 |
| **D. Double click** | two tabs | 1 | a second click within 1.5 s is ignored | My Week, PR 135 |
| **E. Order of rows** | the marked far day broke the time order | 1 | rows stay in order; "+ N more" stands where days were left out | My Week, PR 135 |
| **F. One video, no workout around it** | phone shows no "2 of 3", no list, nothing on a tap | 1 (all multi-video use) | Rachel's three-state spec (docs/design/phone-multi-video.md) | play-page session |
| **G. Landscape Ready** | Start needs a scroll | 1 | fit Ready to the height in landscape (smaller picture or Start beside it) | play-page session |
| **H. Calendar → phone not wired** | the event links to YouTube | every phone user | switch the event to the play link once the play page merges (needs a link builder exported from `src/features/play`) | My Week after PR 133 |

## After the fixes
Laptop, same 13 journeys: 12 pass, C01 fails by design (see A). Screens: `2026-12-05-calendar/after/shots/`.

## Multi-video play page (PR 139, run later the same night)
Built locally from `claude/phone-play-multi-video`, a 3-video link from its own `encodeWorkout` with real videos
(short parts so each video ends quickly). Journeys M01–M06 in `walk-phone.mjs` (`MULTI=<fragment>`), traces in
`2026-12-05-calendar/phone-multi/`. Two full runs plus repeats.

| # | Who | Result |
|---|---|---|
| M01 | Leo, portrait start to finish | pass: "3 videos", "1 of 3", end → Next (stays, no auto-advance) → 2 of 3 |
| M02 | Sam, switches from the Videos sheet | pass: current marked, pick 3 → 3 of 3, sheet closed → Workout done |
| M03 | Grace, landscape on a stand | Ready fits (Start at 136 of 390); chip tap → "1 of 3 · …"; right-side list; Next float. Failed 3 of 4 runs at video 1's end: error 5 → can't play |
| M04 | Priya, rotates mid-workout | pass |
| M05, M06 | controls for M03 (landscape without the list; portrait with the list) | each failed once with the same error 5 |

**Mode I (new): a passing error ends the workout.** YouTube reports error 5 right at a jump between parts (here
48 s → 60 s) and the page shows "This video can't play here." for a video that was playing a second earlier: 4 of 9
runs of that video, in both orientations, with or without the list. Possibly headless-only, but on a real phone it
would be a dead end mid-workout. Proposed fix (sent to the play-page session): after playback has started, reload the
same video at the current part once or twice before giving up; only a first-load error is permanent. Also on the
can't-play screen: name the video that failed, and make "Play <next> →" the only primary button.
Modes F and G from above are fixed in PR 139 (landscape Ready fits; "2 of 3" float from the chip, on rotation and
on each video start).

**Re-run on 867e525 (mode I fix: reload at the current part after a mid-play error or an 8 s stall, at most twice;
can't-play names the video, Play next is the main button):** M01–M06, two full runs, 12 of 12 pass (before: 4 of 9
runs of video 1 ended in can't play). Traces of one run in `2026-12-05-calendar/phone-multi-after/`. The walker
cannot tell whether YouTube raised error 5 and the page recovered, or the error simply did not happen this time; a
real phone is still the test.

**Mode H fixed (after PRs 133 and 139 merged):** the event's first line is now "Play on your phone" with a play-page
link. New journey C14 (two of three videos cut): the link carries the two cut videos as a workout (`p=2`, v0, v1),
the laptop line follows. All 14 laptop journeys re-run: 13 pass, C01 by design. Traces in
`2026-12-05-calendar/phone-link/`. The link opened in a local build of main reads as "Mobility flow · 1 of 2"; the
page live on Vercel was still the older build and refused it (format 2) until redeployed.

**Add week to calendar (.ics):** new journey C15 (Leo): the week bar button downloads one file with this week's
coming workouts only (a past day this week is left out), all-day for a day with no time, phone links inside; the line
after says where to import in Google Calendar; a double click makes one file; on an empty week the button is off
and says why. All 15 laptop journeys: 13 pass, C01 and C07 by design. Traces in `2026-12-05-calendar/week-ics/`.
Not verified: importing the file into real Google Calendar or Apple Calendar.

**One subscribe link:** C16 (Priya) subscribes from the week bar against the live feed: Google's add page opens with
`cid=webcal://unrush-play.vercel.app/feed/<id>.ics`; the feed holds both days with phone links; scheduling another
day (written straight to storage, as the YouTube card does) reaches the feed within seconds through the service
worker; Stop updating deletes it. Found and fixed on the way: the server's CORS headers did not allow DELETE, and its
404 had none. All 16 journeys: 14 pass, C01 and C07 by design. Not verified: Google Calendar's own fetch and refresh.
