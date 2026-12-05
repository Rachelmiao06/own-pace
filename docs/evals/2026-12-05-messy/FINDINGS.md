# Messy journeys through My Week: findings (2026-12-05)

12 personas, 71 steps (plan: [PLAN.md](PLAN.md)). Walker: `scripts/evals/walk-messy.mjs`. Headless Chrome for
Testing, muted, CDP port 9491. **Unverified in real Chrome.**

| Run | Build | Failed steps | Traces |
|---|---|---|---|
| Before | `claude/calendar-subscribe` at 65d6f87 | **18 of 71** in 10 of 12 journeys | [traces-before/](traces-before/) |
| After round 1 | 38f8360, 11 fix commits | **4 of 71**, all four in the groups then left as proposals (G3, G4 Esc-closes-details, G8 M07, G9) | (replaced by round 2) |
| After round 2 | this branch, 4 more fix commits (Rachel: fix all four) | **0 of 71** | [traces/](traces/) |

Each trace (`M01.json` …) has every step's action, expected, observed, ok, the UI state (open menu, open dialogs,
focus, scroll, sideways overflow, toast), console and network errors, and a screenshot (`shots/M01-02.jpg` is
journey M01, step 2). Line numbers in round 1's fixes are as of 38f8360; round 2's are as of this branch's head.
For the round-2 fixes, the steps of M02.5, M03.4–5, M05.3 and M08.3 now also check the new behaviour (focus back on the
card, Remove by touch, "Calendar sync is on", the selected link field), so they are stricter than in `traces-before/`. The live feed was used by M05, M06 and M08; every feed they made was deleted at the end.
Feed addresses are blanked in the JSON; the M08 screenshots show one in a toast, and that feed is deleted (404).

## Summary

| # | Group (root cause) | Traces | Severity | Status |
|---|---|---|---|---|
| G1 | A multi-click is handled as several clicks | 3 (M01 ×2, M05) | confuses | **fixed** (2 commits) |
| G2 | Calendar sync isn't shared between My Week tabs | 1 (M06, 2 steps) | **blocks the goal** | **fixed** |
| G3 | Touch can't take a workout off a day | 1 (M03) | **blocks the goal** | **fixed** (round 2) |
| G4 | Esc and focus depend on where focus happens to be | 5 (M02, M03, M07, M08, M10) | confuses | **fixed** (Esc closes the details in round 2) |
| G5 | A popup's close button is covered by its title | 1 (M03) | confuses | **fixed** |
| G6 | Copy that points to a control that moved | 2 (M10, M12) | confuses | **fixed** |
| G7 | Change date or time accepts a typed past date | 1 (M09) | confuses | **fixed** |
| G8 | Popups don't follow the page they sit on | 2 (M07, M12) | cosmetic (M07) / confuses (M12) | **fixed** (M07 in round 2) |
| G9 | Copy subscription link, clipboard blocked | 1 (M08) | confuses | **fixed** (round 2) |

What held up well, messily: rapid Save and Save again (M03), double-click on a day in the day picker (M11),
reschedule twice in a row (M11), Undo double-clicked (M03), typing "0715P" into the ⋯ time field (M09, saves 7:15 PM
and the menu stays open), typing into the time list (M09), reload mid-change (M07), the week behind a modal dialog
(M07), 11 workouts with long Chinese titles at 150% zoom (M04, no spill and no sideways scroll), and the second tab
following week changes and removals (M06).

---

## G1. A multi-click is handled as several clicks

**Traces.**
- M01.5: triple-click **Start on YouTube** opened **3 YouTube tabs** ([before](traces-before/shots/M01-05.jpg)).
- M05.3: double-click **Open Google Calendar** opened **2 Google tabs** and pushed the calendar twice
  ([before](traces-before/shots/M05-03.jpg)). With a faster double-click the two clicks can both run before the key
  is saved, which makes **two feeds** (one of them subscribed, the other the one FitQ keeps updating).
- M01.2–3: double-click **Open on phone**: the first click opens the panel, the second lands on its backdrop and
  closes it at once. Maya sees nothing happen ([before](traces-before/shots/M01-02.jpg)).

**Severity.** Confuses (extra tabs; a panel that never appears).

