# Phone play page: a workout of several videos (spec, Rachel 2026-12-05)

Builds on the single-video play page (issue 132, `src/pages/play/`, `src/features/play/`). Owner of those files: the
phone-play-page session. This file is the spec only.

## Rule
One player, one video at a time. The user must always be able to see that the workout has several videos, switch
to another one, and know what happens when one ends. Each video plays as its own My version.

## Portrait
1. **Ready:** title line "Weekend Mobility" and, top right, "3 videos ▾" (opens the list). The first video's
   picture, "25 min · Starts with Warm-up", "Start workout".
2. **Playing:** top right becomes "2 of 3 ▾" (the My version pill moves to the row under the video, next to the
   video's own name "Mobility Flow"). Then the page's existing Current move / Time left / segmented bar.
3. **Tap "2 of 3":** a bottom sheet "Videos": 1 Warm-up ✓, 2 Mobility Flow "Playing" (marked), 3 Seated
   Cool-down "5 min ›". Tapping a row closes the sheet and the same player starts that video's My version.
4. **A video ends:** the picture stays on its last frame; under it "Mobility Flow · done", "Next: Seated Cool-down",
   "Video 3 of 3 · 5 min", button "Play Seated Cool-down →". No auto-advance: the user is in charge.
5. **Last video ends:** "Workout done · 25 min", the three videos all ✓.

## Landscape (only one video plays; it fills the space and keeps its ratio so hands and feet stay in view)
Three states only, every float in frosted glass:
- **Playing:** only the low-key translucent timer top right, "Hip circles · 0:17" (the existing chip).
- **Tap the picture:** a second float appears top left, "2 of 3 · Mobility Flow ▾", and fades after a few seconds.
- **Tap "2 of 3":** a text-only list slides in from the right, current one marked; tapping "Seated Cool-down" closes
  it and the same player starts that video's My version.
- **A video ends:** the picture stays; a float at the bottom says "Next video · Seated Cool-down →" right away (no
  tap needed to find it).

Unverified: a tap on the picture may go to YouTube's embedded player, not the page. If the page cannot see it, the
timer chip is the tap target that shows "2 of 3".

## Link
The link carries several single-video plans in order plus the workout name. Over the 1,500-character limit: keep
whole videos that fit, and say on the Ready screen which ones are left out. The calendar event (My Week, PR 135) will
switch to this link once the play page is merged.
