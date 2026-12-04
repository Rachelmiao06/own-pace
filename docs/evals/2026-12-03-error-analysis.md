# Error analysis with synthetic users, 2026-12-03

Issue #120. No product code was changed. Method from the evals course: dimensions → synthetic users → journeys →
traces → open coding of the **first** failure or friction in each trace → axial coding into failure modes → counts →
fix now or measure.

**In one line:** the machinery passed every journey it could start (speed, + copy, − skip, Skip intro and talk, Save
as preference and reopen, a two-video workout from My Week). **What people hit first is the cut and the card's place on
the screen:** an opening part nobody tagged as talk (6 of 32), the card covering the video in a 900 px window (6),
names that are pieces of the teacher's sentences (5), parts that hold several moves (4), and, for a planner, Schedule
hidden until Unrush is switched on (4).

## How it was run

- **Build:** `dist/` from `origin/main` at 51bef6b, loaded unpacked in Chrome for Testing 159, `--headless=new`,
  `--mute-audio`, signed out, a fresh profile. YouTube muted on every tab. Nothing reached the speakers; no visible
  window.
- **Walker:** `scripts/evals/walk.mjs` runs one journey from `scripts/evals/tuples.json` and writes
  `docs/evals/traces/<id>.json` (every step: action, expected, observed, ok, the card as a person could read it, the
  video's time, rate and pause, and the cut with its source) plus 144 screenshots in `docs/evals/traces/shots/`
  (900 px wide JPEG, 7 MB in all). Opt-in `[unrush]` debug lines (`localStorage unrush.debug`) are kept in each trace.
  Storage is cleared before every journey.
- **Clicks** are real CDP mouse events after scrolling the element into view. Where headless put something on top of
  the spot (the switch on 3 of 32 runs) the walker used `element.click()` and wrote a note.
- **Two shortcuts** stand in for waiting: Repeat jumps to 4 s before the move ends; My Week jumps to 6 s before the
  last part ends. Both are noted in the traces.
- **Gemini:** the key went into `chrome.storage` from the options page, never printed or written to a trace. 5 runs
  had it (T05, T11, T13, T14, T19). Gemini finished 3 cuts (T05, T14, T19; about $0.11 together by the extension's own
  estimate); on T11 and T13 it started but the quick cut (captions, chapters) was already at Ready, the journey moved
  on and closed the tab, so its answer was never seen (what those requests cost is not known).
- **Ads:** signed out, YouTube served a pre-roll on only 3 of 32 first opens (T03, T17, T27), so ads are thinly
  covered here; the separate QA in `docs/qa/2026-12-03-ready-after-ads.md` covers them.
- **Not verified:** in Rachel's own Chrome, signed in; touch; screen readers; how anything sounds.

## Dimensions

| Dimension | Values |
|---|---|
| Profile | first-timer · regular yoga follower · HIIT person who hates talk · non-English speaker · planner who builds a week |
| Intent | slow one move down · repeat a hard move · skip the talk · save a version and reuse it · build a weekly routine of several videos |
| Video type | yoga with chapters · yoga, talk, no chapters · HIIT with chapters · HIIT / stretch with no captions · pilates with English captions · dance · long (60 min+) · qigong / tai chi (Chinese, Cantonese, no speech) · German, Spanish, Hindi, Korean |
| Setup | Gemini key or not · window 1536 or 900 px · pre-roll ad or not (served by YouTube, not chosen) |

**Tuples.** The full grid is 5 × 5 × 9 × 4 = 900. Kept 32, so that every profile × intent pair the profile makes sense
for appears at least once, every video type at least twice, a key on 5 rows (the Gemini budget) and 900 px on 7.
**Dropped as impossible or out of scope:** a non-English speaker on an English-only video (the profile is defined by
the video's language); Shorts and live streams (not supported, measured in `docs/video-types/`); a planner with a key
(each scheduled video would be a paid cut; budget); two 60-minute videos in one workout (possible, but the walker
skips to the end anyway, so it adds nothing over T26–T30).

| # | Profile | Intent | Video type | Video | Key | Width |
|---|---|---|---|---|---|---|
| T01 | first-timer | slow | yoga, YouTube chapters | `vNyJuQuuMC8` Adriene 21 min | – | 1536 |
| T02 | first-timer | repeat | short stretch, talk | `Ef6LwAaB3_E` MadFit 7 min | – | 900 |
| T03 | first-timer | skip talk | yoga, talk, no chapters | `OMu6OKF5Z1k` Adriene 36 min | – | 1536 |
| T04 | first-timer | save | pilates, creator chapters | `inL-zRXWpkk` blogilates 16 min | – | 1536 |
| T05 | first-timer | slow | dance, music, no captions to cut | `Ge9qsOSafBg` Zumba 30 min | key | 1536 |
| T06 | first-timer | repeat | stretch, no talking, no captions | `DGjRXQ7FO4s` MadFit 16 min | – | 1536 |
| T07 | yoga regular | slow | yoga, talk, no chapters | `0h7taISrO7c` Kassandra 31 min | – | 1536 |
| T08 | yoga regular | repeat | stretch, creator chapters | `L_xrDAtykMI` Tom Merrick 15 min | – | 900 |
| T09 | yoga regular | save | yoga, coarse chapters | `hY_JKb4tQmM` Boho Beautiful 21 min | – | 1536 |
| T10 | yoga regular | skip talk | long yoga, auto chapters | `iUs9RVc7A2M` Kassandra 66 min | – | 1536 |
| T11 | yoga regular | save | pilates, English captions | `N2MRML-Dk2I` Move With Nicole 32 min | key | 1536 |
| T12 | yoga regular | slow | long yoga, creator chapters | `rVkXRhDsGTU` Travis Eliot 62 min | – | 900 |
| T13 | HIIT, hates talk | skip talk | HIIT, talk, coarse chapters | `L0Ji6oTAovo` MadFit 18 min | key | 1536 |
| T14 | HIIT, hates talk | skip talk | stretch, timer on screen, no captions | `48jIXvwXmeQ` Eleni Fit 20 min | key | 1536 |
| T15 | HIIT, hates talk | repeat | HIIT, fine auto chapters | `KzPj5l9R7Os` FitnessBlender 33 min | – | 1536 |
| T16 | HIIT, hates talk | save | HIIT, no captions, creator chapters | `ZKG3fSS3688` TIFF x DAN 15 min | – | 1536 |
| T17 | HIIT, hates talk | slow | HIIT abs, fine auto chapters | `AvWVYgzH_f4` Chloe Ting 11 min | – | 900 |
| T18 | HIIT, hates talk | skip talk | long strength, creator chapters | `laFWlJllfn8` DEYOFIT 61 min | – | 1536 |
| T19 | non-English | repeat | yoga, Hindi auto-captions | `z-fJTXyLxlc` Satvic 21 min | key | 1536 |
| T20 | non-English | slow | qigong, Chinese captions | `moYiLzcj89U` Baduanjin 12 min | – | 1536 |
| T21 | non-English | repeat | tai chi, no speech, auto chapters | `n0ovhBPs_iM` 13 min | – | 900 |
| T22 | non-English | skip talk | yoga, German auto-captions | `e01Lfv0CD6k` Mady Morrison 22 min | – | 1536 |
| T23 | non-English | save | yoga, Spanish auto-captions | `a376zRhSXXI` Xuan Lan 29 min | – | 1536 |
| T24 | non-English | slow | HIIT, Korean, creator chapters | `f3EiRou9p3o` Bigsis 20 min | – | 1536 |
| T25 | non-English | repeat | qigong, Cantonese | `DyWJdV-Hz88` Master Leung 6 min | – | 1536 |
| T26 | planner | week | two short stretches | `Ef6LwAaB3_E` + `Kvoq4luIYVc` | – | 1536 |
| T27 | planner | week | two HIIT with chapters | `AvWVYgzH_f4` + `KzPj5l9R7Os` | – | 900 |
| T28 | planner | week | dance + pilates | `LrTBgC0Dhsc` + `inL-zRXWpkk` | – | 1536 |
| T29 | planner | save | dance, English auto-captions | `LrTBgC0Dhsc` Get Fit With Rick 30 min | – | 1536 |
| T30 | planner | week | qigong + tai chi | `moYiLzcj89U` + `n0ovhBPs_iM` | – | 1536 |
| T31 | first-timer | skip talk | dance party, music, auto chapters | `1vRto-2MMZo` MadFit 15 min | – | 900 |
| T32 | yoga regular | repeat | pilates, auto chapters | `FQRoS0KsQBo` Lottie Murphy 33 min | – | 1536 |

## Journeys

Every journey starts the same way, then follows its intent. "Expect" is what she should see.

**Start (all but My Week)**
1. Open the video. Expect: the page loads (ads waited out, Skip pressed when shown); a small "Unrush off" pill in the
   player's top-right corner.
2. Click the switch. Expect: "Reading the video", then the move list within about 3 s (with a key and nothing else to
   cut from: Gemini, "about 15 s"); the card ends at Ready, video paused, "Ready · the video waits for Start".
3. Read the list. Expect: one row per move, named after the move; talk tagged Intro / Talk / Outro; no row much longer
   than the moves around it. (Judged by reading.)
4. At 900 px: expect the card to fit and leave the video visible.

**Slow one move down.** 5. Speed chip on the third row (first non-talk row from there), ← five times. Expect: chip
0.75×. 6. Start. Expect: plays from the first playing row, "Move 1 of N". 7. Click that row. Expect: it plays at
0.75×. 8. Click the next row (there is no Next button while a move plays). Expect: 1×.

**Repeat a hard move.** 5. + on the third row. Expect: a copy right under it, tagged Copy. 6. Start. 7. Click that row,
let it reach its end. Expect: it plays again from its start.

**Skip talk.** 5. Look for talk rows. Expect: Intro / Talk / Outro tags. 6. HIIT person: ⋯ → Skip intro and talk;
others: − on the first talk row. Expect: talk struck, still listed. 7. Start. Expect: starts at the first move that is
not talk.

**Save a version and reuse it.** 5. − on the third row, Save as preference. Expect: struck, saved. 6. Close the tab,
open the video again. Expect: Unrush on by itself, "Using your preference", Ready, the row still struck. 7. Start.

**Build a weekly routine** (two videos). 1. Open video 1; look for Schedule without switching on (judged). 2. Switch on
if needed, Schedule → Saturday. Expect: the card says "In My Week". 3. Same for video 2. 4. Open My Week. Expect:
Saturday holds both, both in the Library. 5. Tick both in play order, Create workout, schedule it on Sunday. Expect: one
workout on Sunday. 6. Start on YouTube. Expect: video 1 plays from its first move at once, "1 of 2". 7. Reach the end
of video 1. Expect: "Next video: <title>". 8. Wait 40 s, then click Next video. Expect: video 2 plays, "2 of 2".

## What the walker measured

- **Every edit worked where there were moves:** 7 of 7 speed changes read 0.75× on the chip and in `playbackRate`,
  and 1× on the next move; 6 of 6 copies played the move again from its start; 3 of 3 − skips and 2 of 2 "Skip intro
  and talk" (on videos with talk) struck the talk, and Start began at the first move after it; 6 of 6 saved versions
  reopened with Unrush on, "Using your preference", Ready and the skip kept; 4 of 4 workouts opened video 1 playing at
  once with "1 of 2" and, after one click, video 2 with "2 of 2".
- **Time to the list (or the no-moves message):** 0.76 to 1.3 s without a key (23 runs), 0.76 s with a key when there
  were captions or chapters (T11, T13). With a key and nothing else to cut from: 8.3 s (T19),
  16.7 s (T05), 19.5 s (T14).
- **No uncaught errors** from the extension in any run.
- **Seen once, not reproduced:** on an earlier pass of T27 (900 px), clicking the switch on `KzPj5l9R7Os` changed
  nothing for 20 s (card stayed the "Unrush" pill). The same click worked on the two re-runs. Worth watching for.

## Open coding: the first failure or friction in each trace

| # | First failure or friction (step) | Mode |
|---|---|---|
| T01 | Row 2 is "Step the feet hip width apart"; more sentence pieces follow ("Take both hands", "Bring the blanket") on a chapters video (chapters cut again by the captions) (3) | A |
| T02 | At 900 px the open card covers the right 40% of the video (card from x 524 to 884 of 900) (2) | D |
| T03 | Rows 3–5: "Bring the hands together", "Bring the legs one foot", "Take the fingertips out" (3) | A |
| T04 | "Triangle, other side" is 3:44 (median row 0:58); the creator's 4 chapters were rejected and the captions left one part for several moves (3) | C |
| T05 | With a key, 16.7 s at Reading before any row; the card says "about 15 s" (2) | G |
| T06 | No moves: "This video has no captions or chapters…" (no key) (2) | E |
| T07 | Row 1 "Flow", 0:20 at 0:00, no Intro tag: the opening has no name and is not marked talk (3) | B |
| T08 | At 900 px the card covers the video (2) | D |
| T09 | Row 1 "Bumper" (0:19, the channel's logo clip) counts as a move, so "Class Intro" after it is tagged Talk, not Intro (3) | B |
| T10 | Row 4 "Interlace your fingers above your head", later "Release right leg straightens out" (3) | A |
| T11 | Row 1 "Flow", 0:21, no Intro tag (3) | B |
| T12 | At 900 px the card covers the video (2) | D |
| T13 | ok: Welcome tagged Intro, Skip intro and talk struck it, Start at Jumping jacks | ok |
| T14 | With a key, 19.5 s at Reading before any row ("about 15 s") (2) | G |
| T15 | Row 1 "Workout Structure", 1:39 of explanation, not tagged (3) | B |
| T16 | Row 1 "Killer HIIT CARDIO Workout" (the title card, 0:20) counts as a move (3) | B |
| T17 | At 900 px the card covers the video, including the teacher's plank (2) | D |
| T18 | Row 2 "Warm-Up" is 3:40 and the last "Cool Down" 4:27 (median 0:50): several moves each (3) | C |
| T19 | ok: Gemini, Hindi, 31 named parts, Intro and Outro tagged, copy played | ok |
| T20 | Row 1 "开始" ("Start"), 0:19 at 0:00, not tagged (3) | B |
| T21 | At 900 px the card covers the video (2) | D |
| T22 | "Willkommen" (Intro) is 3:07 and "Schmetterling" 5:11 (median 0:39); skipping the intro likely skips the warm-up too (3) | C |
| T23 | "Plancha" is 5:31 (median 0:54) (3) | C |
| T24 | ok: the creator's 25 chapters, INTRO tagged | ok |
| T25 | No moves: "This video's captions don't name the moves…" (Cantonese, no key) (2) | E |
| T26 | Schedule is not on the off pill; the planner must switch Unrush on (it cuts the video and stops at Ready) to put it on a day (2) | F |
| T27 | Same (2) | F |
| T28 | Same (2) | F |
| T29 | Row 1 "Marches on your right foot there"; later "Take it from the top there's", "Smh it" (3) | A |
| T30 | Same as T26 (2) | F |
| T31 | At 900 px the card covers the video (5 song-long parts of 2–4 min come next) (2) | D |
| T32 | Row 2 "Come to a seated position"; later "Reach ourselves into some way bleep" (3) | A |

**Re-tagging.** All 32 were tagged twice. Changes on the second pass: T05 was first coded C (a 7-minute "warm up");
it went to G because the 16.7 s wait comes earlier in the journey (step 2) than the list (step 3). T22 sat between
"talk swallows the warm-up" and C; it went to C, and C became "a part much longer than its neighbours, whatever its
tag". B was narrowed to "the first row is not a named move and is not tagged Intro". Nothing moved on a third read.

## Failure modes

| Mode | Name | Count | Traces | Fix now or measure |
|---|---|---|---|---|
| B | Opening part not tagged talk | 6 | T07 T09 T11 T15 T16 T20 | **Fix now** for the caption route (placeholder name at 0:00); measure the chapter titles |
| D | Card covers video at 900 px | 6 | T02 T08 T12 T17 T21 T31 | **Fix now** |
| A | Sentence pieces as move names | 5 | T01 T03 T10 T29 T32 | Measure |
| C | One part holds several moves | 4 | T04 T18 T22 T23 | Measure |
| F | Schedule hidden behind the switch | 4 | T26 T27 T28 T30 | **Fix now** (small; Rachel decides the place) |
| E | No cut without a key | 2 | T06 T25 | Measure (known limit; the message is right) |
| G | Key wait longer than promised | 2 | T05 T14 | Measure |
| – | ok | 3 | T13 T19 T24 | – |

By profile: the planner meets F every time; 900 px meets D every time, so on a small laptop D hides everything after
it. By intent the edits never failed; every first failure is the cut, the card's place or the way in.

**Seen after the first failure** (not counted, for the record): A, B and C also show up later in many traces whose
first friction was something else (for example T02 "Flip it over", T05 "Dance move 2 / 3 / 6", T31 song-long parts
behind D). In all
four workouts video 2 did not open by itself: after video 1's last move the card says "Done · Next video: <title> →" and
waits (40 s watched); one click opens it. "Skip intro and talk" on a video with no talk (T14) changes nothing and says
nothing. Row names longer than about 14 characters end in "…" in the list at both widths ("BICYCLE CRU…", "Bring the hand…").

## Fix now: minimal repros

**B. Opening part not tagged talk (caption route).**
Repro: no key, open `0h7taISrO7c`, switch on. Row 1 is "Flow", 0:00–0:20, no Intro tag. Same on `N2MRML-Dk2I`
("Flow", 0:21) and, in Chinese, `moYiLzcj89U` ("开始", 0:19). Expect: an unnamed part at 0:00 before the first named
move is the opening and tagged Intro (so "Skip intro and talk" catches it).
Likely at fault: `src/features/moves/heuristic.ts` (the opening ends "at the first line that guides a move"; a first
part with only a plain name like "Flow" is left a move) and `markIntroOutro` in `src/features/moves/talk.ts`, which only
looks at talk words in the name. The chapter cases ("Bumper" `hY_JKb4tQmM`, "Workout Structure" `KzPj5l9R7Os`, the
title card "Killer HIIT CARDIO Workout" `ZKG3fSS3688`) go through `kindFromChapterTitle`; they need a rule that is
not just words (first chapter, under a minute, names no move), so they belong to the rubric below.

**D. Card covers the video at 900 px.**
Repro: window 900 × 760 px, open `AvWVYgzH_f4`, switch on. The card spans x 524–884 over the player
(`docs/evals/traces/shots/T17-04.jpg`: the teacher's plank is half under it). At 1536 px it sits beside the video, over
the recommendations (`shots/T03-02.jpg`). Expect: the video stays visible while a move plays (for example the card
folds to its header or moves under the player when the page is narrower than player + card). Folding by clicking the
header works today, but nothing suggests it.
Likely at fault: the card's placement in `src/features/panel/panel-v2.ts` / `panel-v2.css`.

**F. Schedule hidden behind the switch.**
Repro: open any video with Unrush off. The pill holds only the switch; the toolbar popup offers "Save to Library" but
not Schedule. To put the video on a day the planner switches Unrush on, which cuts it and stops it at Ready, then
Schedule → day. Expect: Schedule one click from an unswitched video.
Likely at fault: the off pill in `src/features/panel/panel-v2.ts`, or the popup (`src/pages/popup/popup.ts`, next to
"Save to Library").

## Measure: rubrics

Each rubric is pass/fail per video; run it on the traces in `docs/evals/traces/` (the cut is in the "Read the cut"
step) or on a new sample.

**A. Move names.** Pass when all hold:
1. At least 80% of move rows (talk rows aside) name a pose or exercise (a noun like "Downward dog", "Jumping jacks"),
   not an instruction ("Take both hands", "Come up").
2. No row name is cut off mid-phrase or carries filler ("there's", "bleep", "Smh it").
3. No more than one row in five is a generic word ("Flow", "Dance move 3", "Rest" excepted when it is a rest).
A first read (not scored row by row) says T01 T03 T07 T10 T11 T29 T32 fail; the creator-chapter and Gemini cuts
mostly pass, except T05's "Dance move 2, 3, 6, 7, 8".

**C. One part per move.** Pass when all hold:
1. No move row is longer than 2.5 × the median row, unless its name is a single long hold (savasana, a yin pose,
   "Cool down" in a video whose creator chapters are one per move).
2. No talk row is longer than 90 s (a longer one likely holds a warm-up).
3. A spot check of the longest row shows one exercise (one side counts as one).
Today: criterion 1 fails on T04 (3:44 vs median 0:58), T05 (6:59 vs 0:43), T18 (Warm-Up 3:40 vs 0:50), T22 (5:11 vs
0:39), T23 (5:31 vs 0:54), T29 (4:46 vs 0:59); criterion 2 on T10 (Intro 2:38), T12 (Closing 3:45), T22 (3:07), T23
(1:58); criterion 3 on T31 (one row per song).

**B (chapter route). Opening tagged.** Pass when: (1) every row before the first named move is tagged Intro;
(2) a first row under 60 s whose title names no move (channel bumper, title card, "Workout Structure") is tagged Intro;
(3) nothing after the first move is tagged Intro.

**E. No cut without a key.** Pass when: (1) the message names what the video lacks (it does today); (2) it offers a
one-click way to add a key (today it says "click the Unrush icon in Chrome's toolbar, then Settings"); (3) the share of
sampled videos that end here is tracked (2 of 32 here, 20 of 72 in `docs/video-types/`).

**G. Key wait.** Pass when: (1) the time from switch-on to the first row is at or under what the card promises
("about 15 s") on 9 of 10 videos; (2) the video keeps playing while it waits; (3) a video with a quick cut shows it at
once and Gemini's cut arrives without undoing an edit. Today 2 of 3 Gemini-only waits were over 15 s (16.7, 19.5 s);
(3) was not tested here (T11 and T13 edited before Gemini answered and left the page).

## Product bugs and frictions for Rachel (not fixed here)

1. B: unnamed opening part not tagged Intro (caption route). Repro above. Fixed in issue 125, both routes; before and
   after in `2026-12-03-mode-b-rerun.md`.
2. D: card over the video in a 900 px window. Repro above.
3. F: no Schedule while Unrush is off. Repro above.
4. Not counted, decide whether it is wanted: in a workout, video 2 waits for a click on "Next video" after video 1
   ends (T26–T30).
5. Not counted: once, a switch click did nothing for 20 s (T27, earlier pass, not reproduced).

## Re-run after the D and F fixes (issue 124)

Same walker, headless and muted, on the 900 px traces and the planner traces. Two measured steps were added to the
walker so both builds are judged the same way: at 900 px, after Start, how much of the player the card covers while a
move plays (pass under 8%); for a planner, whether the toolbar popup (opened with `chrome.action.openPopup()`) has
Schedule, and if so the video is scheduled from there with Unrush still off. Two stale walker selectors were updated
for My Week since issue 118 ("Schedule workout" in Create workout, the day card's play button).

| Trace | Before (main 45257c7) | After |
|---|---|---|
| T02 T08 T12 T17 T21 T31 (900 px) | card covers 38.7% of the player while a move plays (6 of 6 fail) | folded header covers 5.2% (6 of 6 pass) |
| T26 T27 T28 T30 (planner) | popup: Switch, Save to Library, Open My Week; no Schedule (4 of 4 fail) | popup has Schedule; Saturday picked with Unrush off, "Scheduled for Sat, Dec 5" (4 of 4 pass); the rest of the workout journey passes |

Left as before: T31's first friction is now "no talk rows" (a dance video whose first-timer journey looks for talk to
skip; mode B/C territory, not D). In the after runs YouTube's own player showed "Something went wrong" after a seek on
three repeat journeys and one workout (T02 T08 T21 T26), signed out and headless; each passed on a re-run, and the
same error appears without any card over the player, so it is counted as YouTube, not the fix.

## Run it again

```bash
npm run build
scripts/evals/start.sh "$TMPDIR/evals"          # headless, muted Chrome for Testing on CDP port 9371
EXT_ID=<id> node scripts/evals/run-all.mjs     # all tuples; key rows are skipped when their trace exists
node scripts/evals/summarize.mjs T05 T14       # read traces as plain lines
```

`EXT_ID` is the unpacked extension's id (in the profile's `Default/Secure Preferences`, under `extensions.settings`,
the entry whose path is `<workdir>/ext`). A key row reads `GEMINI_API_KEY` from `/Users/mac/dev/own-pace/.env.local`
(`KEY_FILE` to change it) and costs a real Gemini cut; set `FORCE_KEY=1` only on purpose.
