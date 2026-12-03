# My Week, full end-to-end QA, 2026-12-03

**In one line:** the whole loop works for a first-time user: plan a week on the home page with no YouTube tab open, then practise Tuesday on YouTube from Start to "Session done". Each video started at its saved first move with its speeds and its duplicated move, and "Next video" was one click each time. Two bugs were found and fixed here. The biggest waits are YouTube's ads (109 s before the first video, signed out). The biggest friction is setting up a video's preference, which takes about 9 clicks on the card.

## How it was tested
- **Code:** `main` at f46fe01 (after #81), built `dist/` loaded in Chrome for Testing, `--headless=new`, `--mute-audio`.
- **Profile:** fresh, signed out, no Gemini key, so **0 paid Gemini cuts** (every cut came from captions or chapters).
- **Input:** real mouse clicks and drags through CDP. Pasted text went in with `Input.insertText`.
- **Playlist:** `PLui6Eyny-UzzrFSsKAzMbmFMAChWKQm5x` (Yoga With Adriene, "Yoga For Your Core", 27 videos), plus one single link (`k2Aw9vZm_0E`).
- **Preferences:** saved on the card, the normal way, for `CRKmB-78elI` and `RiDhzDhsQU8`: one move removed, one duplicated, one at 0.85×, then "Save as preference". `BPobdbmzY9o` and `k2Aw9vZm_0E` have none.
- **Screenshots:** `docs/qa/shots-my-week-full/`.

## Clicks and waits: "plan a week and practise Tuesday"
| Job | Clicks / drags | Wait | Notes |
|---|---|---|---|
| Reach My Week | 2 (toolbar icon, "Open My Week") | – | Or the card's ⋯ |
| Playlist → a 3-video session | 5 clicks + 1 paste (Import, paste, tick ×3, "Add 3 as a new session") | **1.1 s** to the picker, **with no YouTube tab open** | The background YouTube tab opened and closed by itself; no tab was left behind |
| One more video → Unscheduled | 2 clicks + 1 paste | 1.5 s | |
| Tuesday and Saturday | 2 drags | – | The day panel jumps to the day dropped on |
| Saturday → Sunday | 1 drag | – | Saturday was already shown after the drop |
| Open the session, reorder two videos | 1 click + 1 drag | – | |
| Add the Unscheduled video | 2 clicks (+ Add a video, the video) | – | |
| Remove one, Undo | 2 clicks | – | Back in its place |
| **Plan, total** | **12 clicks, 4 drags, 2 pastes** | ~3 s of reading | |
| Set up a preference on YouTube | ~9 clicks per video (switch, list, ⋯ Remove, ⋯ Duplicate, speed chip, 3 key presses, Save) | the cut: 3 to 20 s | The switch is hidden until the mouse moves over the player (by design) |
| Practise Tuesday | 6 clicks (Tue, Start, Next video ×3, Back to My Week) | **ads: 109 s before video 1, 28 s before video 3**; otherwise 3 to 5 s from page to playing | Unrush came on by itself on every video |

## What worked (no need to re-test)
- **Import with no YouTube tab:** a playlist in 1.1 s, a single video in 1.5 s, no tab left behind.
- **Planning:** a session from a playlist with ticks in order; drags onto Tuesday and Saturday; Saturday's entry moved to Sunday (only that date changed); open session; drag reorder; add from Unscheduled; remove and Undo.
- **Start from Tuesday:** opened video 1 with `#unrush-class=…&i=0`. Every video came on by itself, with "Yoga For Your Core · video n of 4".
- **Preferences:** "Using your preference" from the first kept move (36.5 s for video 1, 0 for video 4). Both 0.85× moves played at **0.85**.
- **The duplicated move plays twice:** the original ran to its end (165 s), then the copy started again at 119 s (tested in real time from the original's row).
- **Videos without a preference:** on by itself with the normal cut, from its first move (24.6 s, after a removed intro).
- **Next video, in real time:** after the last kept move of videos 1 and 2, "Next video: <title>" appeared and one click opened the next video in the same tab. Ended videos also offer it.
- **Reorder while practising:** on the page during video 1, Alt+↑ moved the last video up one place. After video 2 the card opened the *new* third video.
- **The end:** "Session done · 81 min" with "Back to My Week" (no Repeat).
- **Ads:** the card shows its ad line and waits; my version starts after the ad.
- **Return visits:** a video with a preference, opened from the session's "Open on YouTube", from My versions, or straight on YouTube, comes on by itself with "Using your preference" and no session line. A video without a preference stays off.

## Every bug and friction point
Severity: **blocks**, **confusing**, **slow**, **cosmetic**.

| # | Where | What happened | Severity | Status |
|---|---|---|---|---|
| Q1 | return visit | **A session left halfway sticks.** Start, leave after video 1, open that video again later: after a reload the card quietly said "Yoga For Your Core · video 1 of 4" again. It would do so days later too, because the saved run (`ownPace.classRun`) never expired. It was also inconsistent: the first visit didn't resume, the reload did | confusing | **Fixed:** the saved run counts for 10 minutes (`classSettings.runMaxAgeMs`). It is only a fallback for YouTube dropping the fragment while the next video opens. Unit test added |
| Q2 | card, done | On "Session done" the line "Using your preference · Use original this time" still showed, though there is nothing left to play | cosmetic | **Fixed** |
| Q3 | page, toasts | YouTube titles keep runs of spaces ("Abdominal Wall  \|  14 Minute…") in the tray, the editor, toasts and the calendar text | cosmetic | **Fixed:** tidied when read (`tidy` in `youtube-page.ts`). Test added |
| Q4 | practise | Ads: 109 s before the first video and 28 s before the third (signed out). The longest wait in the whole flow | slow | Proposal P2 |
| Q5 | set-up | Making a video's preference needs about 9 clicks on the card, and the switch only appears when the mouse is over the player. The page says "Not set up yet: open it on YouTube", but nothing guides the set-up there | slow | Proposal P1 |
| Q6 | first visit | The empty My Week shows seven empty days, two empty lists and a small "Import from YouTube" in the corner. The first step is easy to miss (`qa1-0-empty.jpg`) | confusing | Proposal P3 |
| Q7 | card | "Next video: Core Strength Ritual - Yo…" is cut on the button, while the line below already says "Next: <full title>" | cosmetic | Proposal P4 |
| Q8 | card | "Start next video" (shown when the browser keeps the next video paused) **could not be triggered**. Even without the autoplay flag, YouTube played the next video by itself. **Unverified** | – | Rachel's Chrome |
| Q9 | test note | Seeking into a move that plays twice lands on the copy (the earlier QA decision E24). A seek near the original's end therefore looks as if the copy were skipped. It isn't: played through, both run | – | No change |

## Fixed in this PR
- Q1: `src/features/classes/content.ts` (`runMaxAgeMs`), `store.ts` (`saveRun` stores `savedAt`; `loadRun` ignores runs older than 10 minutes or without a time). Tests in `store.test.ts` and `panel/class-run.test.ts`.
- Q2: `src/features/panel/panel-v2.ts` (no preference line on a done session).
- Q3: `src/features/week/youtube-page.ts` (`tidy`). Tests in `youtube-page.test.ts`, `reader.test.ts` and `current.test.ts`.

## Design proposals
- **P1, set up a video from the session (Q5):** "Set up" on a "Not set up yet" video. It opens it on YouTube with Unrush on, the list open, and a one-line hint ("Remove, copy or slow moves, then Save as preference"). It would also mark the session's videos that are still not set up.
- **P2, ads (Q4):** say it once, plainly, on Start session ("YouTube may show an ad before each video"). The card's ad line during a session could name what comes after ("Your session starts when it ends").
- **P3, a first-visit state (Q6):** while My Week is empty, one large "Import from YouTube", and the three steps in a line (import → make a session → drag it onto a day). Hide the empty day strip until there is a session.
- **P4, the Next video button (Q7):** "Next video →" on the button, with the title only in the line below. Or keep the title and drop the "Next:" line during the last move.
- **P5:** Space at the end of a video could open the next video (it does "next move" today).

## Could be hidden
- The "Next: <title>" line under the session line while the button already names the next video.
