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

Issue: not created yet. Owner: Rachel.
