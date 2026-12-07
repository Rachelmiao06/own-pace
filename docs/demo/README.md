# Demo

- `flowq-walkthrough.mp4`: a step-by-step walkthrough of how to use FitQ, on a HIIT class. 50 s, 3840×2160 (4K), 30 fps,
  silent (2026-12-06). `flowq-walkthrough-strip.jpg` is six frames across it. A Chrome window stays on screen; the
  clicked button itself presses and springs back (no boxes); a label only where the target is hard to read; five step dots.
  (1) The problem first: on Daisy Yerger's "Intense HIIT workout to lose weight * 20 mins" the page scrolls down to the
  comments; four requests pop out one after another as white cards ("This workout made me realize how much I hate jumping
  jacks!", "i cant rlly keep up w her", "had to stop at the 10:00 mark because I got a stitch", "Doing 10 second breaks
  after 45 seconds of intensity seems to be a bit much."), then each card shrinks and flies up into the FitQ toolbar icon, which pulses; back up to the
  video; the FitQ toolbar icon: the card grows out of it, a band reads the video quickly and the bar breaks into moves as they
  drop into the list, the bar growing and glowing for a moment; a click on High knees, butt kicks jumps the video there (the shot picks up once the move is under way, past the class's own REST screen). (2) Edit moves → Jumping jacks ⋯ → Skip
  (it stays in the list, greyed, with Restore) → High knees ⋯ → 1× ▾ → 0.75× → Duplicate → Done editing. (3) The gear opens Playback settings (drawn after a screenshot of the live panel): the camera moves in, the settings slide in one after another with a soft highlight sweeping down, then Mirror video turns on as the example and the video turns over like a card and comes back flipped; ‹ Back. Then Save for next time (labelled; the edited rows flash and the My version badge glows) → My version. (4) Schedule this video → Sat 12 → "Scheduled for Sat, Dec 12" → View in My Week → (new tab):
  the class is on Saturday in a week already in use: a routine of three videos on Monday, single videos on Wednesday and
  Friday, and a Library with the routine and the videos. (5) The extra, if you want it on your phone: the Saturday card
  → Open on phone → the QR → a phone scans it, the Chrome window gives way to a home workout corner, a tap on "My version" opens the
  phone page's sheet of what this version changes (Jumping jacks skipped; High knees, butt kicks 0.75× and plays 2
  times), then it turns straight to sideways and plays High knees first at 0.75×, and under the phone "My version" (in the FitQ gradient), one line of what changed and a thin bar playing it (Jumping jacks drops out, High knees · 0.75× runs, twice). That title and bar are an illustration, not part of the phone page. Add to calendar is left out on purpose.
  Real: the class (Daisy Yerger, Creative Commons Attribution, credited on screen), recorded from the YouTube page in
  the muted test browser, with the class's own black countdown circle painted out (a clean patch of the same static corner, taken from one of its REST screens and matched in brightness frame by frame; `scripts/demo/paint-out-circle.sh`; the untouched recording stays local, like all footage); the move list is FitQ's real cut of this class on main (Gemini through the FitQ server):
  20 moves, every one found and named like viewers' own timestamp comment, each starting at the 10-second REST before
  the move; the card, edit row and ⋯ tools are drawn from screenshots (`source/flowq-walkthrough/ref/h-card-*.jpg`), the comments from one kept out of git because it shows commenters' names;
  the comment texts are real comments on this video. Staged: the Chrome window and the comments section are drawn;
  commenters' names and pictures are left out on purpose; the sidebar ad in the recording is covered with another
  recommendation; the bar of moves along the foot of the video is a picture of the idea; the week and Library use real
  Creative Commons Attribution videos (titles, channels and thumbnails as on YouTube; credited on screen while My Week
  shows): Flow with Mira (QwrpxRJqdWE, dSk7HIa7fYE, uIg9irw39O0), Lucie Braunschweig - Home Workout (BfmvnEuUxek), Yoga
  with Tracie (q-ERVK8SAYU), flowwithfafi (TyC2QERXIZw); the "Morning routine" and the days and times are made up; the
  QR image is still the one FitQ drew for the earlier yoga version, and the phone sheet and "About 22 min · 23 moves"
  were worked out from the phone page's rules for this version, not screenshotted (the yoga sheet was:
  `ref/ph4-sheet.jpg`); the room behind the phone is an AI image (gpt-image-2.6, prompted as an ordinary photo, `assets/gym-home.jpg`), blurred like a shallow-focus shot so the phone stands out; the phone page was only tried in a desktop
  browser at phone size, not on a real phone, and `fitq.app/play/` is not documented as deployed; times are compressed.
  Rendered as a 4K/60 master (`render --resolution 4k --quality delivery --video-frame-format png`; kept out of git, 128 MB); the file here is that master at 30 fps, CRF 16 (GitHub caps files at 100 MB).
  Source: `source/flowq-walkthrough/build.py`; footage: `scripts/demo/rec-video.mjs --page`.
