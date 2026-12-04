# My Week, round 2: who am I adding to, where did it go, where do I start

Feedback on PR #130 (2026-12-04), plus six reference images Rachel saved to her Desktop:
"Unrush My Week_ Add to Sunday", "Gentle Yoga Scheduled for Sunday", "Weekly calendar and video library",
"Unrush My Week calendar and library", "Weekly calendar with workout editor", "Unrush yoga video library".
PR #130 is kept. This round builds on it.

## Every issue and UX point in the feedback

| # | Where | What the user runs into | Why it matters |
|---|---|---|---|
| 1 | + Add workout on Sunday | The right pane shows two things at once. The top has "Add a workout to Sun, Dec 6" with a link box. Below it are Library, Import from YouTube and the tick list. | The user has to guess whether pasting a link saves it to the Library or adds it to Sunday. |
| 1a | same | Nothing says which day is being filled, apart from a small title. | She can lose track of the day. |
| 1b | same | After adding, nothing says where the card went, and the pane stays in a mixed state. | The case doesn't finish clearly. |
| 2 | Day card | The black ▶ sits on the middle of a small thumbnail. In a narrow column the thumbnail, ▶ and a long title crowd each other. | It's hard to read, and easy to tap the wrong thing. |
| 2a | same | ▶ has no fixed place or tap area. | ▶ is how you start, so it should always be in the same spot. |
| 3 | Week after "View My Week" | Three signals compete: the Today dot, the ring around the card, and the toast at the bottom. | Arriving from YouTube, she cares about one thing: the card she just scheduled. |
| 3a | Popup | "View My Week" and "Scheduled for Sat, Dec 5" are separate lines. | One line that says what happened and where to see it is enough. |
| 4 | Goal | Only the editing state was shown, so it was unclear how a saved goal shows on the week. | When she opens the week, she should see what each day is for. |

The two acceptance checks:

- **A.** On Sunday, + Add workout → pick one video → Sunday gets exactly one new card.
- **B.** On YouTube, schedule for Saturday → click the link → My Week opens and the new Saturday card is the first thing she sees.

## What the reference images agree on

- **Header:** "Unrush My Week" and ‹ Nov 30 – Dec 6 ›, with Calendar and Library as one segmented control on the right. The active one is pale pink.
- **Day header:** the weekday in bold ("Sat"), the date muted beneath it ("Dec 5"). No other text in the header.
- **Day card:** title, then length, with a small ▶ at the top right. The thumbnail is optional, and the card stays readable without it.
- **Goal:** a soft pill under the date ("Move gently").
- **Just scheduled:** a chip "✓ Scheduled for Sunday" above that day's cards, and a pink ring around the new card. No toast.
- **Add to Sunday:**
  - The right pane becomes "Add to Sunday" with Cancel, and Sunday's column is outlined.
  - Two choices: **From Library** or **Paste a YouTube link**.
  - Library rows with a check circle on the right.
  - One full-width **Add to Sunday** at the bottom.
- **Library:**
  - "Library" with a dark Import from YouTube button.
  - Tabs: **All · Playlists · Workouts · My versions**.
  - A **Select videos** switch; rows have no checkboxes until it's on.
  - Each row has a thumbnail, "Title · 20 min" with a "My version" or "Workout" badge, a playlist shown as "Morning Yoga · 3 videos ›", and an outlined **Schedule** with a calendar icon.
- **Select videos:** the pane becomes "Select videos" with Cancel, ticks on the left, and "3 selected · Create workout" at the bottom.
- **Create workout:**
  - "← Back", the title "Create workout", a "Workout name" field and "3 videos · 25 min".
  - Rows numbered "1. Warm-up" with a drag handle and the length on the right.
  - A full-width Save workout.

## Problems in the reference images, and what I did instead

| Reference shows | Problem | Built instead |
|---|---|---|
| Calendar and Library as a switch where only one can be on, yet both panes are visible | The control says one thing and the page does another | Two toggles styled as one control. Each is pink while its pane is open, so on a wide window both are pink. Below 1200 px it really is a switch (PR #130). |
| "Scheduled for Sunday ×" | × could mean "remove this from Sunday" | No ×. The chip fades with the ring after a few seconds. |
| A pink chip on Saturday with pink text ("Move gently") | Pink on pale pink is about 3.6:1, too faint for small text | The goal pill uses normal text on pale pink. |
| Add to Sunday with one radio-style check | You may want warm-up + yoga on one day | Check circles that allow several. With more than one ticked, the button says "Add 2 to Sunday" and they play in the order ticked. |
| Save workout as a pink button, Add to Sunday as a black one | Two colours for "the main button" | The main button is always the near-black primary from the design tokens. |
| No "+ Add workout" anywhere | Acceptance check A needs a way in from the day | "+ Add workout" appears when you hover a future day (and always on touch). Columns stay quiet otherwise. |
| A search box in the full-page Library | A new feature that doesn't serve this round | Left out. |
| Workouts as rows in the Library but no way to delete them | The old Workouts card had "Delete workout" | Delete workout is in the workout's details. |
| Day cards with or without a thumbnail, depending on the image | Inconsistent | The thumbnail shows only when the column is wide enough (a CSS container query). Title, length and ▶ always fit. |

## Built in this round

1. **The "Add to <day>" state.**
   - The right pane has one job: title "Add to Sunday", Cancel, then From Library or Paste a YouTube link.
   - Rows show only a check circle. A playlist or a workout can be picked whole.
   - One button at the bottom: Add to Sunday.
   - The day's column is outlined while adding.
   - After adding, the new card gets the ring and the "✓ Scheduled for Sunday" chip, and the pane goes back to the Library.
   - A pasted link is saved to the Library and ticked, so it's clear it will go on Sunday too.
2. **Today vs just scheduled.**
   - The dot by the weekday means only Today.
   - A schedule, a move, an add or arriving from the popup rings the new card and puts the chip on its day.
   - No toast while the calendar is showing. It still appears when the calendar is folded away, and for Undo.
   - Popup: one line, "Scheduled for Sat, Dec 5 · View in My Week →".
3. **Matched to the references:**
   - the header control
   - the day header
   - cards with ▶ at the top right in a fixed 28 px spot (thumbnail only in wide columns)
   - the goal pill
   - the Library with Workouts as rows and a Workouts tab
   - Select videos mode
   - the Create workout pane
