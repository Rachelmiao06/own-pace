# Loading animation source frames

Source art for the card's loading animation (issue #42), made by `scripts/make-stretch-art.mjs`
(`npm run art:stretch -- <command>`). Build-time only: nothing here goes into `dist/`.

Rachel's brief (2026-12-03): a pure thin-line figure (one ink line, no fills, no colour) doing a long floor stretch on
the card's cream-rose, lots of empty space. The small raspberry loading ring under it is drawn by the card in
CSS/SVG (`loadingRing` in `src/features/panel/panel-v2.ts`), not in these frames.

- `hero-floor-a.png`, `hero-floor-b.png`, `hero-floor-c.png`: three takes on the deepest pose, a long cobra. **a** is in
  use. To switch, run `frames <hero.png>` (4 API calls for frames 01–04; 05–08 are the hero and copies), then
  `animate` and `sheet <hero.png>`. New takes: `hero <n>`.
- `frame-01.png` … `frame-08.png`: the loop in order: child's pose (rest) → glide forward → lie flat → low cobra →
  cobra (the hero, held) → low cobra → flat → glide → back to child's pose. 01–04 were generated with the hero as the
  reference image.
- `contact-sheet.png`: every hero take and frame, labelled with its hold time.
- `log.jsonl`: one line per API call (model, quality, token usage) over all rounds. No key.

Output: `public/art/stretch.webp` (looping, 256 × 160 = 2× the 128 × 80 slot) and `public/art/stretch-still.webp`
(the cobra, shown under prefers-reduced-motion). Both are inlined into content.js as data URLs by the build.
The animation step pins every frame's floor to the same height, uses one crop for all frames, flattens the
page to pure white (the card draws the art with `mix-blend-mode: multiply`, so white becomes exactly the card's
colour) and thickens the ink a touch so the thin line survives the shrink. Lossless WebP (40 KB): lossy left
near-white blocks that showed under the blend.
