# My Week: user journeys, step by step

Written 2026-12-03, after a test run as a first-time user (headless Chrome with the extension, muted). Each case
shows what a person wants and the steps they take, before and after this restructure. The rule after it: **each
case has one obvious next step**, and every case ends the same way: **one entry in the Library on the right,
one card on a day on the left, and ▶ on that card when it is time.**

## The three things on the page (and nothing else)

| Thing | Where | What it means | Made by |
|---|---|---|---|
| **Library entry** | right | Something you keep: a video, a playlist (one entry, "Morning Yoga · 3 videos"), or a workout you put together | Save to Library, Import from YouTube, Create workout |
| **Day card** | left, on a day | You plan to do it that day. Removing it removes only that day | Schedule, a drag onto a day, + Add workout on a day |
| **My version** | a badge, and Library → My versions | How you edited a video's moves on YouTube; used every time that video plays | Save as preference on the YouTube card |

Before, a fourth thing appeared by itself: putting a playlist on a day also made a separate entry under
**Workouts** in the Library. So after one import and one Schedule, the user saw the playlist, the day card,
**and** a workout with the same videos. That entry is gone: a workout made from exactly a playlist is that
playlist, and only workouts you put together yourself are listed under Workouts.

## Which way should you put something on a day?

There are three ways in, and they all give the same day card:

1. **From the thing (main way): the Schedule button on a Library entry, then pick a day.** You have already
   chosen *what* to do; the only question left is *when*. This works for a video, a whole playlist and a
   workout, with the keyboard and on touch, and it is the same Schedule button as in the toolbar popup on YouTube.
2. **From the day: + Add workout on a day.** For when you start from "what do I do on Saturday?". The Library
   switches into picking for that day: tick a playlist or some videos, then **Add to Saturday**. You don't pick
   the day a second time. While picking, rows show only their ticks (no Schedule, no ×), so the next step is clear.
3. **A drag onto a day:** a shortcut for mouse users who can see both panes. Nothing tells you to drag; it
   just works.

