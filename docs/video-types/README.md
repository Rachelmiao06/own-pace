# Video types: what kinds of follow-along videos there are, how each is cut today, and what to adapt

Issue #60. Measured on 2026-12-03. No product code changed. The sample list with every measured signal is
[`samples.json`](samples.json); the scripts are in `scripts/experiments/video-types/` (see "Run it again" at the end).

## The short answer

- **72 public videos, 15 types, 54 creators.** Each type has 4 to 8 samples (two types repeat a creator; see "Gaps").
- **The cut without a key gives a usable list on 40 of the 72 (one of them named after song lyrics), a list that is
  far too coarse on 12, and nothing at all on 20.** It works when the creator typed one chapter per move, or when a teacher talks in English and names the poses.
  It gives nothing on videos with no speech, captions that are not in English, walking classes that name no known
  moves, Shorts and live streams.
- **The Gemini cut was run on 16 videos across 14 types** (it is not asked on the 15th type by the product's own rule).
  It made a usable cut on 15 of them, including every no-speech kind and a Spanish class, where the no-key cut has
  nothing. On the 12 hand-checked videos where it ran, it found 64% of the real starts within 10 seconds, against 33%
  for the no-key cut on the same videos (the no-key cut has nothing on four of them). Its names were right far more
  often: 73% against 47% of parts (35 of 35 on the strength class, against 13 of 30).
- **Things break by type, not at random.** Gemini starts interval exercises at "go", 15 to 18 s after the announcement.
  One "busy" answer from Google on a single 5-minute piece sinks the whole cut. Free-tier limits stop videos over about
  45 minutes. YouTube's automatic chapters on a music video can be named after the song lyrics.
- **The five changes that would help the most videos** are at the end. Four of the five are small.

**Model note.** The product uses `gemini-3.1-flash-lite`. On 2026-12-03 Google answered "high demand" (503) to every
request for that model, even a two-word text question, from about 09:30 to 10:00 (New York time). So every Gemini run here used the product's
own Gemini cut code (`src/features/moves/gemini-cut.ts`, unchanged) with one thing swapped: the model name, set to
`gemini-3.5-flash-lite`. The earlier experiment measured the two as nearly equal (92% against 93% of cut points found;
`docs/experiments/segmentation.md`). Prices below are for 3.5-flash-lite, about a quarter dearer than 3.1.

## How to read this

- **Found** = real starts of a move with a cut within 10 seconds (a cut inside the rest just before a start counts).
  **Within 3 s** = the same at 3 seconds. **Names** = the method's parts whose name shares a word with the real move's
  name at that time. That last test is strict; a person would accept more.
- **Real starts** come from hand labels (14 videos: 7 from the earlier QA run and experiment, 7 made for this
  catalogue from YouTube's preview thumbnails and the captions; see `scripts/experiments/video-types/truth/`), or from
  the creator's own chapters where they are one per move (6 videos).
- **No-key cut** = exactly what the extension does without a key (chapters, cut again with the captions, or the caption
  guess), run offline on the same data the extension reads. **Gemini cut** = the product's own code, run from Node.
- **Verdict**: *works* (good without a key), *works with AI key* (needs the Gemini cut), *poor* (neither cut is good
  enough yet), *not supported* (the product should say so instead of cutting).
- **Size of an adaptation**: small = a rule or a setting, a day or less; medium = a new step in the cut, a few days;
  large = a new way of working, a week or more. **AI** = needs the Gemini cut (or the server planned in
  `docs/experiments/segmentation.md`).

## What decides how a video can be cut

These are the dimensions behind the types, in plain words. The types further down combine them.

| Dimension | Values seen | Why it matters for cutting |
|---|---|---|
| Who guides | talks throughout; talks now and then; voice over music; no speech | Speech is the only thing the no-key cut can read besides chapters. |
| Sound | mostly voice; voice over music; music with a few words; music or silence | Music-only captions are "[Music]" or song lyrics, which the cut must ignore. |
| On-screen help | move names; countdown timer; NEXT preview; rep counter; nothing | Readable only by looking at the picture (the Gemini cut or thumbnails), never by the no-key cut. |
| Structure from the creator | chapters one per move; coarse chapters; YouTube's automatic chapters; description timestamps; none | Fine chapters are already the answer. Coarse ones must be cut again or not trusted. |
| Kind of exercise | yoga, stretching, HIIT, strength, dance, pilates/barre, walking, tai chi | Changes what a "part" is: a pose, an interval, a set, a song or a combo. |
| Length | under 1 min, under 10, 10-30, 30-60, over 60 min | More pieces for the AI cut; free-tier limits; very long streams are not one class. |
| Language | English written captions; English auto-captions only; not English | The no-key cut only knows English move words. |
| Special cases | Shorts; live now; live replays; several cameras; several people; mid-roll ads | Some cannot be paused per move at all; some only need care. |

What was found in the 72 samples, from the extension's own readers (`signals` in `samples.json`):
- 23 had no captions or almost no speech (under 15 words a minute); 4 had captions that were not English, and one
  more (Japanese) had the creator's own English captions.
- 18 had chapters typed by the creator, 25 had only YouTube's automatic chapters, 29 had none. None had description
  timestamps that the extension accepted where YouTube gave no chapters (one had 17 timestamp lines it rejected).
- From the thumbnails (70 videos had some): 26 show move names on screen at least some of the time, 35 a timer, 22 a
  NEXT preview or get-ready card, 3 a rep or set counter; 30 show none of these (2 of them Shorts too dark to judge).
- **Most "no talking" videos are not silent on screen.** Of the 19 samples (not Shorts) with almost no speech whose
  thumbnails could be judged, 14 show names, a countdown or both. Only 5 show nothing: three from one yoga creator and
  two dance-to-music videos. No other creator of that kind turned up in about 15 searches.
- **YouTube's automatic chapters often copy the names shown on screen.** On at least 5 samples (`af7kn8gkafs`,
  `WhT__4nwOj8` and `n0ovhBPs_iM` with no speech; `AvWVYgzH_f4` and `GY1JhB9BEkk` with some) the automatic chapter
  titles are the on-screen move names ("SEATED SIDE STRETCH", "BICYCLE CRUNCH"). That is a free source of names
  for silent videos. On a music video they can also be nonsense (`-26AWTqKD0c`: "Overcoming internal chaos", from the
  song lyrics).
- None of the 72 was age-restricted, embedding-off or a premiere that had not started; no sample of those was found, so
  they are not measured (see "Gaps").

## The types

Each section: what it is, examples, what the product does today with both cuts, what was measured, the verdict, and
the adaptation recommended.

### 1. Teacher talks you through, no chapters
The classic talky class: the teacher names every pose, nothing on screen, no chapters.
Examples: [Yoga With Adriene, 36 min](https://www.youtube.com/watch?v=OMu6OKF5Z1k), [Yoga with Kassandra, 32 min](https://www.youtube.com/watch?v=0h7taISrO7c), [Jess Yoga, 30 min](https://www.youtube.com/watch?v=YGkFlq-g_4Y), [Cat Meffan, 33 min](https://www.youtube.com/watch?v=EFw7wOqLJO0), [MadFit stretch, 7 min](https://www.youtube.com/watch?v=Ef6LwAaB3_E), [Lucy Wyndham-Read, 9 min](https://www.youtube.com/watch?v=d5JBx_sKxdg).

- **No-key cut:** a list on all 6, one part per 37 to 70 s. Measured: 33 of 53 starts on the Adriene class, 10 of 15 on
  the short stretch, 9 of 17 on Lucy Wyndham-Read. Typical miss about 1 s. Names are the weak part: 28 of 41, 6 of 11
  and 1 of 10. Where no known pose is said, the name is the teacher's sentence ("Bring the legs one foot", "Knee left").
- **Gemini cut** (2 run): 10 of 15 on the short stretch with better names (9 of 11); 10 of 17 on Lucy Wyndham-Read
  (names 3 of 15). 6 to 13 s, 1.3 to 1.7 cents. The earlier QA run had Gemini on the Adriene class: 31 of 53.
- **How it fails:** a teacher who talks without pause and uses her own move names ("Running ab toner") defeats both
  cuts; she also shows a NEXT inset and a big countdown, which neither cut reads well.
- **Verdict: works**, names *works with AI key*.
- **Adapt:** nothing urgent. For the "own names" teacher, read the on-screen name with the AI (medium, AI).

### 2. Creator chapters, one per move
The creator typed a chapter for every move. Talky or not, the chapters are the answer.
Examples: [Tom Merrick, 15 min](https://www.youtube.com/watch?v=L_xrDAtykMI), [blogilates arms, 17 min](https://www.youtube.com/watch?v=Y346900i9qE), [Sunny Health & Fitness, 18 min](https://www.youtube.com/watch?v=dcKwz_C8pkg), [FitnessBlender, 34 min](https://www.youtube.com/watch?v=KzPj5l9R7Os) (YouTube's automatic chapters, also fine).
Ten more samples under other types have chapters this fine, for example Move With Mike, TIFF x DAN, DEYOFIT (62 min,
64 chapters), Bigsis (Korean) and Walk at Home (39 chapters).

- **No-key cut:** exact (18 of 18, 11 of 11, 19 of 19, 16 of 16, 30 of 30, 63 of 63, 24 of 24). Names are the creator's.
- **Gemini cut:** not asked (product rule: chapters about one per move are kept).
- **Without the chapters** the same videos would be much worse: captions alone found 14 of 18 (Tom Merrick), 6 of 19
  (Sunny), and nothing on blogilates, Move With Mike, TIFF x DAN, DEYOFIT and Bigsis.
- **Verdict: works.**
- **Adapt:** none. Keep trusting fine chapters.

### 3. Teacher talks, chapters are coarse
Chapters exist but hold several moves ("Sequence 1", a pose with both sides), often YouTube's automatic ones.
Examples: [Boho Beautiful, 21 min](https://www.youtube.com/watch?v=hY_JKb4tQmM), [Yoga With Adriene beginners, 22 min](https://www.youtube.com/watch?v=vNyJuQuuMC8), [Devi Daly yin, 21 min](https://www.youtube.com/watch?v=Lbq2yEoI0pc), [Tom Merrick sleep routine, 20 min](https://www.youtube.com/watch?v=zRPNh_QCIgo).

- **No-key cut:** chapters cut again with the captions. On the Adriene class 24 parts for 18 real ones, 15 of 17 found
  (median 2 s). On Tom Merrick's routine the captions found nothing to split, so 8 parts of about 2.5 minutes stay.
- **Gemini cut** (Adriene): 19 parts, 15 of 17 found, names 16 of 19, 27 s, 3.9 cents.
- **How it fails:** the no-key cut over-splits instructions inside one pose, or leaves 2 to 5 minute chapters whole.
- **Verdict: works**; *works with AI key* for the coarse ones the captions cannot split.
- **Adapt:** none needed beyond the chapter check in "Top five" (#4).

### 4. No speech, move names on screen
Music or silence; each move's name is written on screen, usually with a countdown.
Examples: [Marie Steffen, 20 min](https://www.youtube.com/watch?v=-26AWTqKD0c), [Move With Mike, 20 min](https://www.youtube.com/watch?v=vqD4rgKDMDc), [Yoga Song - Hayeon, 19 min](https://www.youtube.com/watch?v=af7kn8gkafs), [Leah Sugerman, 11 min](https://www.youtube.com/watch?v=Wvg3xZjjxvA), [Melanie Kristina, 14 min](https://www.youtube.com/watch?v=c9AmB3GmbpI), [Devi Daly silent yin, 32 min](https://www.youtube.com/watch?v=WhT__4nwOj8), [Pamela Reif, 20 min](https://www.youtube.com/watch?v=UBMk30rjy0o), [Tai chi 24 forms, 14 min](https://www.youtube.com/watch?v=n0ovhBPs_iM).

- **No-key cut:** depends entirely on chapters. Good on 3 (creator chapters, or automatic chapters that copied the
  on-screen names). Too coarse on 3 (3 to 5 parts). Nothing on 1. **Wrong on 1:** on Marie Steffen the automatic chapters
  are named after song lyrics and cut 3 of 21 moves.
- **Gemini cut** (Marie Steffen): 19 parts, 18 of 21 found, names 15 of 19 (reads the on-screen titles), 10 s,
  3.7 cents. Its cuts land about 5 s into each 10-second changeover, so none count as "within 3 s" of the middle.
- **Verdict: works with AI key.** Without a key: works only when chapters are fine.
- **Adapt:** do not trust automatic chapters on a music-only video unless their titles name exercises (small, no AI);
  read on-screen names from the thumbnails or the video (medium, AI; the Gemini cut already does it).

### 5. No speech, only a timer on screen
A countdown ring or number and maybe a get-ready card, but no names.
Examples: [TIFF x DAN HIIT, 16 min](https://www.youtube.com/watch?v=ZKG3fSS3688), [Heather Robertson, 32 min](https://www.youtube.com/watch?v=y9r1DMcKWIw), [MadFit relax stretch, 17 min](https://www.youtube.com/watch?v=DGjRXQ7FO4s), [Eleni Fit stretch, 20 min](https://www.youtube.com/watch?v=48jIXvwXmeQ), [Breathe and Flow, 11 min](https://www.youtube.com/watch?v=S6WJGicJcRo), [Yin Yoga with Katie, 39 min](https://www.youtube.com/watch?v=RxaTXn3PiBI).

- **No-key cut:** nothing on 3, exact on 1 (31 creator chapters), coarse on 2 (5 chapters with one of 15 minutes; yin
  chapters of 5 minutes, which may be right for yin).
- **Gemini cut** (MadFit stretch): 23 parts, 21 of 28 found and **all 21 within 3 s**, names 16 of 23, 31 s, 3.1 cents.
  It missed the second side of both lunges and the two 15-second twists. Some names count as wrong only because the
  test is strict ("Side stretch" for "Seated side bend").
- **Verdict: works with AI key.**
- **Adapt:** the timer restart is the most exact cut signal there is; use it as the cut point (in the AI prompt now, and
  in a thumbnail reader later: large, unproven without AI).

### 6. No speech, nothing on screen
Only the person moving. The hardest kind; rarer than expected.
Examples: [Yoga with Kassandra, 27 min](https://www.youtube.com/watch?v=r3MuTVcPElU), [Kassandra vinyasa, 29 min](https://www.youtube.com/watch?v=ah06oHy_wq0), [Kassandra 45 min](https://www.youtube.com/watch?v=6uuZSXxXtzY), [MadFit dance party, 16 min](https://www.youtube.com/watch?v=1vRto-2MMZo).

- **No-key cut:** nothing on the 3 yoga videos; 5 automatic chapters of about 3 minutes on the dance party (likely one
  per song; not checked).
- **Gemini cut** (Kassandra 27 min): 38 parts, 31 of 43 found, 9 within 3 s (the truth itself is only exact to 10 s),
  names 21 of 38, 29 s, 5.1 cents.
- **Verdict: works with AI key.**
- **Adapt:** none beyond the AI cut. Without a key, say plainly that this kind needs the AI cut.

### 7. Interval workout, trainer talks over music
HIIT or circuits: fixed work and rest times, a countdown, a trainer who calls the next exercise.
Examples: [MadFit HIIT, 18 min](https://www.youtube.com/watch?v=L0Ji6oTAovo), [Chloe Ting abs, 11 min](https://www.youtube.com/watch?v=AvWVYgzH_f4), [growingannanas, 20 min](https://www.youtube.com/watch?v=hLVh5IBsCxk), [Heather Robertson, 31 min](https://www.youtube.com/watch?v=Emu7uB59E2g).

- **No-key cut:** good where the automatic chapters are fine or the captions split them (MadFit: 21 of 26, median 1 s).
  Too coarse on 2 (3 chapters, one 14 minutes long; 14 chapters of about 2 minutes).
- **Gemini cut** (MadFit): 25 parts, names 21 of 25, but only 9 of 26 starts within 10 s: every exercise starts at
  "go", 15 to 18 s after the trainer announces it, because the get-ready break is folded into the part before.
- **Verdict: works**; the Gemini cut is *works with AI key* once the break goes to the right side.
- **Adapt:** in interval videos the get-ready break belongs to the next exercise (small, AI; the open question in
  `docs/DECISIONS.md`, a one-line change in `tidyParts`).

### 8. Strength: sets and reps
Dumbbell or bodyweight strength: exercises in sets ("set 2 of 3", "8 to 12 reps"), supersets, rest cards.
Examples: [Sydney Cummings, 33 min](https://www.youtube.com/watch?v=mDq_qMrWRZI), [Caroline Girvan, 24 min](https://www.youtube.com/watch?v=l9_SoClAO5g), [Juice & Toya, 36 min](https://www.youtube.com/watch?v=GY1JhB9BEkk), [HASfit, 40 min](https://www.youtube.com/watch?v=RPi9aJGuRDM).

- **No-key cut:** a list on 3 (chapters cut again), nothing on Caroline Girvan (almost no speech). On HASfit (4
  supersets, each exercise twice) 21 of 32 found, names 13 of 30, many of them sentences ("Probably want a heavier",
  "Sometimes feel the the urge").
- **Gemini cut** (HASfit): 35 parts, 27 of 32 found, 21 within 3 s, **names 35 of 35** ("Arm Pullover + Alternating
  Knee Raise"), 15 s, 7.1 cents. It marked two "here is the next exercise" explanations as talk; skipping talk by
  default would then hide the demonstration.
- **Verdict: works with AI key.** The list shape is wrong for both: "Reverse lunge, right" appears four times with no
  hint that these are sets.
- **Adapt:** show sets, not a flat list: one exercise with "set 1 of 2", and the explanation kept as part of the set
  (medium, AI for naming; the grouping itself is a rule).

### 9. Dance and choreography
Dance cardio by song, Zumba-style step classes, and dance tutorials that teach a routine in parts.
Examples: [Get Fit With Rick Zumba, 31 min](https://www.youtube.com/watch?v=LrTBgC0Dhsc), [TaNa Zumba, 31 min](https://www.youtube.com/watch?v=Ge9qsOSafBg), [Sing Sing tutorial, 14 min](https://www.youtube.com/watch?v=f3GWRnVDIdA), [MihranTV kids routine, 18 min](https://www.youtube.com/watch?v=h3DSYn2jIKE). Also [MadFit dance party](https://www.youtube.com/watch?v=1vRto-2MMZo) and [Fitness Marshall live](https://www.youtube.com/watch?v=jR_yGxrNHq0).

- **No-key cut:** nothing on 2 (music-only; counts and step words the cut does not know), a caption list on Rick with
  sentence names (6 of 27 right; 22 of 37 starts found), and the tutorial's own "Part 1 Explanation / Part 1 Practice"
  chapters.
- **Gemini cut** (Rick): 36 parts, 21 of 37 found, names 27 of 36 ("Knee taps", "First combo", "Combo one and two"),
  27 s, 5.6 cents. The hand labels count every "from the top" run-through; Gemini cut some runs differently.
- **Verdict: poor.** A move list is the wrong shape: learners need "learn the step, then run the combo", and dance
  parties need one part per song.
- **Adapt:** a dance mode with sections (teach / practise / from the top) and one part per song for dance cardio
  (large, AI). Short term: per-song parts from automatic chapters are already right for dance parties.

### 10. Pilates and barre
Mat pilates and barre: many small variations of one exercise, counted reps, a teacher who talks throughout.
Examples: [Move With Nicole, 32 min](https://www.youtube.com/watch?v=N2MRML-Dk2I), [Lottie Murphy, 34 min](https://www.youtube.com/watch?v=FQRoS0KsQBo), [blogilates, 16 min](https://www.youtube.com/watch?v=inL-zRXWpkk), [PS Fit barre, 33 min](https://www.youtube.com/watch?v=sAapLQCASOE), [Eleni Fit pilates HIIT, 35 min](https://www.youtube.com/watch?v=ZFYIsSB8VOA).

- **No-key cut:** a list on 4; useless on Eleni Fit (3 creator chapters, one 28 minutes long). On Move With Nicole
  32 parts, 29 of 60 hand-labelled starts (the labels split every "now add a pulse" variation: 62 parts in 32 min).
- **Gemini cut** (Nicole): 31 parts, 28 of 60 found, names 24 of 31, 28 s, 5.9 cents.
- **How it fails:** both cuts group variations into one part. That may be what a user wants; it halves the score.
- **Verdict: works** (at the level of "exercise", not "variation").
- **Adapt:** decide whether a variation is its own move (a product decision, no code). Distrust very coarse chapters
  (small, no AI).

### 11. Walking and steady cardio
Walk-at-home and step classes: walking never stops, steps change every 30 to 90 s, often to music.
Examples: [Walk at Home 2 mile sweat, 32 min](https://www.youtube.com/watch?v=RP0Q8geTcJc), [Walk at Home 2 mile, 31 min](https://www.youtube.com/watch?v=p2ggHwtb-Zg), [growwithjo, 31 min](https://www.youtube.com/watch?v=ZHB09YP2fMc), [Get Fit With Rick, 33 min](https://www.youtube.com/watch?v=oBNTQGRCuRw).

- **No-key cut:** good on 2 (39 automatic chapters of 49 s; 14 cut again to 29), nothing on 1, coarse on 1.
- **Gemini cut** (Walk at Home group class): 44 parts, 39 of 65 found, names 32 of 44, 29 s, 5.7 cents. The labeller
  marked 17 of 66 starts unsure: the steps blend.
- **Verdict: works with AI key**, but pausing after every step change may not be what a walker wants.
- **Adapt:** offer "pause by section" (warm-up, mile 1, mile 2, cool-down) instead of by step (medium, a product decision
  first).

### 12. Long class, over 60 minutes
60 to 90 minute studio classes and long workouts.
Examples: [Kassandra 1 hour vinyasa, 67 min](https://www.youtube.com/watch?v=iUs9RVc7A2M), [Travis Eliot power yoga, 62 min](https://www.youtube.com/watch?v=rVkXRhDsGTU), [Kassandra 90 min yin, 92 min](https://www.youtube.com/watch?v=7saBbAqsoOM), [DEYOFIT 1 hour, 62 min](https://www.youtube.com/watch?v=laFWlJllfn8).

- **No-key cut:** works like the shorter talky classes (83, 71 and 29 parts; 64 exact chapters on DEYOFIT).
- **Gemini cut** (Kassandra 67 min): 83 parts in 14 pieces, 19 requests (6 were "busy" answers tried again), 25 s,
  12.5 cents. Not hand-checked.
- **How it fails:** the free tier allows 250,000 input tokens a minute; one 5-minute piece is about 28,000, so a class
  over about 45 minutes sent all at once hits that limit (seen once, on a 64-minute live replay; the product's retry
  after 4 s happened to succeed). Some cuts sit exactly on a 5-minute join ("5:00 Supine twist" on both long classes),
  which may or may not be a real change.
- **Verdict: works**; *works with AI key* with care.
- **Adapt:** send pieces in waves (at most about 8 at once) and wait as long as Google asks before a retry (small, AI).
  Overlap pieces by a few seconds so joins do not make false cuts (small, AI).

### 13. Not in English
Classes taught in another language, usually with auto-captions only in that language.
Examples: [Mady Morrison (German), 23 min](https://www.youtube.com/watch?v=e01Lfv0CD6k), [Xuan Lan (Spanish), 30 min](https://www.youtube.com/watch?v=a376zRhSXXI), [B-Flow (Japanese), 17 min](https://www.youtube.com/watch?v=3TtGXFdqihU), [Satvic Yoga (Hindi), 21 min](https://www.youtube.com/watch?v=z-fJTXyLxlc), [Bigsis (Korean), 20 min](https://www.youtube.com/watch?v=f3EiRou9p3o).

- **No-key cut:** nothing on German, Spanish and Hindi ("could not read this video"). Works on Japanese only because
  the creator added written English captions, and on Korean only because of bilingual chapters.
- **Gemini cut** (Spanish): failed on the first try (one piece got three "busy" answers), then 38 parts, 27 of 39
  found, names in English (25 of 38), 39 s, 5.5 cents.
- **Verdict: works with AI key.** Without a key: works only with chapters or English captions.
- **Adapt:** ask YouTube for the English caption track when it exists, then for a machine-translated one (YouTube's
  caption files accept a target language; not tested here) and run the same cut on it (medium, no AI). Tell the AI to
  name moves in the viewer's language (small, AI).

### 14. Shorts
Vertical clips under a minute.
Examples: [hip mobility, 40 s](https://www.youtube.com/watch?v=zLoajwdq-g8), [hip mobility, 50 s](https://www.youtube.com/watch?v=yWWEC51nr8g), [4 ab exercises, 28 s](https://www.youtube.com/watch?v=DgsrG4nwiJ8), [dance tutorial, 26 s](https://www.youtube.com/watch?v=8J2dsd3EDGc).

- **No-key cut:** nothing on all 4. **Gemini cut:** fewer than two parts, so nothing kept (1 run, 0.1 cent).
- **Verdict: not supported**, and there is nothing to pause between.
- **Adapt:** on `/shorts/` pages or videos of a minute or less, do not open the card; or say "Shorts are too short to
  pause between moves" (small, no AI).

### 15. Live streams and other special cases
Live now, live replays (a long welcome, chat, sometimes a late start), several people or cameras, mid-roll ads.
Examples: [Boho Beautiful live replay, 64 min](https://www.youtube.com/watch?v=SHdwAsUtRBg), [3-hour live class, 176 min](https://www.youtube.com/watch?v=IcLnhIQP11E), [Cosmic Kids, live now](https://www.youtube.com/watch?v=hJyHUsdlM2M), [nourishmovelove live circuit, 43 min](https://www.youtube.com/watch?v=hd4vlh_zTc0), [Rowan Row, mid-rolls, 47 min](https://www.youtube.com/watch?v=cDq-nFmD0rI), [Fitness Marshall live dance, 32 min](https://www.youtube.com/watch?v=jR_yGxrNHq0). Several cameras and ten people: [Travis Eliot](https://www.youtube.com/watch?v=rVkXRhDsGTU).

- **Live now:** length 0, no captions, no chapters: no cut; Gemini is not asked. Correct, but the card says nothing
  helpful.
- **Live replays:** cut like any long class. Both cuts marked the 2-minute welcome and charity talk as talk. The
  3-hour stream has no captions and no thumbnails: nothing.
- **Mid-roll ads:** do not change the cut (the cut reads data, not the picture); they change playback (QA run).
- **Several people or cameras:** no effect seen on either cut (Travis Eliot: 71 parts from captions; Juice & Toya with
  a modifications partner: automatic chapters fine).
- **Gemini cuts:** Rowan Row 54 parts in 23 s for 9 cents; Boho replay 53 parts, 38 s, 11 cents, one per-minute limit hit.
- **Verdict:** replays, multi-camera and mid-roll videos *work* like their underlying type; live now is *not supported*.
- **Adapt:** live now or a premiere not started: say "Come back when the live stream has ended" (small, no AI). Over
  3 hours: say it is too long to be one class (already a rule; the message could say why).

## Summary table

"Gemini run" is the hand-checked or measured run; "waiting" lists how many samples of that type have not been sent yet.

| Type | Samples | No-key cut | Gemini cut (runs) | Verdict | Recommendation | Size, AI? |
|---|---|---|---|---|---|---|
| 1. Talks, no chapters | 6 | list on 6/6; 9 to 33 of the real starts, names weak | 10/15 and 10/17, better names (2; 4 waiting) | works | better names for "own words" teachers | medium, AI |
| 2. Fine chapters | 4 (+10 elsewhere) | exact | not asked (product rule) | works | none | - |
| 3. Talks, coarse chapters | 4 | cut again, 15/17; some stay 2.5 min | 15/17, names 16/19 (1; 3 waiting) | works | chapter check (Top five #4) | small, no AI |
| 4. No speech, names on screen | 8 | good on 3, coarse 3, nothing 1, lyric nonsense 1 | 18/21, reads names (1; 4 waiting) | works with AI key | distrust lyric chapters; read names | small no AI; medium AI |
| 5. No speech, timer only | 6 | nothing on 3, coarse 2, exact 1 | 21/28, all within 3 s (1; 4 waiting) | works with AI key | timer restart = cut point | large without AI |
| 6. No speech, nothing on screen | 4 | nothing on 3 | 31/43 (1; 3 waiting) | works with AI key | say plainly without a key | small, no AI |
| 7. Intervals, trainer talks | 4 | 21/26; coarse on 2 | 9/26: starts 15-18 s late (1; 2 waiting) | works | get-ready break joins the next exercise | small, AI |
| 8. Strength, sets and reps | 4 | 21/32, sentence names; nothing on 1 | 27/32, names 35/35 (1; 2 waiting) | works with AI key | show sets, keep explanations | medium, AI |
| 9. Dance | 4 (+2) | nothing on 2; 22/37 with sentence names | 21/37, step names (1; 3 waiting) | poor | dance mode: sections, songs | large, AI |
| 10. Pilates and barre | 5 | 29/60; one useless 28-min chapter | 28/60 (1; 3 waiting) | works | variation = move? (decision) | decision |
| 11. Walking | 4 | good on 2, nothing 1, coarse 1 | 39/65 (1; 2 waiting) | works with AI key | pause by section, not by step | medium |
| 12. Over 60 minutes | 4 | like talky classes | 83 parts, 25 s, 12.5 cents (1; 2 waiting) | works | pieces in waves, overlap joins | small, AI |
| 13. Not English | 5 | nothing on 3 | 27/39, English names, after one failure (1; 3 waiting) | works with AI key | English or translated captions | medium, no AI |
| 14. Shorts | 4 | nothing | under two parts (1; 3 waiting) | not supported | do not open, or say so | small, no AI |
| 15. Live and special | 6 | replays like long classes; live now nothing | 54 and 53 parts (2; 3 waiting) | works / live now not supported | say "come back after the live" | small, no AI |

## The five adaptations that would help the most videos

Counted on the 72 samples. "Helps" means the list a user sees changes from nothing, nonsense or late cuts to a usable
list, or to an honest message.

1. **Make the AI cut survive a busy Google (small, AI). Helps every video where the product asks Gemini: 57 of 72.**
   One piece that gets three "busy" answers sinks the whole cut today (the Spanish class). Keep the pieces that came
   back and fill a missing piece with the quick cut (or one plain part); wait as long as Google asks before retrying
   ("retry in 7s"); send at most about 8 pieces at once so the free tier's 250,000 tokens a minute is not hit.
2. **Tell the type first, then pick the method or say plainly what is wrong (small, no AI). Helps the 20 of 72 where the
   no-key cut has nothing today**, by saying why: Shorts (4), live now or a 3-hour stream (2), no speech without a key
   (8), not English without a key (3), and dance, walking and strength classes whose captions name no known move (3).
   The design is the next section.
3. **In interval and timer videos, the get-ready break belongs to the next exercise (small, AI). Helps 14 of 72**
   (types 5 and 7, the HIIT one in 4, strength with REST cards). On the MadFit HIIT class 14 of Gemini's 24 cuts sit 12
   to 20 s after the announced start; moving the break should put them on time (not measured). It is the open question
   in `docs/DECISIONS.md`, a one-line change in `tidyParts`.
4. **Check chapters before trusting them (small, no AI). Helps 6 of 72.** Today 3 or more chapters always win. Do not
   use them as moves when one chapter is over about 8 minutes (Eleni Fit 28 min, growingannanas 14 min, Heather
   Robertson 15 min, Leah Sugerman 10 min, growwithjo 9 min) or when the video is music-only and the titles name no
   exercise (Marie Steffen's lyric chapters); fall back to the caption cut, the AI, or the plain message. Keep long
   parts for yin (holds of 3 to 5 minutes are real) and one part per song for dance parties.
5. **Read captions in other languages (medium, no AI). Helps 5 of 72 without a key.** Pick the English track when the
   creator wrote one (B-Flow), then try YouTube's machine-translated English track, and run the same cut. With the AI,
   tell it to answer in English. Untested: whether the translated track can be fetched without YouTube's extra token.

Next in line: sets for strength (4 of 72, medium, AI), a dance mode (6 of 72, large, AI), reading on-screen names or
timers from the thumbnails without the AI (18 of 72, large, unproven).

## Telling the type in the first second

The extension already makes, within about a second of opening a video, the requests that answer almost every question
here: the player answer (length, live flags, caption track list, preview-thumbnail spec), the "next" answer (chapters),
the description, and the captions (0.1 to 0.3 s). The URL says whether it is a Short. No new permission and no new
request is needed for the first five steps.

| Step | Signal (already read) | If true | Then |
|---|---|---|---|
| 1 | URL is `/shorts/`, or length 60 s or less | Short | Say "Shorts are too short to pause between moves". Stop. |
| 2 | player says live now or upcoming, or length 0 | Live | Say "Come back when the live stream has ended". Stop. |
| 3 | length over 3 hours | Not a class | Say so. Stop. |
| 4 | 3+ chapters, about one per move (average 100 s or less), titles name exercises | Fine chapters | Use them. No AI. Done. |
| 5 | caption words: share of common English words under 0.15, or only non-English tracks | Not English | English or translated track (adaptation 5); else AI; else say so. |
| 6 | caption words per minute 40+ and under 30% "[Music]" lines | Talky | Caption cut now; AI improves it if there is a key. |
| 7 | otherwise (no captions, or music and few words) | No speech | AI cut; without a key, say "This kind of video needs the AI cut" (no invented moves). |
| 8 | title words: dance/zumba/tutorial, dumbbell/sets/reps, walk/steps/mile, HIIT/tabata | Kind of exercise | Choose the list shape: songs or sections, sets, sections, intervals (get-ready break forward). |
| later | one sheet of preview thumbnails (one small picture, already fetched by the Gemini fallback) | Names, timer or nothing on screen | Only needed to tell types 4, 5 and 6 apart, which matters only for a no-AI reader. |

**Measured as a dry run** (`node detect.mjs`, using only those first-second signals of the 72 samples): it guessed the
hand-given type on 63 of 72, with types 4, 5 and 6 counted as one. Most misses are matters of taste where the action
would still be right (a dance party with no speech called dance; an abs class called strength because its title says
"weight loss"; a music video with captions of song lyrics called talky, which is the one harmful miss). Honest note: the rules were written
while looking at these same samples, so a new set of videos would score lower. The routing it implies for the 72:
14 use the chapters with no AI, 31 get the caption cut now and an AI improvement with a key, 22 need the AI cut (or a
plain message without a key), 5 get a polite "not supported" message.

## Gemini runs: what ran and what is waiting

- **Ran:** 16 videos, 153 requests to this model (48 of them answered "busy" and were tried again by the product's own
  rule, 1 hit the per-minute token limit), all on 2026-12-03 between 10:01 and 10:13 New York time, model
  `gemini-3.5-flash-lite` (see "Model note"); plus 13 requests to the product's model that all answered "busy". About
  8 hours of video were sent, the free tier's daily allowance for YouTube video as read in the earlier experiment, so
  no more were sent that day. List price of all runs: $0.84.
- **Per type:** 1 or 2 runs for every type except type 2, where the product does not ask Gemini (fine chapters) and so
  nothing was sent (15 samples in all are "not asked" for that reason, including fine-chapter videos of other types).
- **Waiting (41 samples), never retried in a loop:**
  `OMu6OKF5Z1k 0h7taISrO7c YGkFlq-g_4Y EFw7wOqLJO0 hY_JKb4tQmM Lbq2yEoI0pc zRPNh_QCIgo Wvg3xZjjxvA c9AmB3GmbpI WhT__4nwOj8 UBMk30rjy0o y9r1DMcKWIw 48jIXvwXmeQ S6WJGicJcRo RxaTXn3PiBI ah06oHy_wq0 6uuZSXxXtzY 1vRto-2MMZo hLVh5IBsCxk Emu7uB59E2g mDq_qMrWRZI l9_SoClAO5g Ge9qsOSafBg f3GWRnVDIdA h3DSYn2jIKE FQRoS0KsQBo inL-zRXWpkk ZFYIsSB8VOA ZHB09YP2fMc oBNTQGRCuRw rVkXRhDsGTU 7saBbAqsoOM e01Lfv0CD6k 3TtGXFdqihU z-fJTXyLxlc yWWEC51nr8g DgsrG4nwiJ8 8J2dsd3EDGc IcLnhIQP11E hd4vlh_zTc0 jR_yGxrNHq0`.
  To continue on a later day (it stops by itself at Google's daily limit):
  `node scripts/experiments/video-types/cut-gemini.mjs <ids>`, then `score.mjs` and `build-samples.mjs`.
  When `gemini-3.1-flash-lite` answers again, run a few with it as well (leave out `--model`), to confirm the numbers
  hold for the product's own model.
- **Time to ready:** 6 to 39 s per video here, with pieces sent at the same time but "busy" answers retried. 10 to 15 s
  is typical when Google is not busy (earlier experiment and QA run). The no-key cut is ready in under a second.
- **Cost:** about 0.19 cents per minute of video at 3.5-flash-lite list price (0.15 cents with 3.1-flash-lite): 1.3
  cents for 7 minutes, 3 to 6 cents for 17 to 32 minutes, 12.5 cents for 67 minutes. The free tier charged nothing.

## Gaps and unverified

- **Hand checks:** 14 videos with hand labels, 6 more with creator chapters as the truth; 13 of the 15 types have at
  least one. Types 12 (long) and 15 (special) were checked only through DEYOFIT's chapters and by reading the cuts.
  Labels from 10-second thumbnails are exact only to about 10 s (Kassandra, walking); labels from captions or
  countdowns to 1 to 3 s.
- **Not found, so not measured:** age-restricted videos, embedding switched off, premieres not yet started, voice-over
  narration by someone not on screen (only implied by "guided audio cues" titles). The detector handles the first
  three from the player's playability answer; that is untested.
- **Two types repeat a creator:** "no speech, nothing on screen" has 3 Kassandra videos and 1 MadFit (no other creator
  of this kind turned up in about 15 searches); walking has 2 from Walk at Home.
- **Speech is judged from captions, not by listening.** A video with no captions is taken as "no speech"; YouTube makes
  auto-captions whenever it hears speech in a language it supports, but a creator can switch them off.
- **On-screen signals are from 12 thumbnails per video**, judged by eye. Small text can be missed; the 2 Shorts with
  black thumbnails could not be judged.
- **The Gemini model was swapped** for the whole run (see "Model note"). Nothing ran inside Chrome; the no-key cut
  ran from Node on the data the extension reads (WEB player, next, transcript panel and the Android caption-file route).
- **Mid-roll ads are not visible from Node.** The one mid-roll sample is known from the QA run.
- The "too coarse" rule of thumb (a part over about 5 minutes or an average over 3 minutes) also flags yin classes and
  dance parties, where long parts are right.

## Run it again

All scripts are plain Node in `scripts/experiments/video-types/` and load the extension's own code from `src/`
read-only. Downloads, captions and thumbnails are cached in `.cache/` there (git-ignored: they are the creators' work).

1. `node signals.mjs`: reads every sample with the extension's readers into `results/signals.json`.
2. `node sheets.mjs`: 12-frame thumbnail sheets per sample (needs ffmpeg); `looked.json` holds what was seen in them.
3. `node cut-nokey.mjs`: the no-key cut on every sample into `results/nokey/`.
4. `node cut-gemini.mjs [--model ...] <ids>`: the product's Gemini cut, one video at a time, stopping at the daily
   limit; needs `GEMINI_API_KEY` in `.env.local`. Results in `results/gemini/`.
5. `node kit.mjs <id>`: a hand-check kit (thumbnails with times, captions); the labelling rules are in `truth/HOWTO.md`.
6. `node score.mjs [-v <id>]`: scores the cuts against `truth/` and fine creator chapters into `results/scores.json`.
7. `node detect.mjs`: the dry run of the first-second detector.
8. `node build-samples.mjs`: writes `docs/video-types/samples.json`.

Helpers used to pick samples: `find.mjs`, `find-shorts.mjs`, `find-live.mjs`, `probe.mjs`, `ping.mjs`.
