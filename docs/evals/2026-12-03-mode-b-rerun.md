# Mode B re-run: opening part tagged Intro, 2026-12-03

Issue #125. Failure mode B from `2026-12-03-error-analysis.md` (6 of 32 traces): the opening part was not tagged
Intro, so "Skip intro and talk" did not catch it. Fix in `src/features/moves/` (`heuristic.ts`, `foreign.ts`,
`chapters.ts`, `talk.ts`, numbers and words in `content.ts`); rule in `docs/DECISIONS.md`.

## How it was run

- The walker (`scripts/evals/walk.mjs`, unchanged) from a scratch copy that writes traces outside the repo, so
  `docs/evals/traces/` still holds the original run. Same 9 tuples on two builds, one after the other: `origin/main`
  (45257c7) and this branch. Chrome for Testing 159, `--headless=new`, `--mute-audio`, signed out, fresh profile.
- **No Gemini key on any run** (no money spent). T11 and T13 were key rows, but in the original run the card showed
  the quick cut (captions / chapters) when it was read, so without a key they read the same list. T19 needs Gemini
  (Hindi captions): without a key it ends at "no moves" on both builds, so it is not compared by the walker; its 31
  recorded Gemini names were checked offline instead (none uses the two talk words added, "structure" and "bumper").

## Before and after (step 3, "Read the cut", first row as the card shows it)

| # | Video | Before (origin/main) | After (this branch) | Rubric B |
|---|---|---|---|---|
| T07 | `0h7taISrO7c` captions | Flow · 0:20, no tag (talk 0) | Welcome · 0:20 · **Intro** (talk 1) | fail → pass |
| T09 | `hY_JKb4tQmM` chapters | Bumper · 0:19, no tag; Class Intro · **Talk** | Bumper · **Intro**; Class Intro · **Intro** | fail → pass |
| T11 | `N2MRML-Dk2I` captions | Flow · 0:21, no tag | Welcome · 0:21 · **Intro** | fail → pass |
| T15 | `KzPj5l9R7Os` chapters | Workout Structure · 1:39, no tag | Workout Structure · **Intro** | fail → pass |
| T16 | `ZKG3fSS3688` chapters | Killer HIIT CARDIO Workout · 0:20, no tag | same · **Intro** | fail → pass |
| T20 | `moYiLzcj89U` Chinese captions | 开始 · 0:19, no tag | 开始 · **Intro** | fail → pass |
| T13 | `L0Ji6oTAovo` (ok) | Welcome · Intro; Skip intro and talk → Start at Jumping jacks | same | pass, unchanged |
| T24 | `f3EiRou9p3o` (ok) | INTRO 인트로 · Intro | same | pass, unchanged |
| T19 | `z-fJTXyLxlc` (ok, Gemini) | not re-run (needs a key) | – | checked offline, unchanged |

Every other row, every edit step (speed, copy, skip, save and reopen) and the move counts were the same on both
builds; no step failed that did not fail before (T19 step 2 is "no moves without a key" on both).

## Controls (offline, the extension's own readers and cut)

The captions and chapters of all 31 eval videos were read headless with the extension's own reader and cut with
both versions of the code. Only 9 lists changed, all at row 1: the 7 above plus two openings the creators' own
chapters call Intro (`AvWVYgzH_f4` captions "Flow" 0:00–0:39, chapter "Intro" 0:00–0:34; `f3EiRou9p3o` Korean
captions "시작" 0:00–0:19, chapter "INTRO" 0:00–0:12). In the language samples (`fixtures/languages.ts`) the
chapter "動画紹介" ("video introduction", 36 s) is now Intro; "拉筋運動" ("stretching", 20 s), "Warm Up.",
"Introduction and warm up" and "Workout introduction" (229 s) stay moves. Fixtures for the 6 repro videos and these
controls are in `src/features/moves/fixtures/openings.ts` and `opening.test.ts`.

Screenshots (headless, 900 px JPEG): `docs/screenshots/mode-b/` (T07 and T16, before and after).

## Not covered

- Rachel's own Chrome, signed in. Gemini cuts (the AI route only gained the two talk words).
- Start still begins at the Intro row unless "Skip intro and talk" is on; that is the design, and T13 shows the skip
  starting at the first move.
- "Skip intro and talk" on a video with no talk still says nothing (T14); `hasTalk(moves)` in
  `src/features/moves/talk.ts` is there for the card to say so (panel, not this change).
