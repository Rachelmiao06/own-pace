# Unrush: blueprint (version 2)

Working name: **Unrush** (placeholder, chosen 2026-12-02; was "Own Pace"). Not trademark-checked. Two unrelated iPhone apps already use the name.

## North star
**Unrush cuts any YouTube follow-along video into moves automatically. You remove, repeat, reorder and set the speed of moves, save it as your version, and it plays that way, right on YouTube. Other tools make you mark timestamps by hand; we cut for you.**
(Rachel's wording, 2026-12-02.)
The core changed on 2026-12-02 from "the video waits for you" to "edit the video into my own version". Speed per move is part of the core. "Wait for me" stays as a toggle, off by default.

## The core: edit my version
On a YouTube video where Unrush is on, the move list (cut automatically by `src/features/moves/`) becomes editable:
- each move: remove (skipped when playing), repeat (x1, x2, x3), speed (0.75, 1, 1.25; default 1), and a handle to drag it to a new place;
- reset to original puts the list back the way it was cut;
- the edit, including each move's speed, is saved per video in `chrome.storage` and comes back next time;
- playing follows the edited list: removed moves are jumped over, repeated moves play again, moved ones play in their new place, and each move plays at its own speed.
This is a virtual edit: the video stays on YouTube; nothing is downloaded.

## Hidden for now (Rachel, 2026-12-03)
Rachel wants the simplest version first: the cut, the edit list (grip, name, how long it plays, tags; a row opens
the speed slider, + Copy, Remove, Play from here) and playing my version. "⋯" holds only Wait for me, Mirror video
and Spoken cues. These are built and tested but hidden behind `featureFlags` in `src/shared/flags.ts` (all off):
- **Background music:** no switch, never started.
- **Share my version:** no item; a link with a shared version is ignored quietly.
- **Classes** (the "one class from several versions" place below): no Add to class, no class builder, no
  next-video flow.
- **Practice log** ("your week"): nothing recorded, no history or "This week" on the home page.
- **Hold longer (+15 s):** no button, the L key is left to YouTube. Someone who cannot keep up mid-move will not
  reach for a button; more time is already the speed slider, + Copy and Wait for me.
The stick figures were removed, not hidden: Unrush cuts any exercise video, and the figures only knew yoga poses.
The home page is one line of what Unrush does, "Find a follow-along video", My versions and the settings link.

## Who it is for (first)
Segment B from the research: a regular who likes a specific teacher but needs more time than the video gives (stiff, tired, injured or just slower). Follows on a laptop, about two metres away, often facing the floor.

## The places
1. **On the video** (now): one switch and one small card on the YouTube page, where you edit and play your version. Works with no plan at all.
2. **One class from several versions** (step 3): chain several of your saved versions into one class that plays them in order. The paused branch `rachel/v2-session` (session page, queue, rest between videos) is the starting point.
3. **Your week** (later): classes placed on days.

## What made version 1 confusing, and the fix
| Confusing in v1 | Fix in v2 |
|---|---|
| Start, Off and Hide sound alike | One switch: off shows nothing else; on shows the card. Clicking the card header folds it to the header. |
| Space does three things you can't see | Space always means "go on": next when waiting, pause when playing. |
| Full move list always open, plus a "source" line | Card shows now, next and the timer. Three rows of the list sit under a hairline, with a figure per move; a round button opens the rest. |
| Pause after every move is fixed | "Wait for me" becomes a toggle, off by default (step 5). |

## Wait for me (step 5: a toggle, off by default)
- **Wait for me:** when on, pauses after each move until you say "next". Off by default since 2026-12-02; until step 5 the v1 behaviour (pause after each move) stays as it is.
- **Whole-video speed shortcut** (optional, step 5): sets every move to 0.75, 1 or 1.25 at once. Per-move speed in your version is the main control (the core).
- (The earlier three-mode idea, Wait for me / Flow / Just play, is folded into this toggle: toggle off = flow.)
Rest between videos in a class: default 30 s with a calm timer (step 3).

## Commands (step 4, with voice)
Each command does exactly one thing. Voice and keys trigger the same commands; voice adds no logic of its own.
Domains: **Moves** (where you are in the list), **Play/pause** (running or waiting), **Pace** (how much time you get), **Session** (what is in your class, remembered).

| Command | Key | Domain | What it does | Why it exists | Evidence | Strength |
|---|---|---|---|---|---|---|
| next | Space while waiting | Moves | go to the start of the next move | You decide when to move on; "too fast" is the top complaint | Yoga creator blog (candace-moore.squarespace.com, 2016); journey step 4 | Medium |
| again | A | Moves | replay the current move from its start | Missed the cue with head down; people rewind by hand today | Journey step 5; Yoga Anytime help centre; loop tools (LoopIt, Étude, Practy listings) | Medium |
| back | Left arrow | Moves | go to the start of the previous move | Way out of a wrong split or a "next" pressed too early | UX decision "the split will sometimes be wrong" (own reasoning) | Weak |
| wait | Space while playing | Play/pause | pause now and show "waiting for you" | Balance, water, phone; the only stop in Flow mode | Positioning note (replaces pause button); Voyceetube listing | Medium |
| go | Space after wait | Play/pause | carry on from the same spot | Resume without jumping ahead | Same as wait | Medium |
| longer | L | Pace | add 15 s of hold to this move, then continue | More time in a pose without managing the pause | Down Dog "Hold Length"; segment B; journey step 6 | Medium |
| slower / faster | - / + | Pace | change speed one step (0.75, 1, 1.25) for this video | Whole video too fast today | YouTube 0.75x workaround; Down Dog "Transition Speed"; Practy/Pracdance listings | Medium |
| skip | S | Session | skip this move now; in a session, leave it out next time | Painful, disliked, or chatter | Journey step 8 is an assumption | Weak |

Rules: "next" is for now, "skip" is for now and next time. "go" continues the same move, "next" starts a new one.
All evidence is secondhand (listings, one creator, a help centre, own experience). The Step 5 test counts which commands people actually use; a command nobody uses in a week is a candidate to drop.

Voice words (English first, Chinese synonyms optional): next/下一个, again/再来, back/上一个, wait/等一下, go/继续, longer/久一点, slower/慢一点, faster/快一点, skip/跳过.

## Look
**Replaced 2026-12-03:** the look is now `docs/design/reading-cutting-ready.png` (white card, near-black text and
button, colour only on the timeline, Geist and IBM Plex Mono; see DECISIONS). What follows is the earlier look, kept
for its history.

Warm rose with one pink pop: calm and grown-up, flat and inked. Matched to the mockup Rachel picked on 2026-12-02; where the mockup and the written words differ, the mockup wins. Every value lives in `src/shared/tokens.css` (the only place a colour, type size, weight, font, radius, spacing or timing is written; a test fails on any colour written elsewhere in `src/` or `public/`).
| Token | Value | Job |
|---|---|---|
| --op-bg | #F3E3D8 | card (sampled) |
| --op-surface | #E8D3CA | quiet areas (not in the mockup) |
| --op-line | #C7B7AC | hairline dividers (sampled) |
| --op-text | #2D1C19 | text, outlines, stick figures (sampled) |
| --op-text-muted | #6F6058 | secondary text, the switch track when off (sampled #786960 is 4.2:1, darkened to 4.8:1) |
| --op-accent | #D32E6D | the pink: switch on, the Next action, the current move (sampled; white on it 4.8:1) |
| --op-on-accent | #FFFFFF | text and the switch knob on the pink |
| --op-accent-soft | #EFCECB | the current move's row (sampled) |
| --op-calm | #88A39A | teal, only for the waiting disc (sampled) |
Type: `--op-font` DM Sans (bundled), `--op-size-lg/md/sm` 26 / 15 / 13 px, `--op-weight-regular/bold` 400 / 700. Shape: `--op-radius-card` 16px, `--op-radius-control` 10px, `--op-radius-thumb` 8px, `--op-outline` 1.5px. Spacing `--op-space-1..6` 4 / 8 / 12 / 16 / 20 / 24 px. Motion `--op-duration` 0.25s, `--op-ease` ease.
Flat fills, no gradients, no offset shadows, no clouds. An ink outline only on the card, the Next action and the waiting disc; hairline dividers everywhere else.
- **Off:** only a small "Unrush" pill with the switch, pinned inside the video player's top-right corner (inside `#movie_player`, so it stays in fullscreen), left of YouTube's own top-right buttons. The off track is dark so it can be found over any video.
- **Header (on):** the video's own YouTube cover (rounded, its length on a small dark badge), the creator in bold, "20 min · 12 moves" muted, the switch on the right (pink track, white knob), a hairline under it.
- **Waiting:** a filled teal disc with a thin ink outline and small dashes around the figure, the move name large and bold, "Waiting for you · 0:07" muted, one wide pink "Next: Low lunge →" button (a long name is cut with an ellipsis; the full name is its label), "Again" as small underlined text.
- **Playing:** the move name large and a row of small dots (done = muted, current = pink, to come = hairline colour). Again and Next stay as two quiet words.
- **Move list:** on the card under a hairline, three rows that scroll inside the card; figure, name, time on the right, a check mark on moves done; the current move on the soft pink with a pink bar on its left. A small "All moves" text button under the list opens the rest ("Fewer moves" closes it).
- **Figures:** stick drawings (简笔画), our own, one per pose (13 plus a cross-legged one for meditation and breathing): a round head with a small bun and single ink lines for body, arms and legs with round ends; no fills, no skin, no clothes. The same drawing in the list (28px) and in the waiting disc. A neutral standing figure when the move name matches no pose.

## Limits we accept
- No real video editing: a session is a "virtual edit" inside YouTube (jump over skipped moves, open the next video). No downloading, which YouTube's terms forbid.
- Ads and loading between videos may still appear (unverified how often).
- Laptop in Chrome only for now; not phone, not TV casting.

## Build order
Each step is one new session, one branch, one PR; Rachel checks and merges one at a time.
1. **Look:** tokens, figures, switch. (Branch `rachel/v2-look`, built and voted.)
2. **Edit my version:** delete, repeat, drag to reorder, speed per move, save, play it as edited.
   *Status (2026-12-02, issue #18, PR pending review):* built on the card. The move list is the edit list (grip, stick figure, name, tags, time; a row opens speed 0.75 / 1 / 1.25, "+ Copy", Remove or Put back, Play from here; "Reset to original" at the bottom; removed rows stay, faded). Repeat is a "+" copy, not ×2/×3 (issue #6). Talk parts start removed with a "talk" tag. My version is saved per video and plays with the segment player (removed parts skipped, copies where they are, each part at its own speed). "Wait for me" (off) and "Mirror video" sit behind a "⋯". Checked on a real YouTube video with the built script injected into the page and `chrome.storage` stood in by the page's localStorage, not as a loaded extension.
3. **Chain several of my versions into one class.** (Start from paused `rachel/v2-session`.)
   *Status (2026-12-02, issue #27, PR pending review):* on the card and the home page. "Add to class" under "⋯";
   the home page lists classes (a plain placeholder list with length and Start class; Rachel's editor-style class page
   is a follow-up PR) and "My versions"; "Start class" opens
   the first video, each video plays as my version, then "Next video in 0:30: <title>" with Skip rest and Stop opens
   the next. Wired in the same PR: +15 s (and L), the spoken next-move cue with a switch, "Share my version" and
   the "Use the shared version?" question, the practice log, and background music (switch and mood, lowered under
   spoken lines). Checked with the built extension loaded in a headless Chromium (muted), not yet in Rachel's Chrome.
   *Status (2026-12-02, issue #31, PR pending review):* the home page's Classes section is now the class builder
   Rachel approved: class tabs (make, rename, delete), a strip of the open class's videos (cover, length, creator,
   title; width by length; "0:30" rest chips; drag or arrow keys to reorder), a scrubber across the whole class
   ("2 · Hips · 4:05" or "Rest"), adding by dropping or pasting a YouTube link (or "Add to class" on the card), a
   pink Start class, and the selected video's moves as the card's own edit list, saved to the same version the card
   plays. The total length follows every edit. Checked with the built extension loaded in a headless Chromium
   (muted); not yet in Rachel's Chrome.
4. **Voice**, with the command set above.
5. **"Wait for me" as a toggle**, off by default (plus an optional whole-video speed shortcut).

## My Week (started 2026-12-03)
Reference: `docs/design/my-week.png` (hierarchy: a Monday-Sunday strip on top, the selected session's editor below).
Planning happens on the extension's home page; the YouTube card stays the place to edit moves in one video and to
practise. A session is an ordered list of whole videos (warm-up → main → cool-down), each played as its own "my
version"; sessions are dragged on the week strip, videos within a session, moves only inside a video (on the card).
Between videos the card shows "Next video: <title> →" (one click).
Step 1 (issue #70, PR pending review): My Week on the home page with this week's days (empty), "Import from YouTube"
(a video link, several links, or a playlist, with a picker: "Add N as a new session" or "Add to Unscheduled"),
Sessions (whole videos in order, length, "My version" badges) and the Unscheduled tray (Not cut yet / Cut). "Add to
My Week" and "Open My Week" under the card's "⋯"; "Open My Week" and "Add this video to My Week" in the popup. No new
permission. Data: `src/features/week/README.md`.
Step 2 (issue #74, PR pending review): the week strip (Monday to Sunday, ‹ › weeks, a dot on planned days, today
marked), the selected day (a one-line goal with chips, its sessions with optional start times), scheduling by drag
(the move list's feel) or "Schedule…", moving and removing (Undo) one day's session, inline rename, estimated
lengths from saved versions.
Steps 3 and 4 (issue #80, PR pending review): open a session on the home page (its videos as order cards with
their practise length and "My version"; drag or Alt+arrows to reorder; add from Unscheduled or a link; remove with
Undo; each video's moves shown read only with "Open on YouTube"), and Start session: the first video opens with
Unrush on from its first kept move; "Next video: <title> →" after each video's last kept move; "Session done" at the
end.

## Later
- Background music that keeps playing between videos. (Built, off by default; it stops at the full page load
  between class videos and starts again on the next one, which may need a click.)
- An option to keep or quiet the instructor's talking.
- The week calendar.

## Competitors
From Rachel's research (2026-12-02); not tried by us.
| Product | What it is | Gap |
|---|---|---|
| TrainFlow | A website for building workouts from videos | You mark timestamps by hand |
| Loop Practice, YouTube Looper | Looping extensions | Not built for workouts; you set loops by hand |
Our difference: the moves are cut for you automatically.

## Paused
- `rachel/v2-session`: session page and queue; kept for step 3.
- Command engine and voice: not built yet; voice is step 4.

## Open questions
- Do people follow on a laptop, or cast YouTube to a TV? If mostly TV, a Chrome extension misses them.
- Does slowing the teacher's voice to 0.75x sound acceptable?
- Can the microphone hear "next" over the video's own sound?
