# Messy journeys through My Week: plan (2026-12-05)

Real people don't click once and wait. They double-click, change their mind, press Esc halfway, open a second thing
while the first is still open, reload, resize, and keep two tabs. This eval walks My Week the way they do, on purpose,
and records everything that goes wrong. Built on `claude/calendar-subscribe` (PR #146), which has every recent
feature: the week bar's Add to calendar (This week only / Keep my calendar in sync), Open on phone, Change date or
time, the card ⋯ menu, and the full-page Library.

Walker: `scripts/evals/walk-messy.mjs` (headless, muted Chrome; own CDP port). Traces and screenshots:
`traces/`. Findings: `FINDINGS.md`.

## Dimensions

| Dimension | Values used |
|---|---|
| Device and window | wide laptop 1440 × 900; small window 900 × 760; touch laptop 1280 × 800 (no hover, coarse pointer); zoom 150% (960 × 600 CSS px); resized 1440 → 800 → 1440 with a popup open |
| Input | mouse; keyboard only; touch; typing into fields instead of picking |
| Experience | first-timer (empty or near-empty week); returning user; power user (keyboard, ⋯ menu, copy links) |
| Data | empty week; one video; a 3-video workout; an uncut video, alone and inside a workout; past days only; long Chinese and English titles; 11 workouts in one week |
| Intent | practise now on the phone; plan the week; keep a calendar in sync; change their mind |

### Messiness, deliberately

Each behaviour is used in at least one journey (the journey ids are in brackets).

- Double and triple clicks: card (M01), Open on phone (M01), Start on YouTube (M01), Save (M03), Undo (M03), a day in
  the day picker (M11), Open Google Calendar (M05), a disabled option (M10).
- Clicking while something is still loading: Open Google Calendar while the feed is being sent (M05, M06).
- Two popups at once: the ⋯ menu while Add to calendar is open (M02); the week arrows behind a dialog (M07); Set up
  this video while Open on phone is open (M12).
- Esc halfway: in Change date or time after changing the time (M02); in the ⋯ menu and the calendar panel (M02); to
  leave the details (M02).
- Back or Cancel, then redo: ‹ Back in the calendar panel then the same choice again (M02, M10); × instead of Save,
  then redo (M03).
- Changing the date or time twice in a row (M03), and rescheduling twice in a row from ⋯ (M11).
- Scheduling then immediately deleting (M11); removing then Undo twice (M03).
- Switching calendar app mid-setup (M05); turning sync off and on again (M05).
- Copying while the clipboard is blocked: workout link and subscription link (M08).
- Resizing the window with a panel open (M07); scrolling with the panel open at 150% zoom (M04).
- Navigating weeks with a dialog or panel open (M07).
- Two tabs of My Week at once (M06).
- Reloading mid-flow (M07).
- Closing Open on phone by clicking outside, and with Esc (M01).
- Typing into the time field instead of picking (M09); typing into the time list (M09).
- Picking a past date, and clearing the date (M09).

## What every step records

Action, expected, observed, ok, a screenshot, console errors since the last step (`Runtime.exceptionThrown`,
`console.error`, `Log.entryAdded` errors other than YouTube thumbnails), and the UI state: which menu is open, which
dialogs are open, where focus is (and whether that element is still on the page), scroll position, sideways
overflow, and the toast. Every journey ends with **Leave the page as the journey ends**: no menu or dialog left
open, focus on a live element, no sideways scroll, no console errors.

## Personas

| Id | Persona | Mix | Story and goal |
|---|---|---|---|
| M01 | Maya, first-timer | laptop 1440, mouse, triple-clicks; 3-video workout today | Wants today's workout on her phone in the living room. Clicks everything three times because the laptop is slow. |
| M02 | Leo, power user | 900 px window, keyboard only; 2 workouts this week | Plans his week without the trackpad. Opens ⋯ while the calendar panel is open, Esc halfway through a time change, expects focus where he left it. |
| M03 | Grace, returning | touch laptop, no hover; one workout tomorrow, all day | Keeps changing her mind: 8:00, cancel, 9:00, 6:00 PM, move it, remove it, Undo twice. |
| M04 | Kenji, returning | zoom 150%; 11 workouts with long Chinese and English titles | Plans a crowded week at large text. Needs every card and the calendar panel to fit. |
| M05 | Priya, returning | laptop 1440; 2 coming workouts; live feed | Keeps her calendar in sync. Picks Apple, switches to Google, double-clicks Open, later turns sync off and on with Outlook. |
| M06 | Sam, returning | two tabs of My Week; live feed | Changes the time in one tab, removes in one tab, turns sync on in one tab, then uses the other. |
| M07 | Nora, returning | 1440 → 800 → 1440; workouts this week and next | Reaches for next week with a dialog open, the tab reloads mid-change, drags the window narrower with a panel open. |
| M08 | Omar, power user | clipboard blocked; one cut and one uncut workout; live feed | Copies a workout link and a subscription link on a locked-down work laptop. |
| M09 | Ivy, returning | typing into fields | Types "0715P" into the time field, types into the time list, enters last week's date, clears the date. |
| M10 | Ana, first-timer | empty week, one Library video | Pokes at Add to calendar before having anything, backs out, schedules her first video, reads the hints. |
| M11 | Ben, returning | double-clicks; two Library videos | Double-clicks a day to schedule, removes at once, reschedules twice in a row. |
| M12 | Rosa, returning | past days; a workout with one uncut video | Catches up on a missed workout on her phone; one video in it was never split into moves. |

## How findings are grouped

By root cause, not symptom: one cause that shows in three journeys is one group. Each group gets the traces and
screenshots that hit it, a severity (blocks the goal / confuses / cosmetic), the suspected cause with `file:line`,
and a proposed fix (code, copy, or a process change such as a lint rule or an instruction for build sessions).
Small, clearly correct fixes inside My Week's own files are made here, one commit each, and the affected journeys
are re-run; the rest are proposals for Rachel to choose from.

## Limits

Headless Chrome for Testing, not Rachel's Chrome: everything here is **unverified in real Chrome**. Touch is
emulated (CDP touch events, `hover: none`), zoom 150% is a 960 × 600 CSS viewport, and a "slow network" is real
network latency to the live feed, not throttled. Google, Apple and Outlook are never opened: `chrome.tabs.create`
is replaced by a recorder.
