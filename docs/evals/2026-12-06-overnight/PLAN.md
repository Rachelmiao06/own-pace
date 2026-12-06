# Whole-journey error analysis: plan (2026-12-06, overnight)

Method as in [2026-12-03](../2026-12-03-error-analysis.md) and the messy-journey eval (PR #154): dimensions →
personas → tuples → expected journeys → traces → open coding of the **first** failure or friction per trace → axial
coding into failure modes by root cause → counts × severity → fix now or Rachel decides.

Since those runs main gained: a redesigned My Week and Library (header tabs My Week / Library, Show-Hide Library,
empty states, routines of several videos, Create routine), an Add to calendar window with a time picker, the arrival
highlight after Save for later / Add to my week, the card's Playback settings view (gear) with hints under "Pause
after each move" and "Mirror video", the phone page, unified naming (#163), springy drag in Edit moves (#156) and the
timer drag (#147).

- **Build:** `main` at **0d35a29** (merge of #147, after #156 and #163), merged into this branch before any trace was
  run. `npm run build`, `dist/` loaded unpacked.
- **Browser:** Chrome for Testing 1255 build from Playwright, `--headless=new`, `--mute-audio`, a fresh profile in
  the session scratchpad, its own CDP port (9617). Every `<video>` is muted again at every step. Nothing reaches the
  speakers; there is no window. Rachel's Chrome and profile are never touched. **Everything here is unverified in
  real Chrome.**
- **Walker:** `scripts/evals/walk-journeys.mjs` (rows in `scripts/evals/journeys.json`), built on `lib.mjs` from
  the earlier harness. Clicks are real CDP mouse events (or CDP touch taps on the touch device) at the element's
  centre after scrolling it into view; when something covers that point the walker uses `element.click()` and says so
  in the trace's notes.
- **The toolbar icon** is clicked the way the earlier re-run did: `chrome.action.openPopup()` from an extension page
  while the YouTube tab is in front. On a video the popup sends `{open: true}` to the tab and closes itself, which is
  exactly what a click on the icon does.
- **Cuts and money.** Switching on asks the FlowQ cut server (Gemini with Rachel's key) unless the creator's chapters
  are already one per move. A guard in the walker (one browser-level CDP connection, `Fetch` on every page) lets
  requests through only for five videos listed in `journeys.json` (`geminiVideos`); a repeat of one of them is a
  server cache hit and costs nothing. Every other request gets a 503, which is what a person sees while the server
  is down or capped (the quick cut stays). Each answer's `x-flowq-cache` header (hit / miss) is kept in the trace and
  in `gemini-budget.json`. No key is read by the walker.
- **Calendars** are never opened: on My Week `chrome.tabs.create` is replaced by a recorder (the Google / Outlook
  link is read from it); calendar files download into a temp folder and only their names are kept.
- **Shortcuts that stand in for waiting:** to see whether a move ends in a pause, the walker seeks to 4 s before the
  move's end. Each trace says where it did.

## Dimensions

| Dimension | Values |
|---|---|
| Experience | first-timer (empty storage) · returning regular (a seeded week: 3 videos, the routine "Sunday reset" today at 8:00, a video in two days, one three days ago) |
| Goal | follow along once · fix the cut (edit moves: rename, reorder, duplicate, remove, speed, save) · plan a week · build a routine · put it in a calendar · open on the phone |
| Video type | yoga with chapters · talky, no chapters · no captions · non-English (Chinese, German) · long (60 min+) · short (7 min) · HIIT with fine chapters |
| Device | 1536 px laptop · 900 px narrow window · 150% zoom (1024 × 576 CSS px) · touch laptop (1280 × 800, no hover, coarse pointer, taps) |
| Behaviour | calm · impatient double clicks · leaves while the video is being cut · ad pre-roll (served by YouTube, not chosen) · existing data vs empty |

## Personas

| Id | Persona | Story and goal |
|---|---|---|
| P1 | Mia, first-timer follower | Found a beginner yoga video; heard FlowQ "waits for you". Wants to follow once without chasing the video. |
| P2 | Raj, impatient HIIT person | Clicks everything twice, hates talk. Wants to get moving, and to shape a short video to his taste. |
| P3 | Elena, regular yoga student | Uses FlowQ weekly. The cut has odd names and a move she wants twice and slower. Fixes it and saves it. |
| P4 | Tom, small laptop | 900 px window beside notes. Follows a quiet stretch with no captions; closes the tab by mistake mid-cut. |
| P5 | Lin, Chinese speaker | Follows a qigong video with Chinese captions. |
| P6 | Greta, German speaker, large text | Browser at 150%. Fixes the cut of a German yoga class. |
| P7 | Sam, long-class person | 60-minute classes; impatient with waiting, leaves while it cuts. |
| P8 | Priya, planner | Wants this week planned: saves videos, puts them on days, changes a time, removes one. |
| P9 | Ana, routine builder | Wants "warm-up + main" as one routine on a day. |
| P10 | Ken, calendar person | Lives in his calendar; wants workouts there, at a time, in Google, Apple or Outlook. |
| P11 | Rosa, phone in the living room | Touch laptop; plans on the laptop, practises from her phone. |
| P12 | Ben, mirror learner | Follows better when the teacher moves like a mirror; touch laptop; no-caption stretch video. |

## Tuples (19)

Every dimension value appears at least twice (phone: T14 and T18; ad pre-roll: whichever traces YouTube served one,
listed in FINDINGS).

| # | Persona | Experience | Goal | Video type | Video | Device | Behaviour | Data | Server |
|---|---|---|---|---|---|---|---|---|---|
| T01 | P1 | first-timer | follow | yoga, chapters | `vNyJuQuuMC8` Adriene 22 min | 1536 | calm | empty | real (cached) |
| T02 | P1 | first-timer | follow | short, talky, no chapters | `Ef6LwAaB3_E` MadFit 7 min | 900 | calm | empty | real |
| T03 | P2 | first-timer | follow, skip talk | HIIT, fine chapters | `KzPj5l9R7Os` FitnessBlender 33 min | 1536 | double | empty | not asked / stub |
| T04 | P2 | returning | fix the cut | short, talky | `Ef6LwAaB3_E` | touch | double | existing | real (cached) |
| T05 | P3 | returning | fix the cut | yoga, chapters | `vNyJuQuuMC8` | 1536 | calm | existing | real (cached) |
| T06 | P3 | returning | fix the cut | yoga, talky, no chapters | `0h7taISrO7c` Kassandra 31 min | zoom150 | calm | existing | stub |
| T07 | P4 | first-timer | follow | no captions, no talking | `DGjRXQ7FO4s` MadFit 16 min | 900 | leave | empty | real |
| T08 | P5 | first-timer | follow | Chinese captions | `moYiLzcj89U` Baduanjin 12 min | 1536 | calm | empty | real |
| T09 | P6 | returning | fix the cut | German auto-captions | `e01Lfv0CD6k` Mady Morrison 22 min | zoom150 | calm | existing | real |
| T10 | P7 | first-timer | follow | long 62 min, creator chapters | `rVkXRhDsGTU` Travis Eliot | 1536 | leave | empty | stub |
| T11 | P7 | returning | follow | long 61 min, creator chapters | `laFWlJllfn8` DEYOFIT | 900 | calm | existing | stub |
| T12 | P8 | first-timer | plan a week | yoga, chapters | `vNyJuQuuMC8` | 1536 | calm | empty | real (cached) |
| T13 | P8 | returning | plan a week | short, talky | `Ef6LwAaB3_E` | 900 | double | existing | real (cached) |
| T14 | P9 | returning | build a routine, phone | seeded Library | – | 1536 | calm | existing | – |
| T15 | P9 | first-timer | build a routine | two videos saved from the card | `Ef6LwAaB3_E` + `vNyJuQuuMC8` | zoom150 | calm | empty | real (cached) |
| T16 | P10 | returning | calendar (Google, time) | seeded week | – | 1536 | calm | existing | – |
| T17 | P10 | returning | calendar (Apple, Outlook) | seeded week | – | touch | double | existing | – |
| T18 | P11 | returning | phone, change time | seeded week | – | touch | calm | existing | – |
| T19 | P12 | first-timer | follow, mirror | no captions | `DGjRXQ7FO4s` | touch | calm | empty | real (cached) |

**Dropped:** Shorts and live streams (unsupported, measured in `docs/video-types/`); a second non-English language on
the real server (budget); signed-in YouTube (the walker is signed out); Gemini on the 60-minute videos (12 pieces
each, over the per-cut budget; they are stubbed, so they show what a person sees when the server is capped).

## Expected journeys (what should happen, step by step)

**Start (every YouTube trace).**
1. Open the video. Expect: the page loads; ads waited out, Skip pressed when it shows. A first-timer can tell how to
   start FlowQ.
2. Click the FlowQ icon in the toolbar. Expect: the card opens beside the video, "Reading the video", the moves within
   a few seconds, stopping at Ready ("Ready · the video waits for Start", video paused). A better cut from the server
   may replace the quick one before she starts.
3. Read the list. Expect: one row per move, named after the move; talk tagged Intro / Talk / Outro; no row much longer
   than its neighbours. (Judged by reading.)

**Follow along (P1, P2, P4, P5, P7, P12).** 4. Start. Expect: the first move plays, its name and time left on the
card. 5. (900 px) Expect: the card leaves the teacher visible while a move plays. 6. Let the move end. Expect (the
pitch, "the video waits for me"): it stops and offers Next. If not: look for a way to make it wait in the gear, switch
it on, try again. 7. Next. Expect: the next move plays. Extra per persona: Skip the talking (P2), the gear's hints
(P1, P5), Mirror video (P12), leaving mid-cut and coming back (P4, P7).

**Fix the cut (P2, P3, P6).** 4. Edit moves. Expect: handles and a ⋯ per row. 5. Rename a sentence-piece name.
Expect: some way to rename. 6. ⋯ → Duplicate. Expect: a copy under it, tagged Copy. 7. ⋯ → Speed → 0.75×. 8. ⋯ →
Skip on the last row. Expect: struck, with Restore. 9. Drag a row up two places by its handle. 10. Done editing.
11. Save for next time. 12. (P3) Reopen the video. Expect: FlowQ comes on by itself with my version.

**Plan a week (P8).** 4. Save for later. Expect: saved to the Library, a way to see it. 5. Add to my week → a day two
days ahead (› to next week if needed). Expect: "Scheduled for …". 6. My Week → on the card. Expect: My Week opens with
the video lit. 7. ⋯ on a workout: set a time, Reschedule. 8. Remove it, then Undo.

**Build a routine (P9).** 1. My Week (or from the card's My Week). 2. Library tab. 3. Create routine → choose two →
Continue → name → Save routine. Expect: listed under Routines. 4. Schedule it on a day at 7:00 PM. Expect: on that
day. 5. (T14) Open on phone; Start today's routine on YouTube. Expect: video 1 of 2 plays with FlowQ on.

**Calendar (P10).** 1. My Week. 2. Add to calendar in the week bar → window with the week's workouts ticked and a time
→ Choose calendar → Google / Apple / Outlook. Expect: Google opens a filled-in event; Apple and Outlook download one
file. 3. Done.

**Phone (P11).** 1. My Week. 2. A workout's details → Open on phone. Expect: a QR code and a link. 3. Close.
4. Change a time from ⋯.

## What every step records

`traces/Txx.json`: action, expected, observed, ok (true / false / null = judged by reading), the card or page as a
person reads it (visible text, controls, the video's time / pause / rate / mirror / ad, the card's box and how much of
the player it covers; on My Week the open dialogs, toast, lit items, sideways scroll), console errors from the
extension since the step began, and a 900 px JPEG in `traces/shots/`. Per trace: notes (fallbacks, shortcuts), ads
seen, and every cut-server request (sent / stubbed, hit / miss).
