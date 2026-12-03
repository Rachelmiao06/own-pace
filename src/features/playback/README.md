# playback
Follows the video through the list of moves. Just before each move ends (about 0.3 s early) it pauses the video and
waits, counting the seconds. During a hold Space means "next"; while a move is playing Space stays YouTube's own
pause/play key. A or Shift+Left means "again"; keys are ignored while typing in the search box or a comment, and
during ads. When a hold starts, a soft chime plays and a voice says it is holding and names the next move. If you use
YouTube's own play, pause or scrub bar, it follows you and does not fight back.

Space on one of the panel's own buttons (reached with Tab) presses that button; it does not also run "next".

**Checked on 2026-12-02** on a real YouTube video, with the built script injected into the page (not loaded as an
extension): the video paused at 30.94 s for a move ending at 31.24 s and YouTube's player showed its paused state;
one press of Space carried on into the next move and YouTube did not pause it again; A replayed the move from its
start; typing "a b a" in the search box typed normally and did not touch the video.

**Changed after review on 2026-12-02, covered by unit tests only, not run in Chrome:** Space left to YouTube outside
a hold and during ads; a skip that lands just past a move's end no longer pauses; the chime and voice at hold start.

**Unverified:** as a loaded extension; ads (one played before the script was injected, none during); the chime and
voice (not heard); a background tab; holding Space; Shift+Left; Space on a panel button reached with Tab.
**Safeguards added on 2026-12-02:**
- If YouTube replaces its `<video>` element while you stay on the same video, Own Pace moves over to the new one and
  keeps your move and your hold. It watches only the direct children of YouTube's player box (`#movie_player`) and
  of the video container inside it, not every change in the player, and looks again at most every 250 ms. It looks
  for the new video only inside `#movie_player` (never any `video` on the page, which could be the hover preview).
  It stops watching when it is turned off. (Idea from SponsorBlock; no code copied.)
- If the swap happens during a hold, the new video is paused, and for 1 s after the swap a play event is taken as the
  new video starting on its own: it is paused again and the hold stays. After that, play is the user again.
- If the swap happens in the middle of a seek, the old video's "seek finished" never comes; Own Pace drops the
  half-finished seek so the next pause still happens.
- Page changes are heard three ways: YouTube's own event, the browser's Navigation API, and address changes. The
  video id decides, so one navigation only resets the panel once, and a new `t=` on the same video does nothing.
- While you type with a Chinese, Japanese or Korean input method, Space and A are never taken as "next" or "again"
  (same check as Video Speed Controller).

Checked in the built-in browser on a local test page (a fake `#movie_player` with an empty `<video>`, not YouTube,
not as an extension): removing the video and adding a new one moved all six listeners to the new element, and
nothing was re-attached after Off; a `history.pushState` to a new video id started it once even though the
Navigation API and YouTube's event both fired, and a second push with only `&t=30` did nothing; key events with
`isComposing` or key "Process" were recognised as IME presses.

The narrower watching, the 250 ms limit, the 1 s play window and dropping a half-finished seek were added after that
check and are covered by unit tests only (fake video, fake timers), not run in any browser.

**Unverified:** whether YouTube's video container really sits directly inside `#movie_player` on every layout (if
not, a swap inside it is missed); whether real YouTube swaps the element at all and when (for example after an ad, or switching to
miniplayer or theater mode); that a swap during a hold really leaves the new video paused on YouTube; whether the
earlier Navigation API signal ever arrives before YouTube has the new video's data (the "Start" pill would then
show a moment early); real Chinese or Japanese typing in YouTube's search box and comments.

## Playing "my version" (segments)
`createSegmentPlayer` (in `segment-player.ts`, decisions in `segments.ts`) plays an ordered list of segments, each
with a start, an end, a speed and a name. The list can be in any order and can play the same stretch more than once.
The edit feature's play order can be passed in as it is.

- It starts at the first segment in the list (seeking there), at that segment's speed. It does not press play.
- At the end of a segment it jumps to the next segment's start, sets that segment's speed and keeps playing. If the
  next segment starts right where the video already is (two moves that follow each other), it plays on without a
  jump, so there is no stutter. After the last segment it pauses.