**Cause.** No "once" guard on actions that open a tab, call the network or open a popup under the pointer.
`startSession` (`src/pages/week/my-week.ts:2433`, was 2409) and the Open button in the calendar panel (was
`my-week.ts:1415`) ran per click. The dialogs closed on any click on the backdrop (was `my-week.ts:1152` and
`:1510`), including the 2nd click of the double-click that opened them. The old per-day "Add to Google Calendar"
had a guard, `calendarClickGuardMs`, which stayed in `my-week-content.ts` unused when that button was replaced:
the protection was tied to one button, not to the kind of action.

**Fix (done).**
- `my-week.ts:1154`, `:1525`: the backdrop closes the dialog only on a single click (`e.detail <= 1`).
- `my-week.ts:2433`: Start on YouTube again within `repeatClickGuardMs` (1.5 s, `my-week-content.ts:386`, the
  unused setting renamed) is ignored. Covers the card's ▶ too.
- `my-week.ts:1427`, `:1445`: Open Google Calendar / Apple / Outlook and Copy subscription link are disabled while
  they work.

**Proposed (process).** A small shared helper, e.g. `src/shared/once.ts` (`busyButton(button, async () => …)`)
for every button that opens a tab, writes to the network or creates something, and one line in the build
instructions: "Double-click and triple-click every new button before calling it done."

## G2. Calendar sync isn't shared between My Week tabs

**Traces.** M06.4–5: tab A turns sync on; tab B (open since before) still offers "Connect calendar", without
Manage calendar sync or the on look ([before](traces-before/shots/M06-04.jpg)). Doing what B offers made a **new
key**, which replaced A's in storage: the calendar already subscribed in Google from tab A never updates again, and
A's feed stays on the server ([before](traces-before/shots/M06-05.jpg)).

**Severity.** Blocks the goal, silently: the person believes the calendar is in sync and it isn't.

**Cause.** The page read the feed state once at load (was `my-week.ts:2836`), the storage listener ignored the
`fitq.feed` key (was `my-week.ts:2935`), and `turnFeedOn` made the key from the page's own copy (was
`my-week.ts:1277`: `key: feed?.key ?? newFeedKey()`).

**Fix (done).** `my-week.ts:1285`: `turnFeedOn` reads the key from storage and reuses it. `my-week.ts:2972`: a change
to `fitq.feed` updates the button and an open choose screen in every tab. After: B shows Manage calendar sync, and
the stored key never changes ([after](traces/shots/M06-04.jpg)).

**Proposed (process).** Rule for build sessions: "Any state kept in `chrome.storage` that a page also holds in a
variable must be refreshed from `storage.onChanged`, and any write must read storage first." A walker journey with
two tabs (M06) now covers it.

## G3. Touch can't take a workout off a day

**Traces.** M03.4: on a touch laptop (no hover), the card's ⋯ is `display: none`, and the details have no Remove
([before](traces-before/shots/M03-04.jpg)). Grace can change the date and time but cannot take the workout off its
day. (The walker then used the mouse to go on with the journey.)

**Severity.** Blocks the goal for touch users: Remove from calendar and Copy workout link are only in ⋯.

**Cause.** `public/week.html:2594–2598`: `@media (hover: none) { .wk-card-actions .wk-more { display: none } }`,
with the note "⋯ is reached through the card's details". That held when the details had a per-day row with actions;
the round that made Change date or time the one per-day control (2026-12-05) left Remove out of the details.

**Fix (done, round 2, d0766f3).** Each day in the details' Scheduled list has **Remove from My Week** beside Change
date or time (`calendarRow`, `my-week.ts:1540`), with the same Undo toast as ⋯ Remove; focus then goes to the next
day's Change date or time, or to Start. It works by touch, mouse and keyboard. After: M03.4 taps it, M03.5
double-taps Undo and gets the workout back once ([after](traces/shots/M03-04.jpg)). The ⋯ menu still says "Remove
from calendar"; renaming it to match is a one-line follow-up if wanted.

## G4. Esc and focus depend on where focus happens to be

**Traces.**
- M07.5 → end: after resizing with the calendar panel open, focus was on Add to calendar; **Esc did nothing** and
  the panel stayed open ([before](traces-before/shots/M07-05.jpg)).
- M08.3 → end: after Copy subscription link failed, focus fell to the page; Esc did nothing; the panel was left open
  at the end ([before](traces-before/shots/M08-05.jpg)).
