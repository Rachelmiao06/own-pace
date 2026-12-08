# Store screenshots

Five 1280×800 PNG screenshots (RGB, no alpha) for the Chrome Web Store listing, remade 2026-12-08 from `main`.
Upload them in this order.

The look follows Unhook's listing, which Rachel picked over rendered, ad-like pictures (Enhancer for YouTube): a soft
pink or blue band, a big headline, the feature named below, real screenshots. The words follow the reader, the person
doing a YouTube workout at home, in the order of what they want. Clean on purpose (Rachel: four full YouTube pages
were "messy, not premium"): no YouTube header or page edges, only the video picture, FitQ's card, or the one part of
a page that matters, with a pink box on the feature.

| File | Headline / label | What it shows |
| --- | --- | --- |
| `1-any-video.png` | Follow along at your own pace / Any workout video, split into moves | Four classes stacked like cards (dance, pilates, HIIT, yoga in front) and FitQ's card for the yoga class: Hip circles ready, the move list. |
| `2-waits-for-you.png` | The video waits for you / It pauses after each move until you're ready | The yoga class and Playback settings, Pause after each move boxed. |
| `3-edit-moves.png` | Make the workout yours / Slow down, repeat, skip or reorder | The yoga class and the Edit moves list: Low lunge right dragged up, Downward dog's ⋯ open (0.75×, Duplicate, Skip) boxed, a copy, Right leg flow skipped. |
| `4-my-week.png` | Stick with it / Plan your week, add it to your calendar | My Week's toolbar and days, Add to calendar and a My version class boxed. |
| `5-open-on-phone.png` | Take it with you / Scan to open today's workout on your phone | The Open on phone box with its QR code. |

## How they were made

Real extension, nothing staged or painted over. Three scripts, all in headless Chrome for Testing from
`scripts/evals/start.sh` (muted, every `<video>` muted, fresh profile, its own CDP port), each page drawn at 2×:

1. `scripts/demo/store-shots.mjs <workDir>`: the yoga class (its cut from the fixture
   `scripts/evals/fixtures/cut-doron-Cy1oZLVK2vo-2026-12-06.json`, no server call) and My Week (seeded storage).
2. `scripts/demo/store-mix.mjs <workDir>`: the HIIT, pilates and dance classes, each cut by FitQ's server (one call
   each, 2026-12-08).
3. `scripts/demo/store-frame.mjs <workDir> docs/store/screenshots`: the band, headline, label, boxes and call-outs,
   from the full 2× pages in `<workDir>/raw/`, saved downscaled to 1280×800.

On YouTube, recommendations, comments, the description, the channel watermark and promo pop-ups are hidden
(`scripts/demo/hide.css` plus a few rules in the scripts), so no other creator's content appears.

## Licences

Every class shown was checked on its YouTube page to carry YouTube's Creative Commons Attribution licence.

| Content | Source | Licence |
| --- | --- | --- |
| Yoga (slides 1 to 3, thumbnail in 4) | "30 Minute Full Body Vinyasa Yoga Class" by Doron Yoga, https://www.youtube.com/watch?v=Cy1oZLVK2vo | CC BY |
| HIIT (slide 1) | "30 Min Intense Full Body Strength - HIIT Workout (No Equipment + No Repeats)" by Action Jacquelyn, https://www.youtube.com/watch?v=G06CplT0MO8 | CC BY |
| Pilates (slide 1) | "15 min Full Body Workout \| Intermediate Pilates" by Flow with Mira, https://www.youtube.com/watch?v=QwrpxRJqdWE | CC BY |
| Dance (slide 1) | "7 Minute Hiit Dance Workout for Beginners I 7 Minute Beats (Level 1)" by 7 Minute Mornings, https://www.youtube.com/watch?v=1oQ6Ce080dk | CC BY |
| Stretch thumbnail in My Week (slide 4) | "12 Min Daily Stretch Routine (Improve Full Body Flexibility)" by Action Jacquelyn, https://www.youtube.com/watch?v=JhzUnwii3MU | CC BY |
| YouTube's page (header, player, title, channel line) | youtube.com, signed out, dark theme | Not ours: YouTube's interface and logo |
| FitQ card, My Week, logo | This repo | Ours. Geist is SIL OFL (`public/fonts/`). |

Not checked on a real phone: the QR code was not scanned.
