# Experiment: the most accurate, cheapest way to cut moves

Issue #43. Run on 2026-12-03. Nothing in the extension changed; this is a measurement and a recommendation.
Scripts, every answer and the score tables are in `scripts/experiments/segment/` (`results/summary.md` has the full tables).

## The short answer

**Ship this: when a video has no creator chapters, let Google's Gemini watch the YouTube link in 5-minute pieces, using the cheapest model (`gemini-3.1-flash-lite`).**

- It found **93% of the true cut points** (within 10 seconds), on every kind of video, including the ones with no speech where today's cut gives nothing. Today's keyword cut found 14%.
- **How many seconds off:** about two thirds of cuts (68%) land within 3 seconds of the true start, and the typical miss is 1 second. When a cut is further off, it is usually 10 to 15 seconds early, because the model cut at the "get ready / next" screen instead of the exercise itself.
- It costs about **3 cents per video** at list price ($33 per 1,000 new videos of about 22 minutes), takes about 10 seconds, and gave a usable answer on all 16 calls.
- Names come out right: on videos that show the move name on screen it reads them almost word for word; on talky videos it uses the teacher's words.

The runner-up, and the fallback if Google changes the YouTube-link feature: **send YouTube's own preview thumbnails plus the captions** to the same kind of model. It costs half as much and is faster, but it found fewer cuts (82 to 87%) and guesses names on silent videos.

## What was tested

Eight public follow-along videos:

| Video | Kind | Ground truth |
|---|---|---|
| Devi Daly, 20 min bedtime yin (`Lbq2yEoI0pc`) | talky yoga | 8 creator chapters |
| Boho Beautiful, 20 min hips flow (`hY_JKb4tQmM`) | talky yoga | 8 creator chapters, but they are sections ("Sequence 1"), not poses |
| Tom Merrick, 15 min beginner stretch (`L_xrDAtykMI`) | talky stretch | 19 creator chapters |
| Yoga With Adriene, 36 min morning yoga (`OMu6OKF5Z1k`) | talky yoga, no chapters | 18 cut points checked by hand |
| Move With Mike, 20 min stretch (`vqD4rgKDMDc`) | no speech, names on screen | 17 creator chapters |
| Marie Steffen, 20 min deep stretch (`-26AWTqKD0c`) | music only, names on screen, NEXT preview and countdown | 22 parts, made by hand |
| Yoga with Kassandra, 27 min minimal cues (`r3MuTVcPElU`) | no text, little speech, no captions | 16 cut points checked by hand |
| TIFF x DAN, 15 min HIIT (`ZKG3fSS3688`) | no speech, 30 s per exercise | 31 creator chapters |

The creator's chapters were hidden from every method (timestamp lines were removed from the description). Each model method ran twice per video.

How the hand checks were done:
- **Marie Steffen:** I read YouTube's preview thumbnails (one every 10 seconds, enlarged). Every changeover (dark frame, small NEXT picture, countdown) is visible, exactly once a minute. That gave a full list of 22 parts.
- **Adriene:** I took 18 cut points that the model methods proposed and read the captions around each. All 18 were real changes of move. Because the sample came from what models proposed, it shows how many of these clear changes a method finds, not how many extra cuts it makes.
- **Kassandra:** I compared 16 cut points from the video methods with the thumbnails. All 16 match what the frames show, as far as a frame every 10 seconds can tell.

## Results

"Found" = share of true cut points with a cut within 10 seconds. "Within 3 s" = the same, within 3 seconds. "Cuts that are right" = share of the method's own cuts that sit on a true cut point, after a tidy-up the product would do anyway (get-ready breaks folded into the part before, parts under 20 seconds joined). Six videos with full ground truth; two runs each.

| Method | Found | Within 3 s | Cuts that are right | Videos it failed on | Same answer twice | Seconds | Cost per video | Per 1,000 videos |
|---|---|---|---|---|---|---|---|---|
| a. Keyword matching, as on `main` | 31% (see note) | 18% | 45% | 3 of 8 | always | under 1 | $0 | $0 |
| a. Keyword matching, fast-start PR #41 | 14% | 3% | 31% | 3 of 8 | always | under 1 | $0 | $0 |
| b. Captions + small text model (model gives times) | 22% | 19% | 43% | 3 of 8 | 71% | 6 | $0.003 | $3 |
| b2. Captions + small text model (model picks caption lines) | 28% | 20% | 42% | 3 of 8 | 81% | 4 | $0.002 | $2 |
| c. Model watches the whole YouTube link, `3.1-flash-lite` | 75% | 49% | 59% | 0 | 92% | 15 | $0.032 | $32 |
| c. Same, `3.5-flash-lite` | 90% | 67% | 79% | 0 | 88% | 12 | $0.039 | $39 |
| c. Same, 1 frame every 5 s instead of every second | 87% | 28% | 72% | 0 | 95% | 10 | $0.015 | $15 |
| c. Same, high picture detail | 78% | 41% | 64% | 0 | 70% | 22 | $0.097 | $97 |
| **c2. Model watches the link in 5-minute pieces, `3.1-flash-lite`** | **93%** | **68%** | **70%** | **0** | **90%** | **9** | **$0.033** | **$33** |
| c2. Same, `3.5-flash-lite` | 92% | 59% | 77% | 0 | 95% | 7 | $0.041 | $41 |
| c2. Same, 1 frame every 2 s | 93% | 52% | 69% | 0 | 92% | 10 | $0.022 | $22 |
| d. Thumbnails + captions, `3.1-flash-lite` | 82% | 60% | 68% | 0 | 90% | 7 | $0.012 | $12 |
| d. Thumbnails + captions, `3.5-flash-lite` | 87% | 72% | 75% | 0 | 85% | 6 | $0.015 | $15 |
| d2. Cut points from picture change, model only names them | 27% | 11% | 45% | 0 | 86% | 10 | $0.011 | $11 |

