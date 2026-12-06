# Whole-journey error analysis: findings (2026-12-06, overnight)

**In one line:** the planning half (Save to Library → Schedule → My Week → routine → calendar → phone) now works end to
end, but the follow-along half misses its own pitch: **the video never waits unless you find "Pause after each move"
in the gear (8 of 11 follow-along traces)**. After that, people get stuck on **double presses that undo themselves (4
of 4 double-clickers)**, **a card that folds away under the pointer so the next click opens another YouTube video (2
of 2 at 150% zoom)**, and **no way to rename a move (4 of 4 cut fixers)**.

Plan, personas and tuples: [PLAN.md](PLAN.md). Build: `main` at 0d35a29. 19 traces, 168 steps: **124 ok, 22 failed,
22 judged by reading**. Traces: `traces/T01.json` … `T19.json`; 155 screenshots in `traces/shots/` (7.2 MB; each
step's file is in its `shot` field, e.g. `T06-05.jpg` is trace T06's 5th screenshot). Walker:
`scripts/evals/walk-journeys.mjs`. **Everything below is unverified in real Chrome** (headless Chrome for Testing,
signed out, emulated touch and zoom).

## How it was run (and what it could not test)

- Headless, muted, fresh profile, CDP port 9617; every video muted at every step. Nothing played aloud.
- **Gemini (FlowQ cut server): 5 videos, the cap.** `vNyJuQuuMC8` (cut once while exploring, before the guard
  existed), `Ef6LwAaB3_E`, `DGjRXQ7FO4s`, `moYiLzcj89U`, `e01Lfv0CD6k`. The guard saw 84 answers: **14 misses** (new
  pieces, about $0.0066 each, about $0.09 together) and 70 cache hits (free); the 5 pieces of the exploring cut are not
  in that count (hit or miss unknown, at most about $0.03). Every other server request (`0h7taISrO7c`, `rVkXRhDsGTU`,
  and `inL-zRXWpkk` for the seeded fixture) got a 503 from the walker, so those traces show the quick cut. No key was
  read, printed or stored. Log: `gemini-budget.json`.
- **Ads: YouTube served no pre-roll in any of the 19 traces** (it did twice while exploring). The ad dimension is
  not covered here; `docs/qa/2026-12-03-ready-after-ads.md` still stands.
- Native `<select>` menus (times) cannot be clicked headless; times were set by script (noted in each trace). Dates
  were typed with real key events and took.
- Google, Apple and Outlook were never opened (recorder / download names only).
- Harness breakages, fixed in the walker (not product bugs): (1) `lib.mjs`'s `key()` sends `rawKeyDown` with a
  native key code; after it headless Chrome stops acknowledging mouse moves for 5 s each (a drag took 77 s and
  failed). The walker sends Esc as a plain `keyDown`. (2) The toolbar popup never shows up as a target: on a video it
  sends `{open: true}` and closes at once, and a second "click" hides the card. (3) CDP Fetch interception lives only
  as long as its session, which is how the exploring cut slipped past; hence the browser-level guard.
- One walker artifact left in the counts: `T04` step 12 "Press Start" failed only because the video was already
  playing (a tap on a row had started it).
- Not tested: real Chrome signed in; whether the FlowQ icon is pinned or in the puzzle menu; screen readers; how the
  chime sounds; a real phone opening the link; ads.

## Open coding: the first failure or friction in each trace

"First friction" includes judged steps (a first-timer finding nothing on the page); "first measured failure" is the
first step that failed its check. Later blockers follow.