- **Wait for me** is a switch, **off by default** (`segmentSettings.waitForMeDefault` in `content.ts`). Off: it
  flows straight through. On: it holds at the end of each segment like today's player (about 0.3 s early, the hold
  counts seconds, Space = next, A = again). It can be switched while playing; switching it off during a hold goes
  on at once. The last segment never holds; it just ends.
- It returns the same controls as today's player (next, again, jump to, state, destroy), plus the switch, so the
  keys and the chime and voice work with it unchanged. Its state also says when the version is finished.
- **YouTube's own controls:** if you scrub, it follows you instead of pulling you back. Scrub inside a segment and
  that segment carries on, at its speed (inside a repeated stretch it keeps the pass you are on). Scrub into a move
  you removed and it skips ahead to the next kept segment. When that stretch is in my order more than once (a
  copy), it takes the copy nearest to the step you were on, the later one when two are as near, so a scrub never
  sends the order back to an earlier copy and plays moves twice (QA E24; `nearestInOrder`). Scrub past the last segment and it lets the video play.
  A scrub during a hold ends the hold and leaves the video paused. YouTube's play button during a hold means "go on".
  A speed you pick in YouTube's menu stays until the next segment sets its own.
- The same safeguards as today's player: nothing happens during ads, and a swapped `<video>` is followed (it keeps
  the segment, the hold and the speed).

**Why alongside `createPlayer`, not instead of it:** the current panel still uses `createPlayer` with a move list in
time order, and its holds, skips and scrubs are checked on real YouTube. Making it a special case of the segment
player would change tested behaviour before anything uses the new one. The wiring PR can switch the panel over and
then remove `createPlayer` and `tracker.ts`.

**Checked on 2026-12-02** on a real YouTube video (a 15-minute Pilates video) in the built-in browser, with the
segment player bundled and injected into the page (not loaded as an extension, keys not attached):
- Flowing, five segments out of order with a repeat (60–64, 20–24 at 1.5x, 20–24 again, 24–27 at 0.75x, 100–103):
  it jumped 64→20, 24→20, then went on from 24 into the next segment without a jump, 27→100, and paused at 103.0.
  Each segment took the time its speed implies (4.0 s, 2.8 s, 2.8 s, 3.9 s, 3.1 s) and the speed changed each time.
- Wait for me on: it held at 63.7 for a segment ending at 64, YouTube showed paused, and the hold counted seconds.
  "next" (called directly) jumped to 20 at 1.25x and played. YouTube's own seek to 120 (a removed stretch) skipped
  ahead to the next kept segment at 200; YouTube's seek to 25 followed back into the 20–30 segment at 1.25x.
- Seen: YouTube's own speed menu kept saying 1x while the video ran at 1.25x (it did not reset it in about 10 s).

**Unverified:** as a loaded extension; Space and A with this player (the keys are unchanged and covered by tests);
the chime and voice (they come from the panel wiring, not wired yet); ads; a swapped `<video>`; whether YouTube ever
resets a speed it did not set (for example after an ad or a quality change); background tabs.

## Longer (+15 s) and the next-move cue (segment player only)
Both are commands on `createSegmentPlayer`; nothing calls them yet (the widget wiring PR adds the buttons).
Numbers and words are in `content.ts` (`longerSettings`, `cueSettings`, `cueText`).

**Longer** (`player.longer()`, key **L**): more time in the pose without rewinding.
- While a segment plays, each press adds 15 s of hold at the end of that segment, up to 60 s waiting in all. At the
  end the video pauses (phase "holding"), counts down, and then goes on to the next segment by itself.
- Pressed during that countdown it adds another 15 s (same 60 s cap on what is left).
- The state has `extraSeconds`: while playing, the extra waiting for the end; in the hold, the seconds left, so a UI
  can show "+0:12". `onChange` fires when it changes.
- In the countdown Space (next) and YouTube's play button go on at once; A (again) replays the segment and drops the
  extra; a scrub inside the same segment keeps the extra, a scrub to another segment drops it.