- `flowq-short.mp4`: the short for X. 20 s, 2160×2160, 60 fps, silent, loops (2026-12-06). `flowq-short-strip.jpg` is
  one frame every 2 s. **A designed animation, not a screen recording.** Story: a browser with YouTube in a tab →
  tap the FitQ toolbar icon → the card grows out of it beside the video and the player's bar breaks into moves →
  close-up: Skip the talking, drag a move to first place, the row's ⋯ → 1× to 0.75× → Duplicate (the bar's pieces
  follow every edit, the class total rolls) → Start: back in the browser, the video plays from the move put first, with its countdown.
  What is real: the class footage inside the player ("30 Minute Full Body Vinyasa Yoga Class" by Doron Yoga,
  https://www.youtube.com/watch?v=Cy1oZLVK2vo, Creative Commons Attribution, credited on screen), move names apart
  from the two talk rows, FitQ's colours, fonts and words ("Edit moves", "Skip the talking", "✓ Talking skipped",
  "Start", "left"). What is staged for clarity: the browser and YouTube page are drawn; the card is drawn larger
  and simpler, laid out after the live card on main (`flowq-short-live-card.jpg`: ready, Edit moves, a row's ⋯
  open; taken 2026-12-06 in headless Chrome for Testing); a tap on the speed chip goes straight to 0.75× (the
  product opens a small speed menu first); each row has a coloured length bar and the card shows a class total
  (the product has neither); the two rows tagged
  Talk and their lengths are invented for the Skip the talking beat; the player's bar re-ordering with the list is
  a picture of the idea (YouTube's own bar does not change); times are compressed.
  Source: `source/flowq-short/build.py` (generates the HyperFrames scene; footage `assets/footage.mp4` is not in
  git, it is take 6 from `scripts/demo/rec-doron.mjs`). Post copy drafts and the reasoning are in the PR.
- `flowq-demo-edit-to-week.mp4`: 45 s, 1920×1080, silent with captions (2026-12-05). Storyboard 0:00–0:37 plus a
  closing card: seek by hand → FitQ on → jump to a move → Edit moves (drag earlier, 0.75×, Duplicate) → play, Mirror,
  countdown → Save for next time → Schedule on Sat, Dec 12 → My Week. Phone part not made yet. Class: "30 Minute Full
  Body Vinyasa Yoga Class" by Doron Yoga (https://www.youtube.com/watch?v=Cy1oZLVK2vo), Creative Commons Attribution,
  credited on screen. Recorded with `scripts/demo/rec-doron.mjs` (real extension, headless Chrome for Testing, muted);
  edited in `source/edit-to-week` (cuts only, no speed-ups; a camera layer zooms on the card). Footage not in git.
- `fitq-loop-pause-test.mp4`: 7 s square style test (rebuilt card over a still frame, not a recording).
- `fitq-demo.mp4`: 69 s, 1920×1080, 30 fps, silent with captions.
- `fitq-demo-30s.mp4`: the 30 s cut for the Chrome Web Store listing.
- `store-shot-1…5-*.png`: the first 1280×800 store screenshots (the old card). Replaced by `docs/store/screenshots/`.
- `frame-strip.jpg`: one frame per beat.
- `source/full`, `source/short`: the HyperFrames projects. Their footage (`assets/footage.mp4`) is not in git;
  `scripts/demo/README.md` says how to record and rebuild it.

## What is in the frame

| Content | Source | Licence |
| --- | --- | --- |
| The class playing on YouTube | "12 Min Daily Stretch Routine (Improve Full Body Flexibility)" by Action Jacquelyn, https://www.youtube.com/watch?v=JhzUnwii3MU | Creative Commons Attribution (YouTube's CC BY 3.0), as the video's own page states. Credited on screen for the whole film and on the closing card. |
| The card's cover image | That video's own thumbnail (`i.ytimg.com`), shown by the card | Same video, same licence |
| YouTube's page (header, player controls, title, channel line) | youtube.com, signed out | Not ours: YouTube's interface and logo |
| FitQ card, logo, captions | This repo | Ours. Geist and IBM Plex Mono are SIL OFL (`public/fonts/`). |

Hidden on purpose while recording: recommendations, comments, end-screen cards and YouTube's auto-captions
(`scripts/demo/hide.css`), so no other creator's video or thumbnail appears. There is no music.

## Honest notes

- The Gemini wait (about 9.6 s) is shown at 4× (8× in the 30 s cut), and the editing steps at 1.4×; both are marked on
  screen. Everything else is real time.
- The edits and the practice come from a later take with the same cut (remembered, no second Gemini call), recorded
  on main after #69 (drag a row from anywhere, menu with Duplicate and Remove, speed chip only when changed). The
  switch-on and Reading → Cutting → Ready beats are from the first take (main at c801cac); the list is closed there,
  so the older list does not show.
- The moves' names are Gemini's own (17 moves, list price about $0.021 for this 14-minute video).
- Recorded in headless Chrome for Testing with the built extension loaded, muted, signed out; not in Rachel's Chrome.
