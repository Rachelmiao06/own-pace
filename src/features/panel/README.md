# panel
The FlowQ card on the YouTube page (v2), matched to the mockup Rachel approved on 2026-12-02 (look: `docs/BLUEPRINT.md`, Look).
Loading: right after the switch goes on, the card shows a picture slot in a soft `--op-surface` circle, then "Reading the video" with three softly blinking dots (still under `prefers-reduced-motion`) and "Finding the moves · the video keeps playing", while the video keeps playing. The slot holds the card's seated stick figure as a still placeholder until illustrated stretching art is made; to swap it, set `loadingArt.animated` (the looping animated image) and `loadingArt.still` (its static hero frame, shown under `prefers-reduced-motion`) in `content.ts`. There is no minimum display time; the moves fill in as soon as the cutter has a list (see `src/features/moves/README.md`), within about 0.7 s on a normal connection and at once from the cache on a second visit.
Off: only a small "FlowQ" pill with the switch, pinned inside the video player's top-right corner (`#movie_player`, so it stays there in fullscreen), left of YouTube's own top-right buttons; the widest gap seen is kept so the pill does not jump when YouTube hides its buttons, and it is measured again on resize and fullscreen. Clicks on it never reach the player. If the player is not built yet the pill stays hidden and the card looks again every 0.5 s.
On: the card floats over the page (inside the fullscreen element in fullscreen). A header with the video's cover (length on a badge), the creator and "20 min · 12 moves"; at a hold a teal disc with a stick figure, the move name, "Waiting for you · 0:07", a pink "Next: <move> →" button (one line; a long name ends in an ellipsis, the full name is its accessible label and tooltip) and "Again" under it; while playing the move name, "Move 4 of 12 · about 18 min left" with one slim bar, and Hold longer / Repeat move / Next move as quiet words (see Card clarity below); under a hairline, three rows of the move list (stick figure, name, time, check mark when done, the current move in soft pink) and an "All moves" text button under the list that opens the rest. A 1.5 s tag acknowledges the last command. Clicking the header folds the card to its header; dragging it moves it. In a narrow window (YouTube's one-column layout), when the card would lie on the player, it folds itself while a move plays (one slim strip: "Plank · Move 4 of 12") and opens again at a hold, Ready or Done; a click on the header opens it for that move (issue 124). It only draws `PanelViewV2` and reports clicks.
Header data comes through the view: `videoId`, `author`, `duration` (optional fields on `PanelViewV2`) and the move count. The cover is an `<img>` from `https://i.ytimg.com/vi/<id>/mqdefault.jpg`, built only from a valid 11-character id; if it fails to load it is hidden and the text moves left. No extension permission is needed for it (the manifest is unchanged).
Optional controls are off unless the caller asks for them, so nothing on the card does nothing: `mountPanelV2(handlers, { features: { extraCommands, paceModes, speed, voice, session } })`, each `false` by default. Which parts show is decided by `cardParts()` in `view-v2.ts` (unit tested). `src/content/index.ts` mounts it with no features: the v1 player has only next, again and jump.
Files: `panel-v2.ts` (draws, `mountPanelV2`), `view-v2.ts` (words, header and visible parts, unit tested), `progress-view.ts` (progress words, time left and the bar, unit tested), `view.ts` (time format, list fingerprint, drag clamp), `timeline-view.ts` (the timeline's stages and geometry, unit tested), `font.ts` (Geist and IBM Plex Mono faces), `content.ts` (all copy and settings), `panel-v2.css` (only token values from `src/shared/tokens.css`).
Font: Geist 400, 600, 700 and IBM Plex Mono 500 (the countdown's digits), latin, in `public/fonts/` with their licences (`OFL-Geist.txt`, `OFL-IBM-Plex-Mono.txt`). The build (`scripts/build.mjs`) inlines the four woff2 files into `content.js` as data URLs, so no `web_accessible_resources` entry is needed and YouTube's page makes no font request. Chrome ignores `@font-face` inside a shadow root, so `font.ts` adds the faces once to the page head (`<style id="flowq-font-faces">`, removed when the card is destroyed). The extension's own pages load the same files through `fonts/fonts.css`.
(The 2026-12-02 font check was for DM Sans, which is gone.)
Unverified: as a loaded extension; the off pill in fullscreen and during an ad with the current build; dragging; keyboard-only use and screen readers; prefers-reduced-motion; a cover that fails to load.
Known limit: the same command twice in a row (Again, Again) is acknowledged only once, because `PlayerStateV2.lastCommand` has no counter.

## Edit my version (issue #18)
The move list on the card is the edit list for "my version" of the video. Each row: a drag grip on the left, the stick figure, the name, small tags on changed rows (`talk`, `0.85×`, `copy 2`) and the time. Clicking a row opens its settings: a speed slider (below), "+ Copy" (a copy right under it), Remove (Delete copy on a copy) or Put back, and Play from here. Removed rows stay in the list, faded and struck through. Drag a row by its grip (a pink line shows where it lands; the list scrolls near its edges), or focus the grip and use the up and down arrows (YouTube does not get those keys; the move is read out). "Reset to original" under the list acts at once and offers Undo (see Card polish below). With every move removed, the card says so and keeps the list.

**Speed slider (issue #37).** The open row's speed is a slider from 0.5× to 1.5× (the range and step come from the edit feature's `content.ts`), with the value next to it ("0.85×") and a small "Reset to 1×" link when it is not 1×. A small mark on the track is 1×. Dragging moves in 0.01 and rounds to the 0.05 step; a drag within 0.04 of 1× snaps to 1× (`editCardSettings.speedSnap`), so 0.95× and 1.05× can still be reached. The speed is saved when the drag ends (only the value text changes while dragging), and a mouse drag gives focus back to the page. Arrow keys move one step (YouTube does not get them; the new speed is read out), Home and End go to 0.5× and 1.5×. The decisions are in `speed-view.ts` (unit tested); the DOM is in `edit-list.ts`, so the home page's class builder has the same slider. Checked 2026-12-03 in Chrome for Testing with the extension loaded (YouTube muted): three Left arrows set Part 2 to 0.85×, its tag said 0.85×, and during that part the video's `playbackRate` read 0.85 with `preservesPitch` on; on the home page's class builder, arrows and the reset link worked, the class total moved with the speed, and real mouse drags snapped to 1× near the middle and saved on release. Screenshots in `docs/screenshots/speed-slider/`. How it sounds at 0.85× is unverified (nobody listened).
(Since 2026-12-05 the gear turns the whole card into "Playback settings": Back, ×, two groups of switches, "All settings"; see docs/DECISIONS.md.) "⋯" in the header opens two quiet switches: Wait for me (off by default; on, the card shows the waiting disc and the pink Next after each part) and Mirror video. Both are saved.
- `edit-view.ts`: rows, tags, states, "changed", the note, where a drag lands (pure, unit tested in `edit-view.test.ts`).
- `my-version.ts`: applies an `EditAction` with the edit engine, a fresh version (talk removed) and reset (pure, tested).
- `edit-list.ts`: draws the edit list and reports actions (DOM).
- `controller.ts`: per video, loads my version (`loadVersion`), plays `playOrder(...)` with one `createSegmentPlayer` (edits change its list with `setSegments`), attaches the keys, applies and saves edits, keeps the two switches and the mirror. The only panel file that imports other features, through their `index.ts`. The card's "now", dots and "10 moves" follow the play order.
Checked 2026-12-02 on a real YouTube video (vNyJuQuuMC8) with the built `dist/content.js` injected into the page and `chrome.storage.local` stood in by the page's localStorage (not a loaded extension): talk intro removed and skipped; two moves removed and skipped; a "+" copy played in its place; a pointer drag and keyboard moves; Downward dog at 0.75×; the same version after a reload; an edit while playing kept the place; wait-for-me off flowed, on held with the disc and Next (click and Space); mirror on and off; switching off removed the mirror; the "left out" note; reset; every move removed. Screenshots in `docs/screenshots/edit-widget/`.
Unverified: as a loaded extension (real `chrome.storage`); screen readers; touch; an ad at switch-on (the player ignores ads, so the first jump past a removed intro can be missed; seen once, playback's to handle).

## Wired features (issue #27)
The card now carries everything that was merged but not shown: +15 s, the spoken cue, sharing, the practice log,
music and classes. Big buttons stay as they were; the new things are quiet words or sit behind "⋯".
- **+15 s**: a third quiet word next to Again and Next while a part plays (and in the countdown it made), and the
  L key. It shows only when `longer()` can act (Wait for me off, not the last part). The extra time shows as a small
  "+0:12" under the move name; the countdown at the end says "A little longer" with the pink Next to go on at once.
- **"⋯"**: Wait for me, Mirror video, **Spoken cues** (on by default, as playback decides; saved as
  `ownPace.cues`), **Music** (with Calm / Warm / Focus under it while on), then two text links: **Share my
  version** (copies `shareUrl`, says "Link copied") and **Add to class** (a short list of classes plus "+ New
  class"; says "Added to <name>").
- **A shared link** (`#unrush=` with this video's id) switches FlowQ on by itself and asks once, as a quiet line,
  "Use the shared version? Yes / Keep mine" ("No thanks" when there is no version of my own). Nothing changes
  without Yes. Either answer takes the code out of the address (`history.replaceState`), so it is not asked again.
  A shared version equal to mine is not asked about.
- **Practice log**: playing time is counted once a second (only while the video really plays). When the version
  ends (after at least 30 s of playing) or FlowQ is switched off or the page changes (after at least 60 s), one
  entry goes to `recordPractice`: minutes (whole, at least 1), moves done (all when finished, else the parts before
  the furthest reached) and the total.
- **Music**: the saved choice comes back when FlowQ is switched on (that click lets the page make sound); the
  switch and the mood are saved through `setAndSaveMusic`. It is lowered (`duckMusic`) under every spoken line,
  cue or hold. Switching off or leaving the video calls `stopMusic`. If the browser still keeps it silent, the
  switch's hint says "Music starts when you click or press a key".
- **Classes**: a video opened from a class (`#unrush-class=…&i=…`, or the saved run) switches FlowQ on by itself and
  shows "Video 1 of 2 · Next: <title>". When the version ends, the disc shows "Next video in 0:30: <title>" with
  a pink **Skip rest** and a quiet **Stop**; at 0:00 the next video opens with the class in its address. Stop forgets
  the run and takes the class out of the address. The class item's title, creator and length are filled in from the
  open page.
- **End guard**: on the last part the video is paused 1.5 s before its own end. A last part that ends at the video's
  end never reaches its end point in the segment player, and YouTube counts a video paused within about 0.5 s of
  its end as ended and autoplays another video, which ended the class. The guard counts as the version finishing.
- **My versions list**: each save also writes a small entry (`ownPace.myVersions`: title, creator, length,
  changed-moves count, how long my version plays) for the home page, because a saved version has no title.

Files: `wiring-view.ts` (pure: when +15 s shows, the extra words, the notices, practice counting, changed-moves
count; tested in `wiring-view.test.ts`), `my-versions.ts` (the list above; tested), `class-run.ts` (the rest and
the next video; tested with fake timers), `session-start.ts` (does this page switch on by itself; tidies the
address). `controller.ts`, `class-run.ts` and `session-start.ts` are the panel files that use other features, only
through their `index.ts`.

**Checked 2026-12-02 with the built extension really loaded** (`dist/` in a headless Chromium for Testing,
`--load-extension`, `--mute-audio`, a normal Chrome user agent; YouTube muted, our speech recorded instead of
spoken, our Web Audio sent to a meter, nothing through the speakers), on vNyJuQuuMC8 and uC2Q6KynZi8: +15 s showed
"+0:15", held 15 s at the end ("A little longer", counting down) and went on by itself; the cue "Next: Volcano pose
and fold" was given; Music switched on by a real click (meter RMS about 0.003), changed mood, and fell to 0 after
switching off; Share copied a `#unrush=` link; Add to class made "My class"; switching off after a minute logged a
practice; opening the shared link asked, Keep mine left my version alone, Yes replaced it; a two-video class started
from the home page rested 30 s and opened the second video, which switched on with "Video 2 of 2". Screenshots in
`docs/screenshots/wiring/`.

**Not verified:** in Rachel's own Chrome (signed in, real profile); how the music and the cue sound next to a real
teacher (nobody listened); the music carrying on into the next class video — opening it is a full page load, so the
music stops and, being on, starts again on the new page, waiting for a click or key if the browser keeps the page
silent (seen as "waiting" only in theory here: the test browser let it run); Skip rest and Stop clicked on YouTube
(covered by unit tests; the rest was left to run out); a class video with an ad at the start; screen readers.

## Card polish (issue #30)
Each necessary jump should feel like a calm breath, not a glitch.
- **The "Next" moment.** While the segment player's `transition` is set (about 1 s after a real jump starts, while
  YouTube loads), a quiet layer covers the playing screen: the next move's stick figure, a small "Next" and the
  move's name in bold. It fades in and out over `--op-duration` (no fade with `prefers-reduced-motion`), keeps its
  words while fading out, and has no spinner and no flashing. A long name ends in an ellipsis, like the pink Next.
  It is hidden from screen readers: the move name under it is already read out when the move changes.
- **The skipping line.** While `skipping` is set (a removed stretch under 10 s passing at 4x, muted), the dots give
  way to one muted line: "Skipping Plank…" (the removed move in that gap), "Skipping the talk…" (only talk there) or
  "Skipping a short pause…". A jump's moment wins over the line; neither shows in a hold or after the end.
- **`setSegments` after an edit.** The controller keeps one segment player per video and calls `setSegments` with
  the new play order after every edit, an Undo or the shared version. The part playing carries on (its hold and
  countdown too) and the video is not moved; only removing the part that is playing moves on.
- **Undo instead of confirm.** Remove, Delete copy and Reset to original act at once and show "Plank removed ·
  Undo" ("Copy deleted", "Back to the original") for 5 s (`undoSettings.undoMs`). Undo puts the version before it
  back (through `setSegments`) and says "Undone". Any other edit or notice ends the chance to undo. While the card
  still asks "Use the shared version?", that question stays and no Undo is offered (Put back still works).
Files: `moment-view.ts` (pure: the moment, the skipping words, the Undo words; tested in `moment-view.test.ts`);
`panel-v2.ts` draws the layer and the line; words in `content.ts` (`momentContent`, `undoContent`).

**Checked 2026-12-02 with the built extension really loaded** (headless Chromium for Testing, `--load-extension`,
`--mute-audio`, YouTube muted; nothing through the speakers), on vNyJuQuuMC8:
- A real jump (Low lunge removed, Volcano pose → Cat-cow): the moment faded in during the 0.3 s before the seek
  (opacity 0.15 → 1 over about 0.2 s), stayed while the video landed at 532.4 s, and faded out about 1 s later.
- Remove while playing: the video went on (55.15 → 55.87 s in 0.4 s, not paused), "Low lunge and stretches removed ·
  Undo" showed; Undo brought it back with no jump ("Undone"); left alone, the notice went after 5 s and the move
  stayed removed. Reset to original showed "Back to the original · Undo".
- The skipping line: no real video gives a removed stretch under 10 s (every move is at least 10 s from chapters,
  at least 15 s from captions or AI), so for this check one synthetic 8 s chapter ("Breathe", 6:27–6:35) was added to
  YouTube's own chapter response in the test browser. With it removed, the video ran at 4x from 387.1 s, the card
  said "Skipping Breathe…" in place of the dots, and at 395.0 s it was back to 1x with the dots.
Screenshots in `docs/screenshots/card-polish/`.

**Not verified:** in Rachel's own Chrome; how the moment feels to a person (only measured); reduced motion (CSS
only, not run); screen readers; removing the part that is playing (playback moves on softly, unit tests only);
an edit during a hold or the +15 s countdown on YouTube (unit tests in playback only).

## Toolbar popup (issue #34)
`toolbar.ts` answers the toolbar popup (`src/pages/popup/`): it sends `POPUP_MESSAGE` to the active tab; on a video page the content script replies `{ on, title }` and, when the message carries `set`, flips the switch first through the same `onToggle` as a click on it, so the popup and the switch on the player always agree. Pages without a video reply null. The title is the tab title without YouTube's "(3) " count and " - YouTube". Known difference: switching on from the popup does not unfold a card folded on an earlier video (the on-video switch does).

## Card clarity (issue #38)
Rachel could not tell what "+15 s", the "+0:15" badge, the rows of dots, "Again" and "Next" meant. Now, while a move plays:
- **Progress in words and one slim bar** in place of the dots: "Move 4 of 12 · about 18 min left". The time left is
  worked out from the play order with each move's speed applied (a move at 0.75× counts longer), plus any extra hold
  already asked for, rounded to whole minutes ("under a minute left" at the end). The bar is time played over the
  whole play order. The controller draws again when the words or the bar (in steps of half a percent) would change.
- **Controls that say what happens**: "Hold longer" with a small "+15 s" hint, "Repeat move", "Next move". Each has a
  tooltip and an aria-label of one plain sentence ("Pause 15 seconds longer at the end of this move, then go on",
  "Play this move again from its start", "Skip to the next move now").
- **The badge** after Hold longer says "Holding 15 s longer" and counts down in the hold it makes; that hold shows
  only the badge (no "A little longer" line). From a minute on it reads "Holding 1:15 longer".
- The move name is a little larger while playing (`calc(var(--op-size-lg) * 1.15)`, about 30 px), the one focal point.
Files: `progress-view.ts` (pure: `secondsLeft`, `totalSeconds`, `describeProgress`; tested in `progress-view.test.ts`);
words in `content.ts` (`progressContent`, `cardContent`, `wiringContent`).

**Checked 2026-12-03 with the built extension really loaded** (headless Chromium for Testing, `--load-extension`,
`--mute-audio`, YouTube muted; nothing through the speakers) on vNyJuQuuMC8: "Move 1 of 11 · about 21 min left" at
the start, "Move 4 of 11 · about 13 min left" with the bar about a third full after three Next move clicks; Hold
longer showed "Holding 15 s longer" and, in the hold at the move's end, "Holding 12 s longer" counting down; the three
buttons carry their sentences as `title` and `aria-label`. Screenshots in `docs/screenshots/card-clarity/`.

**Not verified:** in Rachel's own Chrome; whether a first-time user now understands every control (nobody new has
tried it); reading the move name from 2 metres (only the size was raised); screen readers; reduced motion (CSS only).

## Ads (issue #47)
Rachel's rule: whenever FlowQ cannot do something because of an ad, the card says so in plain words.
- While the segment player's state has `ad: true`, the card shows one line in place of the move name, the progress
  line and the Next / Repeat / Hold longer buttons (which could do nothing then): "An ad is playing. Your practice
  starts when it ends." before the practice has begun, "…carries on when it ends." in the middle of it. No line
  once my version has finished. Words in `content.ts` (`wiringContent.adBeforeStart`, `adInMiddle`); the decision is
  `adMoment()` and `adLine()` in `wiring-view.ts` (pure, tested).
- The moves load during an ad as always, and the list stays on the card and can be edited: the ad is time to get
  my version ready. The edit is saved at once and played when the ad ends.
- During the ad the controller takes the mirror off (an ad is never flipped) and stops the music; both come back
  when the ad ends. Switching Mirror or Music on during an ad saves the choice and applies it after the ad.
- Ad time is not counted as practice, the time-left line keeps its last real number, and the end guard on the last
  move ignores the ad's clock.

Checked 2026-12-03 with the built extension loaded (muted), screenshots in `docs/screenshots/switch-and-ads/`: a real
pre-roll at switch-on (line shown, moves in 0.7 s, a row dragged during the ad, the first move after Skip); a real
pair of mid-rolls at a jump (line shown through both, not mirrored, music at 0 on the meter, then the right move
with mirror and music back); a simulated mid-roll during a slowed move. Unverified: screen readers; an ad during a
class rest; in Rachel's own Chrome.

## A truthful list (issue #54)
Each detail on the card says what is true for my version, and a detail that could not be made true was removed.
- **No done ticks.** "Everything above the current row is done" was false after a drag or a scrub. The current row is
  highlighted and the progress line says "Move 16 of 39".
- **A row shows how long it plays** (its stretch of video at its own speed: a 1-minute move at 0.75× says 1:20), not
  where it sat in the original video; those times ran out of order as soon as a row was moved. The home page's
  class builder uses the same rows, so it shows lengths too.
- **The header's length is my version's** (removed parts out, copies in, speeds applied): "38 min · 41 moves" next to
  "about 36 min left". The badge on the cover keeps the video's own length.
- **A copy is tagged "copy"**, with no number: after a drag, "copy 2" could sit above its original.
- **"Done"** at the end, not "Class done" (most of the time it is one video).
- **The "Next" layer** no longer shows the old name through itself: the words under it are hidden the moment it
  starts and come back when it has faded out (`.stage.is-moment` in `panel-v2.css`).

Checked 2026-12-03 in the loaded extension, screenshots in `docs/screenshots/quiet-cues/`: after a copy, two drags and
a speed change the rows read "1:23 · 1:37 copy · 1:37 · 1:39 0.75×", the header "38 min · 41 moves", no tick
anywhere; during a jump the layer was at 44% while the name and progress line under it were already hidden; the end
said "Done". Not changed here because the files are outside this PR's fence: the home page's tagline "The video
waits for you." (`public/home.html`), the extension's description (`public/manifest.json`), and the double practice
entries after switching off and on (`src/features/log/`).


**Better moves from the AI cut (2026-12-03, #57).** When the cutter's better list replaces the quick one, the card says "Better moves are ready" for 5 seconds (`startMyVersion`'s `betterCut`). When the video has saved changes, nothing is replaced: `offerNewCut` shows a quiet line that stays, "Better moves are ready. Using them clears your changes to this video." with "Use the new cut" and "Keep mine" (`newCutNotice` in `wiring-view.ts`); the entry point clears the saved version only after the yes. A shared-version question comes first; the new cut then waits for another visit.

**Remaining QA problems (2026-12-03, #59).**
- **Fullscreen:** the card never lies on the teacher. In fullscreen it is a small chip in the player's top-right
  corner ("Show moves" and the switch, left of YouTube's own buttons). "Show moves" opens the card over the picture;
  a click on the card's header puts it away again. Every fullscreen starts with the chip. Leaving fullscreen
  brings the card back as it was.
- **The off switch and the chip fade with YouTube's controls.** YouTube marks its player with `.ytp-autohide`
  while its controls are hidden (mouse resting); the pinned switch then fades out and lets clicks through, and
  comes back when the mouse moves. It stays while the mouse is on it or a key has focus in it. So nothing of
  ours stays on the picture's corner (a teacher's countdown ring sits there on some videos). This replaces
  "the off pill is always shown" above. If YouTube renames that class the switch simply stays visible.
- **YouTube's error screen:** while the player shows its own error ("Something went wrong"), the card shows one
  line, "YouTube can't play this video right now. Reload the page to try again.", in place of the move and its
  buttons; the list stays. Looked at once a second (`playerErrorShowing` in playback); the time is not counted
  as practice. It goes when the error does.
- **No stick figures** (Rachel, 2026-12-03). Rows are grip, name, how long it plays, tags; the waiting state and
  the "Next" layer show words only. `figures.ts` is deleted. The loading art stays.
- **Hidden extras** (`featureFlags` in `src/shared/flags.ts`, all off): music, Share my version, Add to class and
  the class flow, the practice log, Hold longer. "⋯" holds only Wait for me, Mirror video and Spoken cues; the
  playing card shows the move name, the progress line and bar, and Repeat move / Next move.

Checked in a loaded extension (Chrome for Testing, headless, muted): the fade (opacity 1 with the mouse moving, 0
after it rests, 1 while it rests on the switch), the chip in fullscreen and the card opened from it. **Simulated, not seen for real:** the error line (a `.ytp-error` box put into the player by
hand; YouTube's real error could not be provoked). **Unverified:** Rachel's own Chrome and a real screen's
fullscreen (headless fullscreen is 800 × 544); the chip and the fade with keyboard only.

**New look and the timeline (2026-12-03, #62).** The look of `docs/design/reading-cutting-ready.png`, with "+15 s"
left out (hidden) and no stick figures:
- Header: cover, the creator and my version's length ("6 min"), "⋯", the switch. No badge on the cover.
- The move name on the left and "0:24 left" on the right: what is left of this move, digits in IBM Plex Mono.
- **The timeline** (`timeline-view.ts`): the whole of my version, a tick where each part starts (by playing length,
  speed applied), the played part in the gradient from the start up to the playhead. Each part is a button over the
  track: a click plays it (`onJump` → `jump()` in the controller). "Move 4 of 12 · about 18 min left" and its bar
  are gone: the timeline says where you are.
- **Loading is the same timeline:** Reading ("Reading the video", "Finding where each move starts…", a short band in
  the gradient sliding along the empty track), Cutting (only while a first cut is on the card and Gemini makes a
  better one: "Cutting into moves", "Refining move boundaries…", the first cut's ticks appear one by one), Ready.
  The buttons are greyed until Ready; a cut that is ready at once goes straight to Ready. Reduced motion: no band,
  ticks at once. The timeline sits at the same height in all three. The stretching-figure art is no longer on the
  card (its files stay in `public/art/`).
- Buttons: Repeat (grey), the primary "Next: <next move> →" (cut with an ellipsis, the full name in its label) and the
  list icon. The list of moves sits behind the icon; "All moves" is gone.
- No moves: the line says what would help (`noMovesMessage` in `content.ts`): a Gemini key, reached from the toolbar
  icon's Settings link, when none is saved; the daily limit or "try again later" when one is.
Checked in a loaded extension (headless, muted): the three states, recorded with a throttled connection and a fake
Gemini key whose requests were failed in the browser (never sent): `docs/screenshots/timeline/`.
**Unverified:** Rachel's own Chrome; the chime by ear.

**The move list (2026-12-03, #65, simplified in #68; reference `docs/design/move-list.png`).** A row is: six dots
(a hint that it drags, not a control), the name (with its talk or copy tag), how long it plays (mono), a speed chip and
"⋯". The current move's row is pale pink (`--op-current`); there is no play icon. An unchanged list is just names and
lengths: the chip shows only when the speed is not 1× ("0.85×") or the row is hovered or focused.
- **Click anywhere on a row** (but the chip and "⋯"): that move plays from its start now (`play` → the segment player's
  `jumpTo`). A removed row plays nothing.
- **Drag anywhere on a row:** press and move more than 5 px (`editCardSettings.dragThresholdPx`); less is a click.
  Since 2026-12-05 the drag is springy, cute and jelly-like (Rachel: it is the product's key experience). One
  spring language (`spring.ts`, values in `editMotion` in content.ts), stepped every frame by edit-list.ts:
  - **Pick-up:** the row grows to 1.04 with a quick squash (flattened for a moment, then springs up), becomes a small
    card of its own (page colour, round corners, `--op-shadow-lift`); the cursor is grabbing.
  - **Follow:** the row follows the pointer 1:1, kept inside the list's height. It hangs from the grab point: it tilts
    with the pointer's speed (at most 3°, the far end trails) and stretches a little along the drag, then wobbles once
    when the pointer stops. Positions are measured once when the drag starts, so no frame reads layout.
  - **Make room:** when the lifted row's leading edge (its top going up, its bottom going down) passes another row's
    middle, that row springs out of the way with a slight overshoot; the gap shows where it lands. (Until 2026-12-05
    its own middle decided, and a row dragged to the very top landed 2nd: every row after the first is 1 px taller.)
  - **Drop:** the row springs into the gap and lands with a small squash and bounce while the shadow fades; then the
    order is saved and "Move reordered · Undo" shows. Escape, or the browser taking the pointer, springs everything
    home. A hidden tab (no frames) still finishes the drop after `settleTimeoutMs`.
  - **Edit moves on and off:** the grips slide in from the left and ⋯ (or Restore) from the right, the names move
    over, one row a moment after the other (`staggerMs`). A new copy springs open; a skip's strike draws on the same
    spring (a CSS `linear()` easing made from it, `springEasing`).
  - **Edges:** near the list's top or bottom it scrolls, faster the closer the pointer gets to the edge (at most 6 px a
    frame).
  - **Reduced motion:** no scale, tilt, spring or sliding: rows jump to their places, the drop is saved at once, and
    Edit moves switches without the slide.
  After a drop "Next: <name> →" changes at once, the current move plays on (`setSegments` keeps it), the list keeps
  its scroll (it re-centres only for a new current move, not for a reorder), and the new order applies when the current
  move ends. How: the press listens on the window in the capture phase (the card's host stops `pointerup` from bubbling
  out to YouTube; a window capture listener runs before that), captures the pointer only once it is a drag (so a click
  stays a click and the click after a drag is swallowed), blocks the browser's own `dragstart` in the list, and holds
  list rebuilds until the drop. Touch: a drag from the six dots (`touch-action: none` there); elsewhere a touch
  scrolls the list.
- **Keyboard:** Tab reaches each row; Enter plays it; Alt+↑ / Alt+↓ moves it one place (read out, focus stays on it,
  YouTube does not get the keys). A removed row stays focusable (`aria-disabled`) so it can still be moved.
- **Speed chip:** an anchored choice with 0.75×, 1× and 1.25× and a slider in 0.05× steps (keys too), the value shown
  while adjusting. The current move takes a new speed at once without a seek; another move when it starts.
- **"⋯":** Duplicate move (the copy appears right below) and Remove move (Undo; Put back on a removed row, Delete copy
  on a copy). Arrow keys move through the menu, Escape closes it and gives focus back.
- Menus and the speed choice float in a layer over the list (`layer` of `createEditList`), anchored to their row and
  opening upward when there is no room under; nothing in the list moves when one opens. A press elsewhere, a scroll of
  the list or the start of a drag closes them.
- Notices ("Move reordered · Undo", "Removed · Undo", the cut questions) are a toast at the bottom of the card.
- The switch stays near-black when on, not pink. "+15 s" stays hidden.
Logic in `edit-view.ts` (`isDrag`, `pressOutcome`, `altArrowMove`, `autoScrollStep`, `slotOffsets`, `liftedIndex`,
`grabLever`, `liftPose`,
`clampShift`, `dropIndex`, `rowMenu`,
`menuAction`, `speedChip`), `spring.ts` and `moment-view.ts` (`undoText`), unit tested.
Checked 2026-12-03 in headless Chrome for Testing (muted, no window) with the built extension loaded, driving real
mouse and key input through CDP `Input.dispatchMouseEvent` / `dispatchKeyEvent` (press, 60 moves a second, release;
not synthetic DOM events) at a human pace (250 ms hold, 1.8 s drag), on YouTube video vNyJuQuuMC8: a press with 3 px of
movement on a row's name played that move; a drag by the name (not the handle) moved the row two places, Next changed
at once, the toast said "Move reordered · Undo" and the playing move went on from 225.1 s to 230.3 s with no seek; Alt+↑
twice moved a focused row two places, kept focus and was read out; Enter played it; the chip showed on hover and stayed
at 0.85×; "⋯" offered Duplicate and Remove; a drag by the name in fullscreen (card inside the fullscreen element) moved
the row. Before the change, the same input dragged by the handle worked outside the player and in fullscreen, and a
press-and-drag on the name did nothing. Frame times during a 3 s drag with auto-scroll (requestAnimationFrame intervals
and long-animation-frame entries, nothing recording): 445 frames, all 16.7–16.8 ms (60 fps), no long frames; the
same with the CPU slowed 4×. With reduced motion emulated: no scale, no transitions, the drop saved at once.
Screenshots (`simple-*`) and `drag-physical.gif` (recorded from a CDP screencast): `docs/screenshots/move-list/`.
**Unverified:** Rachel's own Chrome with a real mouse or trackpad (OS-level mouse events could not be posted from this
machine without Accessibility permission); touch; a screen reader by ear.


**Card rows and Ready before Playing (2026-12-03, #96; design `docs/design/move-rows.png`).** Replaces the ⋯ row
menu and the big Repeat / Next move buttons.
- A row, one line: six dots, the name (up to two lines when long, then an ellipsis; the whole name on hover and in the label), a quiet
  "Copy" on a copy, the length, the speed chip (always shown, 1× too), + and − (28 px targets). The length has its
  own column, so lengths and speeds line up down the list whether or not a row says "Copy".
- **+** puts an independent copy right below: same move, same speed, "Copy". Drag it anywhere, play it, give it its
  own speed, its own + and −. The video does not move. "Squats copied · Undo".
- **−** on a move from the cut skips it: struck through, Restore in place of its controls ("Squats skipped · Undo",
  "Squats restored · Undo"). On a copy it removes only that copy ("Copy removed · Undo").
- **Speed:** the chip opens the speed choice; the move playing takes the new speed at once, no seek, "Squats at
  0.85× · Undo" once (a run of slider steps on one row is one change).
- **Undo** reverses only the latest edit (a +, −, Restore, reorder or speed change). Edits change this practice
  only. Beside the list icon: "Unsaved changes · Update preference" (or "Set preference" when none is saved);
  only that click makes the order the default.
- None of the row's controls plays or seeks; a press on the name (or elsewhere on the row) plays that move, a drag
  moves the row.
- **Ready:** after the switch (or a saved preference loading, or My Week's Set up) and the cut, the card stops at
  Ready: the first move's name, "Ready · the video waits for Start", a dark Start button, the list editable, the video
  paused (an ad is never paused: the pause waits for it to end). Start begins at the first move of the order as it is
  then. A click on a move name or a timeline part starts that move at once, from Ready or while playing. YouTube's
  own play more than 2 s after Ready begins my version where the video is (`segmentSettings.readyHoldMs`). A video
  started from My Week (Start on YouTube, Next video) skips Ready and plays from its first move.
- **While playing:** "Up next: <move>" under the move name, from the play order (so it follows a reorder). A reorder
  keeps the current move and its time; when it puts a move before the current one, the notice offers "Restart from
  first move" next to Undo (8 s); only that click seeks back, to the first move of the new order.
- **No big Repeat / Next move buttons.** With Wait for me on, a small round play control ("Next move: Low lunge")
  shows only while the card waits, and goes on to the next move.
Logic: `segment-player.ts` (`ready`, `begin`, `isReady`), `edit-view.ts` (`rowButtons`), `view-v2.ts`
(`upNextText`), `preference-view.ts` (Unsaved changes), `controller.ts` (Ready, Restart, Undo); unit tested.
Checked 2026-12-03 in headless Chrome for Testing (`--headless=new`, `--mute-audio`, no window) with the built
extension loaded and real CDP mouse and key input, on `JhzUnwii3MU` (A, B, C = its first three moves):
- Ready: the video paused, Start shown, no row current. Reordering to B, A, C kept Ready; Start began at B (136.6 s).
- Playing: a click on A's name played A; reordering to B, A, C kept A at its time (34.4 → 35.0 s), "Up next: C",
  and the notice offered Restart from first move, which started B.
- + on B gave a copy right below with the same name and speed and "Copy", no seek; a real mouse drag put the copy
  below A, and after A the copy played next ("Up next" named it). − on the copy removed only it (Undo brought it
  back); − on C struck it with Restore, Restore brought it back. The line said "Unsaved changes · Save as
  preference".
- After Save as preference and a reload at `&t=200`: Ready, paused at 200 s, "Using your preference", Start; Start
  began at B.
- Found on the way: on a load with a pre-roll ad, Ready paused the ad and YouTube paused again after it; now Ready
  waits for the ad to end before pausing (unit tested; the ad case was not met again live).
- Earlier the same day (before Ready): Wait for me showed the small play control only while waiting and it went on
  to the next move; an old preference with moved copies at their own speeds loaded and played in its saved order.
Screenshots: `docs/screenshots/row-controls/`.
**Unverified:** a My Week Start live (the code path is the one My Week used before, `startIndex: 0`); Rachel's own
Chrome with a real mouse; a screen reader by ear.

**Talk rows (2026-12-03, issue 104).** Nothing is skipped automatically: talk plays like any move, and − skips it
(struck, Restore). A talk row has a small neutral tag by where it sits in the video: "Intro" (before the first move),
"Talk" (between moves), "Outro" (after the last), with a one-line tooltip; the name stays as the cut gives it
(`talkKinds` in `edit-view.ts`). "Skip intro and talk" in ⋯ (`editCardSettings.skipTalkKey`, off by default,
remembered across videos) makes talk start struck on new versions and on Reset to original; the card follows the
switch at once only while it shows an unedited new version (or the plain cut this time). A saved preference keeps its
own skips. Checked 2026-12-03 headless (muted) on `JhzUnwii3MU` (a 32 s intro): the intro row said "Intro" and played
first; − struck it as an unsaved change and Restore brought it back; the switch was off in ⋯, turning it on struck the
intro at once without "Unsaved changes", and the next visit started with the intro struck and Start began at 34 s;
Restore still worked; a preference saved with the intro playing kept it with the switch on, and turning the switch off
left it alone. Screenshots: `docs/screenshots/talk-rows/`. **Unverified:** a video with Talk or Outro parts live
(unit tested); Rachel's own Chrome.

## Saved preference (Rachel's design, 2026-12-03)
Nothing is saved silently. Edits change only the practice on the card until the user saves.
- At Ready, a quiet line under the buttons offers **Set preference** (also with no edits: approving the cut; it was
  "Save as preference" before issue 128). Pressing it saves the version on the card (order, copies, removals, speeds)
  under `ownPace.version.<id>` and the home page's entry, and the line shows a small **My version** badge. Any later
  difference makes the button **Update preference** in the same place.
- Next visit (from YouTube or My Week) the saved preference plays at once: `src/content/index.ts` reads it first
  (`loadSaved`) and does not run the cutter, so no captions are read and Gemini is not asked. The moves come from
  the remembered cut, or from the preference itself. The line shows the **My version** badge with **Use original
  this time** (the plain cut for this practice; the preference stays) and, then, **Use my preference**.
- **Remove saved preference** in ⋯ removes it at once with Undo ("Preference removed · Undo"); the practice on the
  card goes on, and the next visit is a new video again.
- While a better cut is being made, unsaved edits count as changes: the card asks before the better cut replaces
  the list ("Better moves are ready. Using them clears your changes…").
- The options page's **speed for new videos** (`ownPace.newVideoSpeed`) applies to a fresh version only; a saved
  preference keeps its own speeds.
Files: `preference-view.ts` (pure: which words and controls; tested), words in `content.ts` (`preferenceContent`),
the line and the ⋯ item in `panel-v2.ts`, the state in `controller.ts`.
Checked 2026-12-03 in headless Chrome for Testing with the extension loaded (muted), on `Ef6LwAaB3_E`: nothing in
storage after an edit; Save stored it; a second edit showed Save changes and was not stored; a reload showed Using
your preference in 34 ms with the saved list, and no cutter request (no `player`, `next`, captions or Gemini
request after the switch, against `player` and `next` on a video without one); Use original / Use my preference;
Remove with Undo; after removal the video opened as a new one, at the options speed 0.9× (the options select was
set by script, not a real click). Screenshots in `docs/screenshots/save-preference/`.
Not verified: My Week opening a video; Rachel's own Chrome; screen readers.

**Follow-ups (2026-12-03, Rachel via coach).** A video with a saved preference switches on by itself when its page
opens and (since #96) waits at Ready for Start, which begins at the first move of the saved order; flipping the switch
by hand stops at Ready too. The move list is
open the first time a video is Ready and then keeps the list icon's last choice (`editCardSettings.listOpenKey`,
the card reports the icon as the `list` action). With a Gemini key the quick cut is Ready at once (`cutStage`); a
clearly coarser Gemini cut is offered as "Gemini found 6 moves · Use them / Keep these" (`newCutNotice(n)`; the rule
is `clearlyCoarser` in `src/features/moves/moves.ts`). Checked headless on `L0Ji6oTAovo` (four Gemini requests held
and failed in the test browser, a fake key, nothing sent: Ready with Next enabled after 0.73 s and the list open) and
on `Ef6LwAaB3_E` opened at `&t=100` with a saved preference (switched on by itself at the saved first move, list
closed as last left). Screenshots 9 and 10 in `docs/screenshots/save-preference/`.

**Finding the features (2026-12-03, issue 121).** Icon controls have short tooltips (`tooltip.ts`: 400 ms hover, at
once on keyboard focus, placed above the row or header so it stays visible; words in `tooltipContent`). + makes the
Copy row slide open and glow with "Copy added · Undo" (4 s); − draws its strike; a dropped row glows (`rowFeedback` in
`edit-view.ts`, drawn by `showFeedback` in `edit-list.ts`; reduced motion: no slide or draw). The first time a cut
finishes on a browser, a dismissible tip line sits at the top of the list (`hint-view.ts`, `ownPace.cardTipSeen`).
Settings in ⋯ each have a one-line description. Tested in `discover.test.ts`; headless screenshots in
`docs/screenshots/discoverability/` (1 tip, 2–6 tooltips incl. keyboard, 7–8 copy slide and glow, 9 strike, 10 ⋯).
Unverified: Rachel's own Chrome, touch, screen readers by ear.

## Clear preference, Schedule and My Week actions (issue 128)
- **Set preference** at Ready while nothing is saved; after the click a small **My version** badge (also on a later
  visit, with "Use original this time"); any difference shows "Unsaved changes · **Update preference**"
  (`preference-view.ts`).
- **Schedule this week** always shows; the picker adds another day (a new entry) or confirms the same day again.
- **View My Week →** always shows, an underlined link on its own line; with the next day from today beside it
  ("Fri, Dec 4") it opens My Week on that day with the card ringed, else on this week (`week-status.ts`).
- Timeline parts use the card's tooltip (below the timeline), not the native `title`; a tooltip goes on move change,
  redraw, scroll and pointer leave (`tooltip.ts`, `tipIsStale`).
Checked 2026-12-03 headless (`--headless=new`, `--mute-audio`) on `JhzUnwii3MU` with real CDP mouse input: Set
preference → My version badge (version stored); − on a row → Update preference; Update → badge again. Schedule this
week → Fri, Dec 4: "View My Week → Fri, Dec 4"; the link opened `week.html#my-week&date=2026-12-04&entry=…` with
Friday's card ringed. After a reload the card showed the badge, "Use original this time" and the date. From the card,
Sat and Sun were added as new entries; Friday again added none (3 entries). A timeline part's tooltip showed below
the timeline (tip top 334 px, timeline bottom 327, title bottom 268), went away on leaving the card, on a page scroll,
and when playback moved to the next move. Screenshots: `docs/screenshots/card-actions/`.
**Unverified:** "View My Week →" with no scheduled day opening this week (unit tested, not clicked live); Rachel's own
Chrome.

## Card eval fixes (2026-12-06, F3 F5 F6 F10)
From the overnight whole-journey eval (`docs/evals/2026-12-06-overnight/FINDINGS.md` on its branch).
- **A double press never undoes itself (F3).** `press-guard.ts` (pure, tested): the second click of a double and a
  repeat within `cardSettings.repeatPressMs` (400 ms) are ignored; keyboard presses (detail 0) always count. Used on
  Skip the talking, Edit moves / Done editing, Schedule, and each row's speed chip, Duplicate, Skip / Restore and ⋯
  (one guard per row and button, kept by the list, since rows are redrawn after each change).
- **Edit moves on a short card (F5).** While editing, the now-playing block is one line (name and time; tighter
  timeline and Start row), the notice moves into the list's box and floats just above it, and the drag's auto-scroll
  band is at most `dragScrollEdgeShare` (20%) of the list's height (`scrollEdgeBand` in `edit-view.ts`).
- **No fold under the pointer (F6).** `auto-fold.ts` (pure, tested): over the video the card folds only after the
  move has played `cardSettings.autoFoldDelayMs` (1 s), never while the pointer is on the card or Edit moves is open.
- **Picker on the next seven days (F10).** `schedule-days.ts` (pure, tested) replaces `pickerWeek` on the card.
Checked headless with `scripts/evals/walk-card-fixes.mjs` at 150% zoom (before/after in
`docs/screenshots/card-eval-fixes/`). Unverified in Rachel's own Chrome; touch double taps not tried.
