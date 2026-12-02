# panel
The box on the right of the YouTube page. It shows the current move in very large text, a calm "Holding 0:12" timer with a slow breathing pulse while the video waits, the full move list with start times (click a move to jump to it), two big buttons (Again, Next), and a Hide button that shrinks it to a small pill. It only draws what it is given and reports clicks; it does not touch the video.
Files: `panel.ts` (draws), `view.ts` (decides the words, unit tested), `content.ts` (all the copy), `panel.css` (the look).
Checked: the words and time formatting by unit tests; the look of every state in a test page on a dark background, not on YouTube.
Checked on 2026-12-02 on a real YouTube page (script injected into the page, 800px-wide window, light theme): the panel appears, the list fills in, the hold timer counts, Next and a list row work by click, and the panel is removed on the home page and comes back on a video.
Seen there: at 800px wide the panel covers the right edge of the video.
Added after review on 2026-12-02, unit tests for the words only, not seen in Chrome: Own Pace starts as a small "Start Own Pace" pill and has an "Off" button; the panel moves inside YouTube's player in fullscreen; the header can be dragged to move the panel; a mouse click on Hide or the pill no longer keeps keyboard focus (Space stays "next"); larger text for the hold hint, list, pill and messages; a line saying the AI did not answer when a saved key failed.
Unverified: as a loaded extension; default-width windows (does it clear the video), theater mode, Hide and the pill on YouTube, keyboard focus and screen readers. Fullscreen (built to show inside the player, not tested).
Issue: not created yet. Owner: Rachel.
