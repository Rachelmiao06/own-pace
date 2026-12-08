# Store screenshots

Five 1280×800 PNG screenshots (RGB, no alpha) for the Chrome Web Store listing, remade 2026-12-08 from `main`.
Upload them in this order.

The look follows Unhook's listing, which Rachel picked over rendered, ad-like pictures (Enhancer for YouTube): a soft
pink or blue band, a big headline above a real screenshot, the feature named below it, and pink boxes and enlarged
call-outs on the part of FitQ the slide is about, so FitQ, not the video, is what you see. YouTube is in its dark
theme. Slide 1 is a collage of four kinds of workout video, so no single video takes over.

| File | Headline / label | What it shows |
| --- | --- | --- |
| `1-any-video.png` | Any workout video, split into moves / Yoga · HIIT · Pilates · Dance | FitQ's card beside four classes, each just cut into moves: yoga (31 moves), HIIT (20), pilates (19), dance (12). |
| `2-edit-moves.png` | Make the workout yours / Reorder, slow down or skip | Edit moves: Low lunge right dragged to the top, Downward dog's ⋯ open (0.75×, Duplicate, Skip), enlarged over the video. |
| `3-waits-for-you.png` | It waits for you / Pause after each move, add calm music | Playback settings: Pause after each move and Music instead of the video's sound (Calm) on, enlarged over the video. |
| `4-my-week.png` | Plan your week / Schedule it, add it to your calendar | My Week with Add to calendar, the Morning routine and a My version class boxed, the Library pane beside it. |
| `5-open-on-phone.png` | Take it to your phone / Scan the code, follow along anywhere | Open on phone: the QR code that opens that workout on a phone. |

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
| Yoga (slides 1 to 3, thumbnail in 4 and 5) | "30 Minute Full Body Vinyasa Yoga Class" by Doron Yoga, https://www.youtube.com/watch?v=Cy1oZLVK2vo | CC BY |
| HIIT (slide 1) | "30 Min Intense Full Body Strength - HIIT Workout (No Equipment + No Repeats)" by Action Jacquelyn, https://www.youtube.com/watch?v=G06CplT0MO8 | CC BY |
| Pilates (slide 1) | "15 min Full Body Workout \| Intermediate Pilates" by Flow with Mira, https://www.youtube.com/watch?v=QwrpxRJqdWE | CC BY |
| Dance (slide 1) | "7 Minute Hiit Dance Workout for Beginners I 7 Minute Beats (Level 1)" by 7 Minute Mornings, https://www.youtube.com/watch?v=1oQ6Ce080dk | CC BY |
| Stretch thumbnail in My Week (slides 4 and 5) | "12 Min Daily Stretch Routine (Improve Full Body Flexibility)" by Action Jacquelyn, https://www.youtube.com/watch?v=JhzUnwii3MU | CC BY |
| YouTube's page (header, player, title, channel line) | youtube.com, signed out, dark theme | Not ours: YouTube's interface and logo |
| FitQ card, My Week, logo | This repo | Ours. Geist is SIL OFL (`public/fonts/`). |

Not checked on a real phone: the QR code was not scanned.
