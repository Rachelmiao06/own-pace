# Loading animation source frames

Source art for the card's loading animation (issue #42), made by `scripts/make-stretch-art.mjs`
(`npm run art:stretch -- <command>`). Build-time only: nothing here goes into `dist/`.

- `hero-a.png`, `hero-b.png`, `hero-c.png`: three takes on the deepest side stretch. **b** is in use; to switch,
  run `frames hero-a.png` (4 API calls for frames 01–04, the rest are copies and mirrors), then `animate` and `sheet`.
- `frame-01.png` … `frame-12.png`: the loop in order. 01–04 were generated with the hero as the reference image;
  05 is the hero, 06/07/11/12 reuse earlier frames, 08–10 are mirrors so both sides match.
- `contact-sheet.png`: every hero option and frame, labelled with its hold time.
- `log.jsonl`: one line per API call (model, quality, token usage). No key.

Output: `public/art/stretch.webp` (looping, 144 px = 2× the 72 px slot) and `public/art/stretch-still.webp`
(the hero, shown under prefers-reduced-motion). Both are inlined into content.js as data URLs by the build.
