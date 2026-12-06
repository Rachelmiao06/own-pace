# Demo

- `flowq-walkthrough.mp4`: a step-by-step walkthrough of how to use FlowQ, at the short's pace. 49 s, 1920×1080, 60 fps,
  silent (2026-12-06). `flowq-walkthrough-strip.jpg` is one frame every 4 s. A Chrome window stays on screen; the clicked
  button itself presses and springs back (no boxes); a label only where the target is hard to read; six step dots.
  (1) The problem first, up close: dragging YouTube's progress bar back and forth to find a move (the real recording,
  with the pointer on the recorded mouse path); then the FlowQ toolbar icon: the card grows out of it and, slowly, a band reads
  the video and the bar breaks into moves as they drop into the list; then a click on the move that was being hunted for, Low lunge right, jumps the video
  straight there and it plays. (2) Edit moves →
  Skip the talking → drag Low lunge right to the top → ⋯ → 1× ▾ → 0.75× → Duplicate → Done editing. (3) Save for next
  time → My version. (4) Schedule this video → Sat 12 → "Scheduled for Sat, Dec 12" → View in My Week → (new tab): the class
  is on Saturday in a week already in use: a routine of three videos on Monday, single videos on Wednesday and Friday,
  and a Library with the routine and the videos. (5) The extra, if you want it on your phone: the Saturday card → Open
  on phone → the QR → a phone scans it ("My version" glows), the Chrome window gives way to a gym, a tap on
  "My version" opens the phone page's own sheet of what this version changes (Intro and welcome, Breathing cues
  skipped; Low lunge right 0.75× and plays 2 times; move order changed), it closes, Start, and the phone plays my version: Low lunge right first, at 0.75×, with its time left; then it turns sideways: full-screen video
  and the small timer, as the phone page does in landscape. Add to calendar
  is left out on purpose (Rachel, 2026-12-06).
  Real: the YouTube page and the class (Doron Yoga, CC BY, credited on screen); every label, order and layout drawn
  from screenshots of the live extension on main and of the phone page (`src/pages/play/`, built with
  `node scripts/build-web.mjs` and opened at 390×844 with this version's link; the sheet is `ref/ph4-sheet.jpg`) — all in `source/flowq-walkthrough/ref/`;
  the QR is the real one FlowQ drew. Staged: the Chrome window is drawn; the bar of moves along the foot of the video and its re-ordering are a picture of the idea; the two Talk rows
  are invented; the week and Library use real Creative Commons Attribution videos (titles, channels and thumbnails
  as on YouTube; credited on screen while My Week shows): Flow with Mira (QwrpxRJqdWE, dSk7HIa7fYE), Lucie
  Braunschweig - Home Workout (BfmvnEuUxek), Yoga with Tracie (q-ERVK8SAYU), flowwithfafi (uIg9irw39O0,
  TyC2QERXIZw); the "Morning routine" and the days and times are made up; the gym background is an AI image
  (gpt-image-2.6); the phone's frame is drawn and the phone
  page was only tried in a desktop browser at phone size, not on a real phone, and the QR's `fitq.app/play/` address is
  not documented as deployed; the opening clip runs at 0.65×; times are compressed. Source:
  `source/flowq-walkthrough/build.py`.
- `flowq-short.mp4`: the short for X. 20 s, 2160×2160, 60 fps, silent, loops (2026-12-06). `flowq-short-strip.jpg` is
  one frame every 2 s. **A designed animation, not a screen recording.** Story: a browser with YouTube in a tab →
  tap the FlowQ toolbar icon → the card grows out of it beside the video and the player's bar breaks into moves →
  close-up: Skip the talking, drag a move to first place, the row's ⋯ → 1× to 0.75× → Duplicate (the bar's pieces
  follow every edit, the class total rolls) → Start: back in the browser, the video plays from the move put first, with its countdown.
  What is real: the class footage inside the player ("30 Minute Full Body Vinyasa Yoga Class" by Doron Yoga,
  https://www.youtube.com/watch?v=Cy1oZLVK2vo, Creative Commons Attribution, credited on screen), move names apart
  from the two talk rows, FlowQ's colours, fonts and words ("Edit moves", "Skip the talking", "✓ Talking skipped",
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
  closing card: seek by hand → FlowQ on → jump to a move → Edit moves (drag earlier, 0.75×, Duplicate) → play, Mirror,
  countdown → Save for next time → Schedule on Sat, Dec 12 → My Week. Phone part not made yet. Class: "30 Minute Full
  Body Vinyasa Yoga Class" by Doron Yoga (https://www.youtube.com/watch?v=Cy1oZLVK2vo), Creative Commons Attribution,
  credited on screen. Recorded with `scripts/demo/rec-doron.mjs` (real extension, headless Chrome for Testing, muted);
  edited in `source/edit-to-week` (cuts only, no speed-ups; a camera layer zooms on the card). Footage not in git.
- `fitq-loop-pause-test.mp4`: 7 s square style test (rebuilt card over a still frame, not a recording).
- `fitq-demo.mp4`: 69 s, 1920×1080, 30 fps, silent with captions.
- `fitq-demo-30s.mp4`: the 30 s cut for the Chrome Web Store listing.
- `store-shot-1…5-*.png`: 1280×800 store screenshots, cropped from the same recording (2× frames, scaled down).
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