Notes that change how to read the table:

- **"Cuts that are right" looks low for every method, and mostly should not worry us.** Creators' chapters are coarser than what we want. Devi Daly's chapter "Half Cradle" covers both sides; the models correctly cut right side and left side apart, and that counts against them. Boho Beautiful's chapters are whole sequences. On the three videos whose chapters are one per move (Tom Merrick, Move With Mike, HIIT), the recommended method's cuts were 71 to 91% right before any tidy-up.
- **The 31% for keyword matching on `main` is luck.** On the Marie Steffen video the captions are song lyrics, so it fell back to plain 60-second parts, and that routine happens to change every 60 seconds. Without that video it is 15%.
- **The methods that only read captions (b, b2) fail on three videos** because there are no captions, and are fooled on a fourth (the song lyrics). On talky videos alone they are good and very cheap: on the Adriene video, b2 found 16 to 18 of the 18 checked cut points, 13 to 15 of them within 3 seconds, for a fifth of a cent.
- **Seconds for the 5-minute-pieces method is the slowest single piece**, because the pieces can be sent at the same time. I sent them one after another (the free tier allows 15 requests a minute), so the "all at once" speed is not measured.
- **Cost is list price from token counts.** Google's page says the YouTube-link feature "is available at no charge" while it is in preview, so the real bill today may be lower; I did not count on that.

### Whole video or 5-minute pieces?

Pieces. On the 36-minute Adriene video, out of 18 checked cut points:

| | Parts made | Found within 10 s | Within 3 s |
|---|---|---|---|
| Whole link, `3.5-flash-lite` | 17 and 12 | 6 and 7 | 4 and 4 |
| Whole link, `3.1-flash-lite` | 35 and 56 | 15 and 16 | 12 and 13 |
| 5-minute pieces, `3.1-flash-lite` | 73 and 73 | 17 and 18 | 14 and 16 |
| 5-minute pieces, 1 frame every 2 s | 81 and 75 | 18 and 17 | 16 and 15 |
| Thumbnails + captions, `3.5-flash-lite` | 24 and 22 | 14 and 12 | 12 and 7 |

Watching the whole link, the model skims a long video (12 parts for 36 minutes) and its two runs disagree. In pieces it stays precise. The price of pieces: it over-splits fast flows (73 parts in 36 minutes, some only 10 seconds long) and each join can add a false cut or lose track of left and right (once it called the left side "right" after a join). The product must tidy up: join parts under about 20 seconds, and treat a cut that sits exactly on a join with suspicion. Overlapping the pieces by a few seconds would likely help; not tested.

Frame rate and picture detail: one frame every 2 seconds found just as many cuts for a third less money but landed less exactly (52% within 3 seconds instead of 68%). One frame every 5 seconds is too coarse (28%). High picture detail cost three times more and was not better.

### Names

Judged by reading each answer next to the chapter titles (`node score.mjs <videoId>` prints them side by side).

