# Own Pace: spec

**Pitch:** The video waits for me, I do not chase the video.

A Chrome extension for YouTube follow-along yoga and workout videos. It splits a video into its moves,
pauses after each move until the user says "next", and replays the current move on "again".
The unit of control is a move, not a second.

## Version 1
- **User:** someone at home who likes a teacher but needs more time than the video gives.
- **In:** instructor-led yoga videos with captions, move list, auto-pause, spacebar next and again.
- **Out for now:** voice, slower replay, per-video memory, camera pose detection, phone and TV, other sites.
- **Done means:** on a 20-minute yoga video most of the move list is right; a whole session can be finished
  without touching the laptop; at least two of three friends say it is easier to follow than plain YouTube.

## Later (version 2)
Voice commands, and two modes: Step (wait after every move) and Flow (play through, wait only on "wait").

## Not verified yet
- Step 0 feasibility test (can moves be found from a transcript with usable times) has not been run.
- Competitor findings come from store listings and search summaries, not from trying the tools.
