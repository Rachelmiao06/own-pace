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
Issue: not created yet. Owner: Rachel.