| # | Who / what | First friction (step) | First measured failure | Later |
|---|---|---|---|---|
| T01 | first-timer, chapters, 1536 | Nothing on the page says how to start FlowQ (1) | The move ends and the video plays on (5) | works once "Pause after each move" is on |
| T02 | first-timer, 7 min talky, 900 | same (1) | Video plays on past the move (6) | folded card covers 5% of the player while playing (pass) |
| T03 | first-timer, HIIT, double | same (1) | Double-click on "Skip the talking" switches it on and off again (4) | video plays on past the move (6) |
| T04 | returning, fix cut, touch, double | – | Double tap on Edit moves opens and closes it (4) | no rename (5); double tap on Duplicate makes 2 copies (6); last row's Skip covered by the Undo notice (8); handle drag by touch did not move the row (9, emulated) |
| T05 | returning, fix cut, 1536 | – | No way to rename "Superhero mountain pose"; a double-click on the name starts that move playing (5) | last row's Skip covered by "… skipped · Undo" (8) |
| T06 | returning, fix cut, quick cut, 150% | – | Double-click on a row name: the first click plays it, the card folds, the second click lands on YouTube and opens another video; FlowQ off (5) | no rename; edit list shows one row and the Undo notice covers it (6–8); drag overshoots to the top (9) |
| T07 | first-timer, no captions, 900, leaves | same as T01 (1) | Video plays on past the move (7) | leaving mid-cut and coming back: moves in 3 s (pass) |
| T08 | first-timer, Chinese, 1536 | same (1) | Video plays on past the move (5) | – |
| T09 | returning, German, 150% | – | Same fall-through as T06: the second click opened another video (5) | no rename; one-row edit list; drag overshoots (9) |
| T10 | first-timer, 62 min, leaves | same (1) | Video plays on past the move (6) | quick cut of 72 parts (server stubbed) |
| T11 | returning, 61 min chapters, 900 | – | Video plays on past the move (6) | – |
| T12 | first-timer, plan a week | same (1) | – (all 8 steps passed) | picker opens on Nov 30–Dec 6 with 6 of 7 days greyed (a Sunday), needs › (5) |
| T13 | returning, plan, 900, double | – | Double-click on "Scheduled for today · Schedule it on another day" opens and closes the picker (3) | My Week shows "Scheduled for Sun, Dec 6 · Undo" for nothing new (4); double-click on ⋯ opens and closes the menu (5) |
| T14 | returning, routine + phone | – | – (all 8 passed) | – |
| T15 | first-timer, routine from the card, 150% | same (1) | – (all 10 passed) | – |
| T16 | returning, Google Calendar | Add to calendar offers only the week on screen (Sunday: one workout; Tuesday's is "next week") (2, judged) | – (passed) | – |
| T17 | returning, Apple + Outlook, touch, double | – | Double tap on Add to calendar opens and closes the window; double tap on Choose calendar picks Apple Calendar under the finger (2) | wanted Outlook, got the Apple calendar file (4) |
| T18 | returning, phone + change time, touch | – | – (all 4 passed) | on touch, day cards have no ⋯ and the details have no Remove (4, observed) |
| T19 | first-timer, no captions, mirror, touch | same (1) | Video plays on past the move (7) | Mirror and its tag work (pass) |

**Re-tagging.** All 19 were coded twice. On the second pass T06 and T09 moved from "no rename" to the fall-through
(the double-click that loses the page happens before the missing rename matters); T16's calendar range stayed a
judged friction (its steps passed); T04's touch drag was kept out of the counts as unverified emulation.

## Failure modes (axial coding), sorted by count × severity

Severity weight: blocks the goal 3, confuses 2, cosmetic 1. Count = traces where the mode shows at all.

| # | Failure mode (root cause) | Traces | Count | Severity | Score | Fix now / decision | Feature folder | Size |
|---|---|---|---|---|---|---|---|---|
| F1 | The video does not wait: "Pause after each move" is off by default and lives in the gear | T01 T02 T03 T07 T08 T10 T11 T19 | 8 | blocks (the pitch) | 24 | **Rachel's decision** | `src/features/panel` | S |
| F2 | Nothing on the page while off; no first-run hint where the icon is | T01 T02 T03 T07 T08 T10 T12 T15 T19 (every first-timer) | 9 | confuses (judged, unverified) | 18 | **Rachel's decision** | `src/background` | S |
| F3 | A double press undoes itself, or its 2nd click lands on what appears under it | T03 T04 T13 T17 | 4 | confuses; blocks in T17 | 10 | **Fix now** | `src/features/panel`, `src/pages/week` | S |
| F4 | No rename for a move (a double-click on the name plays it) | T04 T05 T06 T09 | 4 | confuses | 8 | **Rachel's decision** | `src/features/edit`, `src/features/panel` | M |
| F5 | Cramped edit list: one row at 150% zoom, the Undo notice covers the bottom row, drag overshoots | T04 T05 T06 T09 | 4 | confuses | 8 | **Fix now** | `src/features/panel` | S/M |
| F6 | The card folds itself the moment a row starts playing, under the pointer; the next click opens a YouTube recommendation | T06 T09 | 2 | blocks (page lost, FlowQ off) | 6 | **Fix now** | `src/features/panel` | S |
| F7 | The list changes after Ready ("Better moves are ready", e.g. 24 → 27 rows, 1–12 s later) | T05 T08 T09 T12 | 4 | cosmetic | 4 | Measure | `src/features/moves` | – |
| F8 | Add to calendar covers only the week on screen (on a Sunday nothing ahead) | T16 T17 | 2 | confuses | 4 | **Rachel's decision** | `src/pages/week` | S |
| F9 | Touch: no ⋯ on day cards and no Remove in the details | T18 | 1 | blocks (touch) | 3 | **Fix now** (port PR #154 G3; touches `public/week.html`, shared) | `src/pages/week` | S |
| F10 | The card's day picker opens on the current week (6 of 7 days greyed on a Sunday) | T12 T13 | 2 | cosmetic | 2 | **Fix now** | `src/features/panel` | S |
| F11 | Opening My Week shows "Scheduled for … · Undo" for a video already there | T13 | 1 | cosmetic | 1 | Fix now | `src/pages/week` | S |
| – | Touch drag by the handle did not reorder (emulated touch only) | T04 | 1 | unverified | – | Measure on a real touch screen | `src/features/panel` | – |

By persona: every first-timer meets F2 first; every follower meets F1; every double-clicker meets F3; every cut-fixer
meets F4 and F5; both 150% traces meet F6. The planning, routine, calendar and phone journeys (P8–P11) failed only on
F3 (double presses), F8, F9 and F10.

## Each mode: cause and proposed fix

### F1. The video does not wait (8 traces, blocks)
**Seen:** at the end of a move the video plays straight on, in all 8 follow-along traces (`T01` step 5: sought to 4 s
before "Mountain pose" ends at 174 s; at 181 s still playing). After switching on "Pause after each move" in the gear
it stopped within 0.3 s of the end and showed "Waiting for you"; Next played the next move (8 of 8).
**Cause:** `loadFlag(editCardSettings.waitForMeKey)` (`src/features/panel/controller.ts:181`) defaults to false, a
recorded decision (`docs/DECISIONS.md:37` and `:45`, "Wait for me … off by default"), while `docs/SPEC.md`'s pitch is
"The video waits for me". The switch is only in the gear's settings view.
**Proposal (decision, S, `src/features/panel`):** turn it on by default for new installs; or put it beside Start as a
chip like "Skip the talking" ("Wait after each move"); or ask once on the first Start.

### F2. FlowQ is invisible until you find the toolbar icon (9 first-timers, confuses, unverified)
**Seen:** step 1 of every first-timer trace: no FlowQ element on the page. The only way in is the toolbar icon, which
Chrome tucks into the puzzle menu until it is pinned.
**Cause:** `wrap.hidden = !on` (`src/features/panel/panel-v2.ts:749`, "Off: nothing on the video at all (round 2,
Rachel)"); `src/background/background.ts` has no `runtime.onInstalled`, so nothing opens after install.
**Proposal (decision, S, `src/background`):** on install open the Home page with one picture, "Pin FlowQ, then click
it on any workout" (no new permission). Check in real Chrome first whether this is a problem at all.

### F3. Double presses undo themselves (4 traces, confuses; T17 got the wrong calendar)
**Seen:** a double-click or double tap on Skip the talking (`T03` 4), Edit moves (`T04` 4), the card's Schedule button
(`T13` 3), a day card's ⋯ (`T13` 5) and Add to calendar (`T17` 2, 4) leaves it closed or off. In `T17` the second tap
on Choose calendar landed on "Apple Calendar", which had just appeared under the finger, and downloaded a file
although Outlook was wanted. In `T04` a double tap on Duplicate made two copies.
**Cause:** plain toggles with no guard: `editMovesBtn` (`src/features/panel/panel-v2.ts:665-669`), `talkChip`
(`:646-649`), `scheduleBtn` (`:1389-1393`), the day card ⋯ (`src/pages/week/my-week.ts:1111`); the calendar
dialog's backdrop closes on any click (`my-week.ts:1339-1341`). The messy-journey eval fixed the backdrop and
repeat-click cases (G1: `e.detail <= 1`, `repeatClickGuardMs`) on PR #154, **which is not merged**, so main still has
them.
**Proposal (fix now, S):** merge or port PR #154's G1; ignore the second click of a double (`event.detail > 1`) on
every toggle and on a panel's choices right after it opens; Duplicate ignores a repeat within 400 ms.

### F4. No rename (4 traces, confuses)
**Seen:** the row's ⋯ has only Speed, Duplicate, Skip (`T05` 5); a double-click on the name plays that move instead.
Names that need it: quick-cut sentences ("Inhale to reach the arms up" `T06`, "Come back to a neutral spine" `T10`,
"Step the feet hip width apart" before Gemini's cut landed in `T01`), German names for a non-German speaker (`T09`).
**Cause:** no rename in `src/features/edit` (the version's types) or `src/features/panel/edit-list.ts`.
**Proposal (decision, M):** "Rename" in the row's ⋯, saved with the version (`src/features/edit`). Flag: it adds a
control; a better cut (F7) may make it rarer.

### F5. Cramped edit list (4 traces, confuses)
**Seen:** at 150% zoom the card is 360 × 488 CSS px and Edit moves shows one row (`shots/T06-05.jpg`), with the "Copy
added · Undo" notice on it. At 1536 px the "… skipped · Undo" notice covers the last row's Restore / Skip
(`shots/T05-07.jpg`; the walker had to use `element.click()` in `T04 T05 T06 T09`). Dragging a row up two places at
150% sent it to the top (`T06` step 9: "Tabletop" landed first).
**Cause:** the now-playing block keeps its height in Edit moves inside a card capped by the window
(`src/features/panel/panel-v2.css:56`); `.notice` is absolutely placed at the card's bottom with `z-index: 6`
(`panel-v2.css:1101-1105`); the drag's edge auto-scroll (`edit-list.ts:467`, `dragScrollEdgePx: 32`) fires at once in
a one-row list.
**Proposal (fix now, S/M, `src/features/panel`):** in Edit moves fold the now-playing block to one line; move the
notice above the list (or pad the list by its height); scale the edge zone to the list's height.

### F6. The card folds under the pointer; the next click opens another video (2 traces, blocks)
**Seen:** `T06` and `T09` (150% zoom): a click on a row plays that move; the card folds to its header at once because
it lies over the player; the second click of the double-click lands on YouTube's recommendations, which opens another
video (`watch?v=ssaMwhZlIeE`, `watch?v=cb5Yq6_jW4o`), and FlowQ goes off. Reproduced by hand on `e01Lfv0CD6k`. Likely
at 900 px too (the card covers the player there); not tried with a double-click.
**Cause:** `autoFolded = movePlaying && !openedOverVideo && !collapsed && coversPlayer()`
(`src/features/panel/panel-v2.ts:931-933`) folds on the render right after the click, also in Edit moves.
**Proposal (fix now, S, `src/features/panel`):** no auto-fold while Edit moves is open or the pointer is over the card;
otherwise fold after about 1 s or when the pointer leaves.

### F7. The list changes after Ready (4 traces, cosmetic)
**Seen:** Ready with the quick cut in 0.6–0.9 s, then "Better moves are ready" and a new list 1–3 s later (cache hit)
or 7–12 s later (miss): `T05` 24 → 27 rows, `T09` 21 → 24, `T08` 11 → 9, `T12` 24 → 27.
**Cause:** `offerGemini` swaps the list when there are no edits (`src/features/moves/moves.ts:233`).
**Proposal (measure):** count how often Start is pressed before the swap; if often, hold Ready until the server
answers or 3 s pass.

### F8. Add to calendar is bound to the week on screen (2 traces, confuses)
**Seen:** on a Sunday the window lists one workout (today) and none of the coming days (`T16`, `T17`).
**Cause:** `openCalendarDialog(weekOf(shownDay))` (`src/pages/week/my-week.ts:2770`).
**Proposal (decision, S, `src/pages/week`):** from the week bar offer "the next 7 days" (or this week and next on a
weekend).

### F9. Touch cannot remove a workout from a day (1 trace, blocks for touch)
**Seen:** `T18`: on a touch laptop the day cards have no ⋯, and the details offer Change date or time, Open on phone,
Add to calendar, but no Remove.
**Cause:** the `@media (hover: none)` rule that hides ⋯ in `public/week.html`; the fix (Remove beside Change date or
time, messy eval G3) is on PR #154 only.
**Proposal (fix now, S):** merge or port PR #154's G3 (`src/pages/week`, plus `public/week.html`, a shared file).

### F10. The card's day picker opens on a week that is mostly over (2 traces, cosmetic)
**Seen:** on a Sunday it opens on Nov 30–Dec 6 with Mon–Sat greyed; Tuesday needs › first (`T12` 5, `T13`).
**Proposal (fix now, S, `src/features/panel`):** open on the next seven days from today.

### F11. "Scheduled for … · Undo" for nothing new (1 trace, cosmetic)
**Seen:** `T13` 4: My Week, opened from the card of a video already in today's routine, says "Scheduled for Sun, Dec
6" with Undo. **Proposal (fix now, S, `src/pages/week`):** show the arrival toast only after an action on the card.

## What passed

- **Switching on:** the toolbar icon opened the card and reached Ready in 0.6–0.9 s with the quick cut in every
  YouTube opening; no extension console errors in any trace.
- **Leaving mid-cut** (`T07`, `T10`): coming back and clicking the icon showed the moves in 3 s.
- **Small window** (900 px, `T02 T07 T11`): while a move plays the folded card covers 5% of the player.
- **Pause after each move, once on:** stopped within 0.3 s of the move's end, "Waiting for you", Next played the next
  move (8 of 8). The gear's hints read "The video stops when a move ends and waits until you press Next" and "Flips the
  video left to right, so it moves like your mirror"; Mirror flipped the video and showed "Mirrored" (`T19`).
- **Edit moves at 1536 px** (`T05`): Duplicate (tagged Copy), 0.75× from ⋯ → Speed, Skip with Restore, the springy
  handle drag (two places up in 1.6 s), Done editing, Save for next time; reopening brought FlowQ back by itself with
  my version.
- **Planning** (`T12`, `T13`, `T15`): Save to Library → My Week opened on the Library with the video lit
  (`mw-located`); Schedule this video → day → "Scheduled for Tue, Dec 8" → My Week on that day, card lit
  (`mw-target`); ⋯ time 6:30 PM and Reschedule to Thursday ("✓ Moved"); Remove then Undo restored it once.
- **Routines** (`T14`, `T15`): Create routine numbered the picks 1, 2; Save routine; Schedule with a typed date and a
  time; the week jumped to the routine, lit "✓ Scheduled". Start on YouTube opened video 1 with FlowQ on, playing.
- **Calendar** (`T16`): Google Calendar got "Sunday reset · FlowQ" at the chosen time, and the window said to click
  Save there. Apple downloaded one file with instructions (`T17`, if by accident).
- **Phone** (`T14`, `T18`): Open on phone showed a QR code and Copy link; × closed it; Change date or time by touch
  saved the date and time.

## Run it again

```bash
npm run build
CDP_PORT=9617 scripts/evals/start.sh "$TMPDIR/evals-journeys"
CDP_PORT=9617 EXT_ID=<id> BUILD=$(git rev-parse --short HEAD) node scripts/evals/walk-journeys.mjs [T01 T05 …]
```

`EXT_ID` is the unpacked extension's id (open `chrome-extension://<id>/manifest.json` for each service worker listed
on `/json/list`). Only the five `geminiVideos` reach the server, and they are cached there by now; `gemini-budget.json`
keeps counting and the guard refuses a sixth new video.