- M10.3: ‹ Back on an empty week put focus on the page: the first choice (This week only) is disabled, and focus
  went to it ([before](traces-before/shots/M10-03.jpg)).
- M03.2–3: after Save in Change date or time, focus fell to the page (the details were redrawn and the button
  focus returns to was gone).
- M02.5: **Esc doesn't close the details**; a keyboard user has to Tab back to × ([before](traces-before/shots/M02-05.jpg)).

**Severity.** Confuses (keyboard users get stuck behind an open panel or lose their place).

**Cause.** Esc for the menu was handled only by the menu's own keydown (was `my-week.ts:2874`), so it worked only
with focus inside. Focus targets were chosen with `querySelector("button")`, which can be a disabled button (was
`my-week.ts:1322`). Saving redraws the details without putting focus back. The page's Esc handler (was
`my-week.ts:2929`) knew the import panel and adding, not the details.

**Fix (done).** `my-week.ts:2957`: Esc closes the open menu or panel wherever focus is (focus goes back to its
button; the menu's own Esc still runs first). `my-week.ts:1323`, `:1332`: the first enabled control gets focus.
`my-week.ts:1586`: after Save, focus goes to that day's new Change date or time.

**Fix (done, round 2, 71c1408).** Esc closes a workout's details when nothing is open on top: a dialog takes its own
Esc first, and the menu or panel closes before the details do (`my-week.ts:3032`). Focus goes back to the card or
the Library's Workouts row that opened them (`closeDetailsToOpener`, `my-week.ts:2086`, also used by ×). A Create
workout preview isn't closed by Esc, because that would throw away videos picked but not saved.

## G5. A popup's close button is covered by its title

**Traces.** M03.1: tapping × in Change date or time did nothing; the point at the ×'s centre belongs to the title
"Schedule workout" ([before](traces-before/shots/M03-01.jpg)). The same CSS is used by Open on phone.

**Severity.** Confuses (Esc and a click outside still close it).

**Cause.** `public/week.html:3330` `.mw-phone-title { margin: calc(-1 * var(--op-space-6)) 0 0 }` pulls the title up
beside ×; the title comes later in the page, so it paints over the ×. The Change date or time dialog also borrows the
class `mw-phone` from the phone panel (`my-week.ts:1521`, `"mw-phone mw-sched-dialog"`), so
`document.querySelector(".mw-phone")` can match either: the same kind of clash as `mw-schedule` (one class on a
dialog and a button, so the button's rule overrode the dialog's hidden state).

**Fix (done).** `public/week.html:3243–3247`: `.mw-close` is `position: relative; z-index: 1`.

**Proposed (process).**
- Naming: a shared look gets its own base class (`mw-dialog`), and every element its own unique class for scripts
  and tests (`mw-phone-panel`, `mw-sched-dialog`). Never reuse another component's class to borrow its look.
- A lint script (`scripts/check-classes.mjs`, in CI) that lists classes given by `el(tag, "…")` to more than one
  kind of element (a `dialog` and a `button`, say). It would have caught `mw-schedule`.
- A hit test in the walkers: for each visible button, `document.elementFromPoint(centre)` must be the button or
  inside it. One loop would have caught this on day one.

## G6. Copy that points to a control that moved

**Traces.** M10.5: the ⋯ menu said "Google Calendar: click the card, then Scheduled"; M12.2: a workout with no coming
day said "Schedule it to add it to Google Calendar." Both describe the per-day button that moved to the week bar's
Add to calendar ([before](traces-before/shots/M10-05.jpg), [before](traces-before/shots/M12-02.jpg)).

**Severity.** Confuses (sends people looking for a button that isn't there).

**Cause.** `my-week-content.ts:287–288` (`calendarWhere`, `noComingDay`) were not revisited when Add to calendar
moved.

**Fix (done).** "Calendar: Add to calendar, at the top of the week" and "Not on a coming day. Schedule it, then use
Add to calendar at the top of the week."

**Proposed (process).** When a feature moves or is renamed, the build session searches `*-content.ts` for its old
name and old place ("Scheduled", "Google Calendar") and lists every line it touched in the PR.

## G7. Change date or time accepts a typed past date

**Traces.** M09.3: typing last week's date and pressing Save moved the workout into the past, without a word
([before](traces-before/shots/M09-03.jpg)). Clearing the date (M09.4) correctly kept the day.

**Severity.** Confuses (the workout vanishes from this week).

**Cause.** `date.min` (`my-week.ts:1548`) only greys out past days in the picker; Save used `date.value` as typed.

**Fix (done).** `my-week.ts:1574`: Save checks the field; a date before today shows the browser's own "must be …
or later" note, and nothing moves.

## G8. Popups don't follow the page they sit on

**Traces.**
- M07.5: the ⋯ menu opened at 800 px stays at its old spot after the window is widened to 1440: its right edge is
  391 px left of its ⋯, pointing at nothing ([before](traces-before/shots/M07-05.jpg)).
- M12.4: Set up this video on YouTube (in Open on phone) opened YouTube but left the panel open, so Rosa comes back
  to a dimmed page ([before](traces-before/shots/M12-04.jpg)).

**Severity.** Cosmetic (M07), confuses (M12).

**Cause.** The menu is placed once, in page pixels (`placeMenu`, `my-week.ts:2612`); crossing the one-pane width
redraws the cards (a new ⋯), and nothing re-places or closes the menu. The phone panel's Set up button didn't close
the panel (`my-week.ts:1172`).

**Fix (done).** M12: `my-week.ts:1173`, Set up closes the panel first.

**Fix (done, round 2, 183f8d0).** On resize, one frame later (so the one-pane switch has redrawn the week first),
the open ⋯ menu or calendar panel is placed under its button again, or closed when that button was redrawn away or
left the window (`followAnchor`, `my-week.ts:2661`). After: in M07.5 the ⋯ menu closes when the window is widened
past the one-pane width ([after](traces/shots/M07-05.jpg)). Scrolling needs nothing: the menu scrolls with the page.

## G9. Copy subscription link with the clipboard blocked

**Traces.** M08.3: on a locked-down laptop, Copy subscription link put the raw address in a toast that vanishes after
13.5 s and can't easily be selected; it also turned calendar sync on without saying so
([before](traces-before/shots/M08-03.jpg)).

**Severity.** Confuses.

**Cause.** `my-week.ts:1452`: the failure path is `toast(urls.https, …)`.

**Fix (done, round 2, 0abc508).** As Open on phone does it: on failure, the link shows in a read-only field under the
button, selected and focused, with "Couldn't copy. Select the link and copy it." (`my-week.ts:1461`). Wherever sync
may just have been turned on (the app screen after Copy, and the check screen after Open Google Calendar / Apple /
Outlook) the panel says "Calendar sync is on." with Manage calendar sync under it (`syncOnLine`, `my-week.ts:1376`).
The copied toast says it too. After: [M08.3](traces/shots/M08-03.jpg), [M05.3](traces/shots/M05-03.jpg).

---

## Not grouped

- M10.4 failed in 2 of 3 runs on the old build (opening the just-scheduled card showed no details) and passed 4 of
  4 times in isolation. It followed M10.3, where Esc could not close the panel (G4); after the G4 fix it passes.
  Watch it in later runs.
- Harness noise, filtered out: the made-up video ids have no YouTube thumbnails, and after a reload Chrome logs those
  404s against `week.js`. The walker now reads failed requests from the Network domain and ignores `i.ytimg.com`.
- The walker can't reach an asleep extension service worker to find the extension id; it now derives the id from the
  unpacked folder (`EXT_DIR`).

## Proposed process fixes, together

1. **A messy pass in the build instructions** (for `CLAUDE.md`, a shared file, so for Rachel to approve): before
   saying a UI change works, double-click every new button, press Esc with focus outside the popup, open it while
   another popup is open, try it in a second tab and in a 900 px window.
2. **A busy-button helper** in `src/shared/` for buttons that open tabs, call the network or create things (G1).
3. **Unique classes for scripts, shared base classes for looks**, and a CI script that flags a class used on two
   kinds of element (G5; would have caught `mw-schedule`).
4. **A hit test in every walker**: each visible button's centre must hit the button (G5).
5. **Storage-backed state follows `storage.onChanged`, and writes read storage first** (G2).
6. **Search the content file for the old name** when a control moves (G6).
7. Run `walk-messy.mjs` with every My Week PR that touches popups, the calendar panel or the details.
