# Experiment: the best way to cut a video into moves (issue #43)
Compares ways to cut a follow-along video into named moves. The write-up is `docs/experiments/segmentation.md`.
Nothing here is part of the extension; it is plain Node (20 or newer) and uses no extra packages.

- `videos.mjs`: the 8 test videos.
- `baseline.mjs`: method a, the extension's own keyword cut (from `main` and from the fast-start branch).
- `run.mjs`: the model methods. `--method text` (captions only), `video` (the model watches the YouTube link),
  `frames` (YouTube's storyboard thumbnails plus captions). Needs `GEMINI_API_KEY` in `.env.local`.
- `score.mjs`: scores every saved answer against the creator's chapters and writes `results/summary.md`.
  `node score.mjs <videoId>` prints each true chapter next to what a method found there.
- `prompt.mjs`: the one instruction and JSON shape every model method gets.
- `truth/`: hand-made ground truth for a video without chapters, with how it was made.
- `results/`: every answer as JSON (times, names, tokens, seconds, cost).
- `.cache/` (git-ignored): downloaded captions and thumbnails. Captions are the creators' text, so not committed.

Run again: `node baseline.mjs`, then for example `node run.mjs --method video --model gemini-3.1-flash-lite --runs 2`,
then `node score.mjs`. The frames method needs `ffmpeg` installed.
