# Unrush: blueprint (version 2)

Working name: **Unrush** (placeholder, chosen 2026-12-02; was "Own Pace"). Not trademark-checked. Two unrelated iPhone apps already use the name.

## North star
You bring the follow-along videos you like; Unrush turns them into one class made for you: it plays them in order, skips the parts you don't want, waits for you after each move, and lets you change the pace by voice or one key.
Pitch for now stays sharp: **"The video waits for you."** The session builder and the week plan are reasons to come back, not the headline.

## Who it is for (first)
Segment B from the research: a regular who likes a specific teacher but needs more time than the video gives (stiff, tired, injured or just slower). Follows on a laptop, about two metres away, often facing the floor.

## The three places
1. **On the video** (now): one switch and one small card on the YouTube page. Works with no plan at all.
2. **Build my session** (next): paste several video links, set each video's pace, press start; videos play one after another as one class.
3. **Your week** (later): saved sessions placed on days. Only after people use sessions.

## What made version 1 confusing, and the fix
| Confusing in v1 | Fix in v2 |
|---|---|
| Start, Off and Hide sound alike | One switch: scribble = off, pose figure = on. Clicking the card header collapses it to the switch. |
| Space does three things you can't see | Space always means "go on": next when waiting, pause when playing. |
| Full move list always open, plus a "source" line | Card shows now, next and the timer. The list sits in a drawer, with a figure per move. |
| Pause after every move is fixed | A pace mode per video: Wait for me, Flow, Just play. |

## Pace modes (one choice per video)
- **Wait for me:** pauses after each move until you say "next". Made for yoga.
- **Flow:** plays through; stops only on "wait". Made for dance or a workout you know.
- **Just play:** normal YouTube, with the move names shown.
Speed per video: 0.75, 1, 1.25. Rest between videos in a session: default 30 s with a calm timer.

## Commands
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
1. Look: tokens, figures, switch and logo, Unrush name, card and drawer.
2. Commands engine: pace modes, speed, next/again/back/wait/go/longer/skip on one video.
3. Build my session: session page, queue, auto-next, rest between videos.
4. Voice: the command words above, off by default, keys always work.
5. Your week: saved sessions on days. Not started.
Steps 1 to 4 are built in parallel on separate branches against the shared contracts in `src/shared/types.ts`, then integrated on `rachel/v2`.

## Open questions
- Do people follow on a laptop, or cast YouTube to a TV? If mostly TV, a Chrome extension misses them.
- Does slowing the teacher's voice to 0.75x sound acceptable?
- Can the microphone hear "next" over the video's own sound?
