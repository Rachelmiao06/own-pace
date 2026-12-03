# Loading animation source frames

Source art for the card's loading animation (issue #42), made by `scripts/make-stretch-art.mjs`
(`npm run art:stretch -- <command>`). Build-time only: nothing here goes into `dist/`.

- Hero takes on the deepest side stretch. **`hero-spot-a.png` is in use** (Rachel's composition: a small raspberry
  spot the figure stands on, the only colour; the figure is ink line only). `hero-spot-b` is the other take;
  `hero-touch-a/b` add a tiny raspberry hair tie (invisible at 72 px); `hero-a/b/c` are the first round (pink top, no
  spot). To switch, run `frames <hero.png>` (4 API calls for frames 01–04, the rest are copies and mirrors), then
  `animate` and `sheet <hero.png>`. New takes: `hero <n> spot|touch|top`.
- The spot in the animation is painted by the script, not drawn by the model: the model's spot is erased and one
  exact ellipse (the hero's spot, centred under the feet) is painted in every frame, so it never moves.
- `frame-01.png` … `frame-12.png`: the loop in order. 01–04 were generated with the hero as the reference image;
  05 is the hero, 06/07/11/12 reuse earlier frames, 08–10 are mirrors so both sides match.
- `contact-sheet.png`: every hero option and frame, labelled with its hold time.
- `log.jsonl`: one line per API call (model, quality, token usage). No key.

Output: `public/art/stretch.webp` (looping, 144 px = 2× the 72 px slot) and `public/art/stretch-still.webp`
(the hero, shown under prefers-reduced-motion). Both are inlined into content.js as data URLs by the build.