Everything else that used to do this is gone or folded into these three. (The paste box under
+ Add workout stays, for a link you don't have yet; it saves the video to the Library and ticks it.)

## The cases

### 1. "I found a video on YouTube and want to do it on Saturday"
1. On the video, click the Unrush icon in Chrome's toolbar.
2. Click **Schedule**, then **Sat**.
3. The popup says "Scheduled for Sat, Dec 5", and its button now reads **View My Week**.
4. **View My Week** opens My Week on that week, with the new Saturday card ringed.

What changed: before, step 4 was a plain "Open My Week" that didn't show where the card went.

### 2. "I found a video and want to keep it for some day"
1. Toolbar icon → **Save to Library** (it keeps that name).
2. The popup says "Saved to Library". Nothing goes on a day.

### 3. "I have a YouTube playlist I want to bring in"
1. In My Week, Library on the right → **Import from YouTube** (the one import button).
2. Paste the playlist link → **Preview**. Every video is ticked, in YouTube's order.
3. **Add 3 videos to Library**. The Library shows **one** new, lit entry, "Morning Yoga · 3 videos", which opens
   to show its videos in the same order. The calendar doesn't change and no editor opens.

Several video links pasted at once (one per line) come in as separate videos, **in the order pasted**. Before,
they could come back in a different order: Chrome's storage gives object keys back sorted, so the Library
showed them sorted by video id.

### 4. "Put something from my Library on a day"
1. On the entry (video, playlist or workout): **Schedule** → pick the day.
2. A card appears on that day, lit, and a line at the bottom says "Morning Yoga is on Saturday".
3. The entry stays in the Library. Scheduling it again on Sunday adds a second card, and the Library still has
   one entry.

### 5. "I'm planning Saturday: what should I do?"
1. On Saturday, **+ Add workout**.
2. The Library says "Add a workout to Sat, Dec 5". Each video and each playlist now has a tick and nothing else.
3. Tick **Morning Yoga** (a playlist's tick picks all its videos in order), or tick single videos in the order
   they should play.
4. **Add to Sat, Dec 5 (3)**. One card goes on Saturday; Cancel goes back to how it was.

Past days don't offer + Add workout any more (you can still drag onto them).

### 6. "Make my own set from different places, to reuse" (the only time Create workout matters)
1. In the Library, tick two or more videos, in the order they should play (each tick shows its number).
2. A bar appears: "2 selected · **Create workout**".
3. The preview on the right: a name, and the order (drag to change it). **Save workout** keeps it in the
   Library under Workouts; **Schedule workout** also puts it on a day.

One ticked video never shows Create workout: a single video is scheduled under its own title. The Library's
hint now says this in one line: Schedule a video or playlist (or drag it onto a day), and tick two or more to
combine them into your own workout.

### 7. "It's Saturday, start"
1. The Saturday card always shows a small **▶** (before, it only appeared on hover).
2. ▶ opens the first video on YouTube with Unrush on, from your version's first move. With several videos,
   **Next video** at the end moves on to the next one.
3. To see what's in it first, click the card itself. The details open on the right:
   - **one video:** its title, length, Start on YouTube, its moves (or "Not set up yet" with Edit moves on
     YouTube). No reordering, no "+ Add a video", no ×. Before, it opened the multi-video editor, which made it
     look like you had to set something up first.
   - **a playlist or workout:** the videos in play order, which you can reorder.

### 8. "Plans changed"
- Card **⋯** → Reschedule, Time, Add to Google Calendar, Edit moves on YouTube (one video), Remove from
  calendar. Or drag the card to another day.

### 9. "Note what Saturday is for"
1. Click Saturday's header (the date). A small day panel opens with **Goal** and the suggestions (Mobility,
   Balance, Heat).
2. A goal you set shows under the date. Before, every column had a "+ Add a goal" line on hover, next to
   "+ Add workout".

### 10. "Find a video I edited"
- Library → **My versions** → Schedule, or Start on YouTube. It works whether or not the video is on a day.

### 11. Narrow window (below about 1200 px)
- Calendar and Library no longer share the row, because the Library used to cover Saturday and Sunday at
  1100 px. One pane shows at a time: the **Calendar** and **Library** buttons in the header switch between them.
- + Add workout on a day switches to the Library in picking mode, and **Add to Saturday** switches back to the
  calendar with the new card lit. Clicking a card shows its details, and Close goes back to the calendar.

## Morning Yoga, start to finish (the reference case)

You have a YouTube playlist **Morning Yoga**: warm-up → yoga → cool-down. You want to do it once on Saturday.

| Step | What you do | What you see |
|---|---|---|
| Bring it in | My Week → **Import from YouTube** → paste the link → **Add 3 videos to Library** | Right: one lit entry, **Morning Yoga · 3 videos**. Left: nothing new. No editor. |
| Plan it | **Schedule** on Morning Yoga → **Sat** | Left: a **Morning Yoga · 3 videos** card on Saturday. Right: still the one entry (no extra workout). |
| Or from the day | Saturday **+ Add workout** → tick Morning Yoga → **Add to Sat, Dec 5** | The same card on Saturday, with no second day pick. |
| Again on Sunday | Schedule → Sun | A second card on Sunday. The Library still has one entry. Removing Saturday's card removes only Saturday. |
| Do it | Saturday card **▶** | YouTube opens on the warm-up, Unrush on. **Next video** at the end of each one. A video with a saved preference (say the balance part at 0.85×) plays as **My version**. |
| Look first | Click the card | The three videos in order, on the right. |

Not in this change: **Browse my playlists** (picking from a signed-in YouTube account) needs a Google sign-in
and the `identity` permission, so it is its own decision. **One video a day across a long playlist** (a
30-day program) is a new feature and is also left for later.
