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

## Who it is for (first)
Segment B from the research: a regular who likes a specific teacher but needs more time than the video gives (stiff, tired, injured or just slower). Follows on a laptop, about two metres away, often facing the floor.

## The places
1. **On the video** (now): one switch and one small card on the YouTube page, where you edit and play your version. Works with no plan at all.
2. **One class from several versions** (step 3): chain several of your saved versions into one class that plays them in order. The paused branch `rachel/v2-session` (session page, queue, rest between videos) is the starting point.
3. **Your week** (later): classes placed on days.

## What made version 1 confusing, and the fix
| Confusing in v1 | Fix in v2 |
|---|---|
| Start, Off and Hide sound alike | One switch: scribble = off, pose figure = on. Clicking the card header collapses it to the switch. |
| Space does three things you can't see | Space always means "go on": next when waiting, pause when playing. |
| Full move list always open, plus a "source" line | Card shows now, next and the timer. The list sits in a drawer, with a figure per move. |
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
Cloud, mat and blush: calm, hand-drawn, never loud.
| Token | Value | Job |
|---|---|---|
| --op-bg | #F6F3EC | cream card |
| --op-surface | #DCE6E2 | mist: tracks, quiet areas |
| --op-calm | #9CCBC6 | mat teal: hold ring, switch on |
| --op-deep | #5F7F7D | secondary text |
| --op-accent | #F3CCD8 | blush: Next button, current move |
| --op-warm | #C9B58E | sand: moves already done |
| --op-ink | #3B3533 | text, 1.5px outlines, figures |
| --op-voice | #A99BD6 | listening dot (soft lavender) |
Radius 20px; solid 3px offset shadow in ink; no soft shadows. Faint cloud shapes behind the card.
- **Figures:** a small one-line stick figure per pose (head circle plus one continuous stroke), drawn in our own style; a neutral figure when the move name matches no pose. Placeholder art in code; a hand-drawn set can replace `figures.ts` later.
- **Switch:** off = mist track, blush knob with a tangled scribble; on = mat-teal track, knob slides right and shows the pose figure. It is also the logo and the toolbar icon.
- Readable from two metres: the move name and timer are large; everything else is secondary.

## Limits we accept
- No real video editing: a session is a "virtual edit" inside YouTube (jump over skipped moves, open the next video). No downloading, which YouTube's terms forbid.
- Ads and loading between videos may still appear (unverified how often).
- Laptop in Chrome only for now; not phone, not TV casting.

## Build order
Each step is one new session, one branch, one PR; Rachel checks and merges one at a time.
1. **Look:** tokens, figures, switch. (Branch `rachel/v2-look`, built and voted.)
2. **Edit my version:** delete, repeat, drag to reorder, speed per move, save, play it as edited.
3. **Chain several of my versions into one class.** (Start from paused `rachel/v2-session`.)
4. **Voice**, with the command set above.
5. **"Wait for me" as a toggle**, off by default (plus an optional whole-video speed shortcut).

## Later
- Background music that keeps playing between videos.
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
