# Store screenshots

Five 1280×800 PNG screenshots (RGB, no alpha) for the Chrome Web Store listing, remade 2026-12-08 from `main`.
Upload them in this order.

The look follows Unhook's listing, which Rachel picked over rendered, ad-like pictures (Enhancer for YouTube): a soft
pink or blue band, a big headline, the feature named below, and a whole page per slide, YouTube in its dark theme
("premium, black"). FitQ's card is drawn again 1.18× over the page, the full height of the page, covering its right side and overlapping the video a little, with the YouTube page dimmed so the white card is the brightest thing, with a pink box on
the feature, so FitQ is what you see first. One page per slide: a collage of four was "messy". The words follow the
reader, the person doing a YouTube workout at home, in the order of what they want.

| File | Headline / label | What it shows |
| --- | --- | --- |
| `1-any-video.png` | Follow along at your own pace / Any workout video, split into moves | Three dark YouTube pages stacked (dance, pilates, the HIIT class in front with YouTube's controls), FitQ's move strip under the video, and FitQ's card enlarged: Squat to heel lift ready, the move list. |
| `2-edit-moves.png` | Make the workout yours / Slow down, repeat, skip or reorder | The main feature. The Edit moves list enlarged: Lunge pulse dragged up, Squat heel lift holds' ⋯ open (0.75×, Duplicate, Skip) boxed, a copy, Lunge to knee pull skipped. |
| `3-keep-up.png` | Everything to keep up / Pause after each move, music and more | The extras: Playback settings enlarged (Pause after each move, Mirror, Music, On-screen timer, Chime). |
| `4-my-week.png` | Stick with it / Plan your week, add it to your calendar | The whole My Week page, Add to calendar and a My version class boxed. |
| `5-open-on-phone.png` | Take it with you / Scan to open today's workout on your phone | The whole My Week page with Open on phone's QR code, the code and the Open on phone link boxed. |

The main class is HIIT, not the yoga class used before (Rachel, 2026-12-08). Its cut is FitQ's own (30 moves, from the
cut server), saved as `scripts/evals/fixtures/cut-jacquelyn-G06CplT0MO8-2026-12-08.json` so a rerun makes no server call.

The move strip under the video is drawn by `store-frame.mjs` from the cut FitQ made of the HIIT class (the fixture), one
piece per move in the timeline's gradient: an illustration of the cut, not a part of FitQ's interface on YouTube.

`store-mix.mjs` captured FitQ on the HIIT, pilates and dance classes for slide 1's stack.

## How they were made

Real extension, nothing staged or painted over. Three scripts, all in headless Chrome for Testing from
`scripts/evals/start.sh` (muted, every `<video>` muted, fresh profile, its own CDP port), each page drawn at 2×:

1. `scripts/demo/store-shots.mjs <workDir>`: the HIIT class (its cut from the fixture
   `scripts/evals/fixtures/cut-jacquelyn-G06CplT0MO8-2026-12-08.json`, no server call) and My Week (seeded storage).
2. `scripts/demo/store-mix.mjs <workDir> QwrpxRJqdWE 1oQ6Ce080dk`: the pilates and dance classes, each cut by FitQ's server (one call
   each, 2026-12-08).
3. `scripts/demo/store-frame.mjs <workDir> docs/store/screenshots`: the band, headline, label, boxes and call-outs,
   from the full 2× pages in `<workDir>/raw/`, saved downscaled to 1280×800.

On YouTube, recommendations, comments, the description, the channel watermark and promo pop-ups are hidden
(`scripts/demo/hide.css` plus a few rules in the scripts), so no other creator's content appears.

## Licences

Every class shown was checked on its YouTube page to carry YouTube's Creative Commons Attribution licence.

| Content | Source | Licence |
| --- | --- | --- |
| HIIT (slides 1 to 5) | "30 Min Intense Full Body Strength - HIIT Workout (No Equipment + No Repeats)" by Action Jacquelyn, https://www.youtube.com/watch?v=G06CplT0MO8 | CC BY |
| Pilates (slide 1, behind) | "15 min Full Body Workout \| Intermediate Pilates" by Flow with Mira, https://www.youtube.com/watch?v=QwrpxRJqdWE | CC BY |
| Dance (slide 1, behind) | "7 Minute Hiit Dance Workout for Beginners I 7 Minute Beats (Level 1)" by 7 Minute Mornings, https://www.youtube.com/watch?v=1oQ6Ce080dk | CC BY |
| Stretch thumbnail in My Week (slides 4 and 5) | "12 Min Daily Stretch Routine (Improve Full Body Flexibility)" by Action Jacquelyn, https://www.youtube.com/watch?v=JhzUnwii3MU | CC BY |
| YouTube's page (header, player, title, channel line) | youtube.com, signed out, dark theme | Not ours: YouTube's interface and logo |
| FitQ card, My Week, logo | This repo | Ours. Geist is SIL OFL (`public/fonts/`). |

Not checked on a real phone: the QR code was not scanned.
