# How to label one video (hand check)

You make the ground truth for one follow-along exercise video: the list of its parts, in order, with the time each
part starts and a short name. Software will later be scored against your list, so be exact and honest.

Material in `.cache/kit/<videoId>/` (made by `node kit.mjs <videoId>`):
- `sheet-01.jpg`, `sheet-02.jpg`, ...: YouTube's preview thumbnails, one frame every 10 seconds (sometimes a little
  more or less), 6 per row, in time order. The yellow label in each frame's corner is its time in the video (M:SS).
- `captions.txt`: what the teacher says, each line with its time (empty when the video has no captions).
- `about.txt`: title, channel, length, and YouTube's own chapter list if any. Do NOT copy YouTube's chapters: they are
  often wrong or coarse. Use them only as a hint and check every one against the frames and captions.

Rules:
- A part = one exercise, pose or move (and the small adjustments inside it), or one stretch of talk with no exercise
  (welcome, explaining, sponsor, goodbye), or a rest / get-ready break between exercises.
- The same move on the other side is its own part, named with the side ("Low lunge, right side").
- A part starts when the person starts moving into it or the teacher first announces it, whichever comes first.
  When a countdown timer is on screen, its restart (the number jumps back up) marks the start of a new part.
- kind: "move" (any exercise, pose, warm-up, breathing, final relaxation), "talk" (no exercise), or "rest" (a short
  break or get-ready screen between exercises).
- Name: 2 to 5 plain words a newcomer understands. Use the on-screen or spoken name when there is one.
- `sure`: true when the frames or captions clearly show the change; false when you are guessing within 10 seconds or
  more (say why in `note`).
- If a stretch of the video is too unclear to label, leave it as one part with a note. Never invent parts.

Write `truth/<videoId>.json` shaped like:
{
 "videoId": "...",
 "how": "One or two sentences: what you used (frames, captions, timer), and how exact the times are.",
 "parts": [ { "start": 0, "name": "Welcome", "kind": "talk", "sure": true }, { "start": 27, "name": "Neck rolls", "kind": "move", "sure": true, "note": "..." } ]
}
`start` is in whole seconds from the beginning of the video. The first part starts at 0. Parts are in time order.
