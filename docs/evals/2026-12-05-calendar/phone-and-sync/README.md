# Laptop → phone: Open on phone and Calendar sync (2026-12-05)

Headless, muted Chrome (`scripts/evals/walk-calendar.mjs`, CDP 9371), live feed on unrush-play.vercel.app.
15 of 17 journeys pass; C01 and C07 fail at step 1 by design (as before). **Nothing here was tried in real Chrome,
a real phone, or a real Google / Apple / Outlook calendar.**

Key screenshots: `shots/C19-panel-one.jpg` (card details + Open on phone), `shots/C16-apple.jpg` (Calendar sync with
only Apple Calendar's steps), `shots/C19-phone-three.jpg` (the phone page from a workout link; the event link is the
same kind of link). The phone shots show "can't play here" because the test videos are made-up ids.

| Step | The user clicks | They see | Next |
|---|---|---|---|
| Practise now | Card → details → **Open on phone** (under Start on YouTube) | Workout name, QR code, "Scan with your phone's camera to open this workout.", **Copy workout link** | Scan, or copy and send the link to the phone |
| Copy | **Copy workout link** (panel, or card ⋯) | "Link copied. Send it to your phone to start this workout." If the clipboard is blocked: the link in a field to select | Open the link on the phone |
| Not set up | Open on phone on a video never split into moves | "This workout can't open on a phone yet…" and **Set up this video on YouTube** (no link, no QR) | That video opens on YouTube with FitQ's set-up |
| On the phone | The link | Play page: workout name, **Start workout**; a workout of several videos lists them in order (Videos sheet), Next video between them | Tap Start workout |
| Calendar, once | Week bar → **Calendar sync** | What it is for; "Set up once…"; "Which calendar do you use?" | Pick Google / Apple / Outlook |
| Pick an app | **Google Calendar** / **Apple Calendar** / **Outlook** | Only that app's steps, its direct button (Add to Google Calendar · Open in Calendar on this Mac · Add to Outlook.com) and **Copy subscription link** | Click the direct button, or copy |
| Copy subscription link | **Copy subscription link** | "Subscription link copied. Next: …" naming that app's menu | Paste it in the app, once |
| Back in FitQ | Calendar sync again | Only what FitQ knows ("Google Calendar fetched the FitQ calendar address at …"), "Open your calendar, find a FitQ workout, and tap the workout link.", "Your calendar may take a little time to show FitQ workouts.", next workout | Check in the calendar |
| Later | Plan in My Week as usual | Nothing to redo: the service worker sends changes; the calendar shows them when it refreshes | — |
| In the calendar | The event (title = workout name · FitQ, time from My Week, or the "No time set?" time) | First line "▶ Start workout:" then the full https link | Tap it on the phone |
| Stop | **Turn off calendar sync** (panel bottom) | Confirm: "FitQ will stop updating your calendar. To remove existing FitQ events, remove the subscribed FitQ calendar in your calendar app." | Remove the FitQ calendar in the app |

What each check covers (C16, C19):
- One video with a saved version: the link's moves on the phone page are Child's pose, Neck rolls 0.75×, Hip circles
  ×2, Cat cow left out (order, speed, repeat, skip). Playback itself (that the player obeys them) was not run: the
  test videos are not real.
- Three videos: the link holds them in order; the phone page's Videos sheet lists 1 Warm-up, 2 Hip Mobility, 3 Cool-down.
- The QR code: FitQ's QR output, drawn large, decodes back to the exact link (OpenCV).
- Google: the add page opens with the subscription link (cid); a fetch with Google's User-Agent is noted and shown as
  "fetched the address", never "in your calendar". Apple's and Outlook's direct pages, and Google's real Add window,
  were not opened (code only).
