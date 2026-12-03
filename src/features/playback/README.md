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
  you removed and it skips ahead to the next kept segment. Scrub past the last segment and it lets the video play.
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

Issues: #7 (segment player), #17 (longer and cue). Owner: Rachel.