- **With wait for me on it does nothing**, because every segment already ends in a hold that lasts as long as you
  need; an extra 15 s on top of "forever" means nothing. Switching wait for me on drops extra time already asked
  for, and turns a running countdown into a hold that waits. **On the last segment it does nothing** either: the
  video stops there anyway.
- **L is taken from YouTube** (where it means "forward 10 s") only while the segment player runs; with today's
  `createPlayer`, which has no `longer`, L stays YouTube's. Ignored while typing and during ads, like A.

**Next-move cue**: someone facing the floor hears what is coming.
- 3 s of real time before a segment ends (`cueSettings.leadSeconds`; at 2x speed that is 6 s of video), it plays the
  soft chime and says "Next: Plank", using `announce()`.
- **Between two copies of the same move** (the editor's "+"; same name) it says "Again: Squat" instead, so nobody
  thinks the video moved on, and nobody is told "next" when the move does not change.
- With extra time from Longer, the cue waits and comes 3 s before the countdown ends (when the video really moves on).
  A new press of Longer gives the cue again for the new end.
- **Silent with wait for me on**: the hold already starts with its own chime and "Press space for <next move>";
  a cue 3 s before it would say the same thing twice.
- Silent before the last segment ends (nothing is next), and during ads (the player ignores everything then).
- **Never talks over itself:** a cue is given once per pass of a segment, never sooner than 4 s after the last one
  (`cueSettings.minGapMs`; very short segments skip a cue rather than cut one off), and `announce()` stops anything
  still being spoken before it starts.
- **Mute** (`setCueMuted`, option `cueMuted`): **not muted by default.** The cue exists for people who cannot see the
  screen; a switch that starts off would never be found by them, and it is only a soft chime and two or three words.
  Muting also stops a cue being spoken right now (`hush()` in `announce.ts`).
- It plays while the video is still running, so it is heard over the teacher's voice for a moment; the hold
  announcement, by contrast, plays into silence. If that turns out to be annoying, lowering the video's volume for
  the cue would be the next step (not done).

**Checked:** unit tests only (fake video, fake timers, a fake `announce`).
**Unverified:** not run in Chrome or on YouTube at all; the chime and the voice (not heard); whether L is really
kept from YouTube's own L handler (same capture-phase method as A); whether the cue is understandable over the
teacher; an ad starting in the 450 ms between the chime and the voice (the voice could then still speak).

## Smoothness: fewer jumps, softer jumps (segment player, issue #26)
Rachel's worry: practice that feels like "jump, jump, jump" is worse than the original video. So the segment player
now jumps only when it has to, and makes the jumps it does make feel deliberate. Settings are in `content.ts`
(`segmentSettings.seekLeadSeconds`, `shortSkipSettings`, `jumpSettings`).

- **Back to back plays through.** If the next segment starts where this one ends (within 0.5 s), it plays straight
  on with no seek; a speed change between them is just a speed change.
- **Short gaps are passed, not jumped.** A removed stretch shorter than 10 s going forward (a short rest or a
  sentence of talk between two moves) is played **fast and quiet**: 4x with the sound faded out, and the state says
  `skipping: true` (its `index` is already the move it is heading for), so the card can say "Skipping…". A 6 s gap
  goes by in 1.5 s with no stall. **Why fast, not normal play:** playing it normally shows and says exactly what was
  removed; a seek costs a visible stall for something only a few seconds long. Fast-forward is short, has no stall
  and looks like what it is. It is a setting: `shortSkipSettings.mode` (or the `shortSkip` option) is `"fast"`
  (default), `"play"` (plays the gap normally, sound on) or `"seek"` (always jump, as before). Only while flowing;
  after a hold, "next" or a scrub, it seeks as before (the video is paused or the user asked for the jump).
  `skipping` is a plain flag: the player does not know the removed part's name.
- **Real jumps are soft.** Flowing into a real jump starts 0.3 s before the segment's end. The video's own volume
  fades to 0 over 150 ms, then the new speed is set and the seek made while it is quiet (pitch is kept with
  `preservesPitch`), and the volume fades back up over 150 ms once the seek lands, ending on the user's **exact**
  level. It is always put back: if the seek never lands (3 s), throws, the player is destroyed, YouTube swaps the
  element, or an ad starts mid-fade. If the user (or YouTube) changes the volume during a fade, the fader stops and
  leaves their level. A paused video is not faded (nothing to hear). A scrub during the fade-out cancels the jump.
- **Transition state.** For 1 s after a real jump starts, the state has `transition: { next: "<move>", until:
  <Date.now() ms> }` so the card can show a calm "Next: <move>" while YouTube loads; otherwise `null`. Not shown for
  segments that follow on, fast skips, or for following the user's own scrub.
- **`setSegments(segments)`** replaces the play order after an edit without rebuilding the player and without moving
  the video: the current segment carries on if it is still in the list (same start, end and name; nearest to its old
  place, so the right copy), keeping its hold, countdown and taking its new speed. Only if the part playing was
  removed does it move on (softly) to the next kept segment, or finish when none is left. The card can switch from
  rebuilding the player to calling this (not done here: the panel is outside this PR).
- **Ads.** If an ad is showing when the player starts, it does nothing until the ad ends, then goes to the first
  segment (measured from the video's time then), and tries that seek again up to 4 times if YouTube drops it. A
  jump due during an ad, or `setSegments` during an ad, waits for the ad to end.
- **Measuring.** Each jump reports `{ from, to, seekMs, gapMs, buffered }` to the `onJump` option; by default it is
  logged to the console only when `localStorage["unrush:debugJumps"] = "1"` (dev only).
- `onChange` now fires once per visible change (it compares with the last report), including `skipping` and
  `transition`. `SegmentPlayerState` gained `skipping` and `transition`; nothing else changed in the public API.

**Checked on 2026-12-02** on a real YouTube video (a 20-minute yoga video) in the built-in browser, with the segment
player bundled and injected into the page (not loaded as an extension), YouTube muted, cue silenced:
- A typical edit of 7 segments (talk intro removed, two back-to-back pairs with speed changes, a 4 s gap, a move
  copied with "+", a later move): **4 seeks** (the start, plus 3 real jumps), where the old player would make 7. The
  back-to-back pairs changed speed with no seek; the 4 s gap played at 4x (50 → 54 in about 1 s) with the volume at 0,
  then 1x and the volume back.
- Gap per jump while playing (seek → "seeked"): **14–114 ms** across 7 jumps (35 ms for a target already buffered,
  up to 114 ms for one that was not). From the seek until the video's time was moving again: 289–365 ms, but that
  number includes up to ~250 ms of `timeupdate` granularity, so the real resume is somewhere below it. A start seek
  while paused and unbuffered took 1.2 s (no one is watching motion then).
- Volume: set to 0.8 (then 0.55) on the element; after every jump and at the end it was exactly 0.8 (0.55).
  YouTube's own volume (`getVolume()`, 100) and its saved setting were not changed by the fades.
- The fade ran in 6 steps over about 150 ms before each seek and after each landing; the jump started 0.3 s before
  the segment's end.

**Unverified:** how it sounds (YouTube was muted, nobody listened); the "time to first new frame" (`gapMs`) on a
visible tab: the browser pane was hidden, so `requestVideoFrameCallback` was throttled and reported ~1 s, which is
not trustworthy; ads (none played), including whether the retried start seek is needed or enough; a swapped
`<video>` during a fade; `setSegments` on real YouTube (unit tests only); as a loaded extension; whether 4x looks
calm or jarring to a person; the transition and "Skipping…" on the card (the card does not read them yet).

## Switching on and off, and ads (issue #47)
The switch must not disturb the video, and an ad must never look like a fault.

- **Switching on does not rewind.** `initialSegmentState()` (`segments.ts`) starts where the video is. In the first
  15 s of the video (`segmentSettings.freshStartSeconds`) it starts my version from the first move of my order, as
  before. Later than that it does not seek: it carries on in the segment that holds the current time, at that
  segment's speed. In a removed part it goes to the next kept segment; past every segment, to the first one. A
  caller can still name a segment with `startIndex`. This replaces "It starts at the first segment in the list
  (seeking there)" above.
- **Switching off puts the speed back.** `destroy()` restores the speed the video had before my version first set
  one. If the user picked a speed in YouTube's own menu while my version was on, that speed is theirs: it is left,
  and it is what is kept. Switched off during an ad, the speed is put back when the ad ends (YouTube restores the
  element's speed from before the ad at that moment). The volume was already restored (`fader.restore()`).
- **Ads.** The state has `ad: true` while YouTube's player carries the `ad-showing` class. A pre-roll is seen when
  the player is made; a mid-roll at the next video event (within about a quarter second). During an ad nothing is
  done to the video: no start, no jump, no speed change, no cue, and next / again / jump-to are not taken. The end
  is looked for every 250 ms; then `ad` goes false, a waiting start, jump or `setSegments` happens, and the
  segment's speed is set again (unless the user had picked their own). Two ads in a row are one wait. An edit during
  a pre-roll replaces the list that starts after the ad, so there is one seek, not two.

**Checked 2026-12-03 with the built extension loaded** (headless Chrome for Testing, `--mute-audio`, signed out,
real mouse events), screenshots in `docs/screenshots/switch-and-ads/`:
- Switched on at 10:02 of a 36-minute video with the on-video switch: the video stayed (10:05 two seconds later) and
  the card said the move there. From the toolbar popup at 25:00: the same.
- Switched off inside a move at 0.75x: the video was at 1x. With YouTube set to 1.25x before switching on: 0.75x
  while on, 1.25x after off. With 1.5x picked in YouTube while on: still 1.5x after off.
- A real skippable pre-roll: `ad` true, the first move started when Skip was clicked. A real pair of mid-rolls (14 s
  and 25 s) that began at a jump: the jump landed on the right move at 1x when the second ad ended.
- A mid-roll in the middle of a move slowed to 0.75x was **simulated** (the `ad-showing` class added to the player
  by hand, the speed set to 1 as an ad does, the class removed after 7 s), because no real one came there: no seek,
  and the move was back at 0.75x.

- **The fade goes by the clock.** `createFader` works out each step from the time that has really passed, so late
  timers make a fade coarser, not longer (six counted steps used to take six times the delay). Looked at because one
  jump right after a mid-roll ad showed the volume at a third nearly 3 s after landing (QA run, E40). That was not
  reproduced in five more real jumps, one of them after a pair of real ads and one with the tab hidden (fade down
  and up in 0.49 s in all). The likeliest reading of the one case is a slow seek after the ad (the video buffering,
  then a normal fade up), not a stuck volume; the volume is put back on every path (`up`, `restore`, the 3 s land
  timeout, an ad, a swapped element, destroy).

**Unverified:** an ad during a hold or a +15 s countdown; an ad on the last move; a post-roll; whether YouTube ever
shows an ad without the `ad-showing` class; in Rachel's own Chrome.

## Quieter cues (issue #54)
With the finer cut a part is often 20 to 40 s, and a cue before each one was about forty in a 36-minute class.
- **A real jump is always announced** ("Next: Plank", or "Again: Squat" before a copy), as before: that is when
  someone facing the floor needs to hear what is coming. So is the end of a +15 s hold.
- **When the video just plays on** into the next part, the cue is given only if the next part has another name and
  the last cue was at least a minute ago (`cueSettings.quietMs`). Two parts with the same name that follow each
  other get none.
- The chime is part of the cue (`announce()`), so it follows the same rule. "Wait for me" is unchanged: its hold has
  its own announcement.
The decision is in `cueIfDue()` (`segments.ts`: the cue action carries `jump`); the minute is kept by the wiring
(`segment-player.ts`), which knows the clock. This replaces "3 s before a segment ends it says Next" above for
parts that follow on.

Checked 2026-12-03 in the loaded extension (muted, speech recorded as text), the 36-minute yoga video played in
real time from 20:00 to 28:00, 14 parts passed, no edit (so no jumps): **14 cues before, 6 after**. Worked out
from the whole unedited lists with the same rule: 39 → 23 on that video, 20 → 11 on the HIIT video, 22 → 14 on the
chaptered yoga class, 8 → 4 on the short stretch. Nobody listened.

Issues: #7 (segment player), #17 (longer and cue), #26 (smoothness), #47 (switch and ads), #54 (quieter cues). Owner: Rachel.