- **Video methods:** HIIT, 31 of 31 exercise names match the creator's ("Plank shoulder taps", "Blast off push ups"). Move With Mike, 17 of 17. Marie Steffen, it read the on-screen titles ("Triangle to lunge", "Cossack ankle circles", "Pancake good mornings"). On talky videos it uses plain names a newcomer understands ("Knees to chest", "Figure four, right side") and got left and right correct where the caption-only methods got them backwards (Tom Merrick's lunges).
- **Thumbnails + captions:** fine on talky videos. On silent videos the on-screen text is too small in the thumbnails, so names are partly guessed from the pose: mostly close, sometimes wrong ("Hamstring psoas stretch" for "Seated pancake stretch"; "Bird dog with pulses" for thread the needle).
- **Keyword matching (PR #41):** names like "Stretch", "Flow", "Twist", "Push-ups" for a McKenzie push-up. Understandable but often not the move.

### What failed

- Keyword matching and both caption-only methods: nothing on the three videos without captions; nonsense on the one whose captions are song lyrics.
- Whole-link watching: on the Move With Mike video one model put every cut at the start of the 15-second "rest / next" screen, so all cuts were 15 seconds early (usable, but scored 0%); on the long video it skimmed. With one frame every 5 seconds, one model's second run was wrong on two videos.
- Picture-change detection: works when the video darkens between moves (Marie Steffen), finds almost nothing when the person never stops moving (HIIT: 3 candidates for 30 exercises).
- A stronger model could not be measured. `gemini-3.8-flash` and `gemini-4-hydrogen` answered "experiencing high demand" on this free key, and `gemini-3.8-flash` then hit the free limit of 20 requests a day. The two cheap models already reach 92 to 93%, so I would not wait for it.

## The simplest way to build it

1. **Chapters first, no model.** If the video has 3 or more chapters (the extension already reads them), use them. Cost: nothing. This is today's behaviour.
2. **Otherwise ask one small server function**, "cut video `<id>`". It holds the Google key (a key can never live inside the extension, anyone could read it).
3. The function looks in a **shared cache by video id**. If someone has opened this video before, the answer comes back at once and costs nothing.
4. If not, it sends the YouTube link to Gemini in 5-minute pieces at the same time, joins the answers, tidies them (get-ready breaks folded in, parts under 20 seconds joined), saves the result for everyone, and returns it.

**What the user sees while waiting (about 10 to 15 seconds, first viewer of a video only):** the rough keyword cut appears at once, as it does now, with a small "improving the cut…" note, and the list swaps in place when the better one arrives. On a video with no captions there is nothing rough to show, so: "Watching the video to find the moves, about 15 seconds."

**Cost per 1,000 new videos** (about 22 minutes each, list price): $33 with the recommended setting, $22 with one frame every 2 seconds. Videos with chapters and repeat videos cost nothing, so the real number is lower. Cost grows with length: about 0.15 cents per minute of video.

**Privacy:** the only thing sent is the YouTube video id of a public video. No account, no name, no viewing history. On Google's paid tier, Google says it does not use the requests to improve its products; on the free tier it does. The server should keep no log of who asked for which video.

**One thing to decide before building:** the extension would need permission to talk to that one server address. That is a new line in `manifest.json`, and a server means a small monthly bill and a Google billing account (Google asks for a $5 prepayment to leave the free tier).

## Risks

- **Preview feature.** Google labels YouTube-link input a preview and says "pricing and rate limits are likely to change". Only public videos work. If it goes away or gets expensive, switch to thumbnails + captions (method d): same server, same cache, 82 to 87% found, about $12 to $15 per 1,000.
- **Free tier is not enough to run a product:** 15 requests a minute on the cheap model and 8 hours of YouTube video a day. The paid tier removes the video limit.
- **Models get retired.** Two models from last year are already being redirected. The model name should be one setting on the server.
- **Prices move.** Read on 2026-12-03: `gemini-3.1-flash-lite` $0.25 per million tokens in, $1.50 out; `gemini-3.5-flash-lite` $0.30 and $2.50. Video is about 95 tokens per second at low detail.
- **An open server can be abused.** It should accept only real video ids, limit requests per visitor, and cap spending per day.
- **Cuts are still not perfect.** About one cut in three is more than 3 seconds off, so the editing screen where the user nudges a cut stays important.

## Alternatives looked at, not tested

- **Twelve Labs (Pegasus):** $1.75 per hour of video (about 58 cents for a 20-minute video, roughly 18 times more), and it does not accept YouTube links, only the video file itself. We would have to download YouTube videos, which we should not do.
- **Google Cloud Video Intelligence:** its "shot change" feature looks for the picture changing abruptly, like a camera cut. A workout filmed in one take has none. Its prices could not be read today (the page did not load), so no number here.
- **Pose estimation in the browser:** research reports about 92 to 96% on recognising single yoga poses in fixed photo sets, but nothing on cutting a continuous video, and it cannot read on-screen names. A note only.
- **Research the coach session passed on** (benchmarks saying video models are weak at exact timestamps on long videos): I did not check the papers. What I measured agrees in direction: whole-video watching degraded on the 36-minute video, and pieces fixed it.

## Unverified

- Only 8 videos, all in English, 15 to 36 minutes. No hour-long video, no other language.
- The stronger models (see "What failed").
- Speed when the 5-minute pieces are really sent at the same time, and anything about the paid tier (limits, the actual bill).
- Whether Gemini, when given a YouTube link, can also see the creator's chapters or description. If it can, its scores on videos with chapters are flattered. The Marie Steffen, Adriene and Kassandra videos have no chapters and it did equally well there, which suggests it is really watching.
- The creator's chapters are typed by hand and can be a few seconds off themselves; the Marie Steffen truth is exact only to about 5 seconds.
- The prompt was adjusted once, after the first trial call on one video, to mark get-ready breaks as "rest". No other tuning.
- The tidy-up rules (join under 20 seconds, handle joins) were only applied in scoring, not built.
- Nothing was run inside Chrome or the extension.

## The bill for this experiment

370 calls to Google, 18.8 million tokens read, $5.44 at list price. The key is on the free tier, so I expect nothing was charged, but I cannot see the billing page.
