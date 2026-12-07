# Demo video: how it was recorded

The demo (`docs/demo/fitq-demo.mp4`, 30 s cut `docs/demo/fitq-demo-30s.mp4`, recorded under the old name FitQ; the next recording writes `flowq-demo*.mp4`) is the real extension, built from
main, loaded in Chrome for Testing and driven with real mouse input. Nothing is mocked; the edit only cuts, speeds up
(marked on screen) and captions.

1. `npm run build`, then `scripts/demo/start.sh headless`: Chrome for Testing with `dist/` loaded, `--mute-audio`,
   `--force-device-scale-factor=2` (sharp frames: 3072×1728 for a 1536×864 page), CDP on port 9361.
2. `node scripts/demo/rec.mjs <dir>/take1 --key`: opens the class, waits out any ad, puts YouTube in theater mode,
   then records one take with CDP `Page.startScreencast`: switch on → Reading → Cutting (Gemini) → Ready, open the
   list, drag a move to first place, duplicate, remove, slow one to 0.85×, play from the top, Next.
   `--key` saves `GEMINI_API_KEY` from `.env.local` (or `$ENV_FILE`) into the test profile for this take only and
   removes it at the end. It is never printed. One take = one Gemini cut (this video: 3 requests, about $0.021).
3. `node scripts/demo/rec.mjs <dir>/take3 --keep-cut`: the same moves from the remembered cut (no Gemini call), started
   inside a long move (in take 1 the playing move ended while the speed popover was open and closed it). The drag
   presses on the row's name, since #68 a row drags from anywhere. take2 was the same on the list before #68.
4. `python3 scripts/demo/assemble.py <dir>/take1` (and take3): frames → `take.mp4` at their real timing (30 fps).
5. `python3 scripts/demo/cut.py <dir> full docs/demo/source/full/assets/footage.mp4` (and `short`): the pieces used,
   in order, with their speed. The table it prints is the edit.
6. `docs/demo/source/full` and `docs/demo/source/short` are HyperFrames projects (captions, punch-ins, closing card);
   `npx hyperframes render` in each. The renders were then re-encoded with ffmpeg (two-pass x264) to stay under 15 MB.

What the page shows that is not the product:
- `cursor.js` draws a visible cursor (headless Chrome has none) that follows the real mouse events, with a soft ring
  on each press.
- `hide.css` hides YouTube's recommendations, comments, end-screen cards and auto-captions, so other creators'
  videos and thumbnails are not in the frame.

`lib.mjs` is the QA harness's CDP helper (real mouse and keys, the card's state, the extension's storage).

## README pictures

`docs/readme/*.png` and `*.gif` (2026-12-06) are tight crops of FitQ's own UI from the built `dist/`, in headless
Chrome for Testing (`scripts/evals/start.sh`, muted, own CDP port), with the class's fixture cut so no server is called.
Every `<video>` is muted and paused; the hero also blurs it. `node scripts/demo/readme-shots.mjs <rawDir> [phase...]`
captures at 2× (phases: hero drag menu save settings schedule reopen week library routine calendar phone), then
`python3 scripts/demo/readme-gifs.py <rawDir> docs/readme` downscales, times the GIFs from the frames' real timing and
cross-fades each GIF's end into its start so it loops without a jump.
