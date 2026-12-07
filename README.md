<h1 align="center">
  <img src="docs/readme/banner.jpg" alt="FitQ: your favorite workout, your way" width="728">
</h1>

<div align="center">

**Turn any YouTube workout into moves you can rearrange, then plan your week around them.**

<a href="https://youtu.be/1vyeVp9QP5s">🎬 Demo video (50 s)</a> • <a href="#getting-started">⬇️ Install</a> • <a href="#how-to-use-it">👟 How to use it</a> • <a href="docs/store/tester-guide.md">🧪 Tester guide</a> • <a href="CONTRIBUTING.md">🛠 Build from source</a> • <a href="https://flowq-server.vercel.app/privacy">🔒 Privacy</a>

</div>

<br/>

<p align="center">
  <img src="docs/readme/hero.png" alt="The FitQ card beside a YouTube yoga class: the video split into a list of moves" width="560">
</p>

Follow-along videos are fixed: the teacher's order, speed and chatter. FitQ splits the video into moves, lets you
change them, and plays your version on YouTube. Then it helps you plan your week around it.

## Why I built this

Following along with a YouTube video is one of the simplest ways to work out at home. Still, I kept wrestling with
the video: dragging back to redo a move, sitting through the intro, pausing because the teacher moved on before I did.

Then I read the comments under the biggest workout videos and found so many people with the same issues. Everyone was
asking for the same few things: a beginner version of the beginner version, a little more rest, a reminder to come
back tomorrow. Not new workouts, just a bit of agency over the ones we already love, if you will. That became FitQ.

## Features

<table>
<tr>
<td width="58%" valign="top">

### 1. Make the video yours

Open a workout on YouTube and FitQ lists its moves. Click **Edit moves**, then:

- **Drag** a move to change the order.
- **⋯** on a move: slow it down (0.75×), **Duplicate** it to do it twice, or **Skip** it.
- **Save for next time**: the video opens as **My version** from then on.

</td>
<td width="42%" valign="top"><img src="docs/readme/menu.gif" alt="A move's ⋯ menu: speed 0.75×, Duplicate, Skip" width="260"></td>
</tr>
<tr>
<td valign="top">

### 2. Follow along at your pace

Press **Start** and FitQ plays your order. The gear opens **Playback settings**:

- **Pause after each move**: the video waits until you press Next.
- **Music instead of the video's sound**: Calm, Chill or Upbeat, picked from the video.
- **Mirror video**, an **on-screen timer**, a soft **chime** before each move.
- **Skip the talking** jumps past the intro and chat.

</td>
<td valign="top"><img src="docs/readme/settings.gif" alt="Playback settings: Pause after each move, Music with Calm, Chill, Upbeat, On-screen timer" width="260"></td>
</tr>
<tr>
<td valign="top">

### 3. Plan your week

**Schedule this video** puts it on a day in **My Week**; **Save to Library** keeps it for later.

- Set a time for each workout.
- Build a **routine**: several videos back to back.
- The **Library** holds every video, playlist, routine and My version.

</td>
<td valign="top"><img src="docs/readme/week.png" alt="My Week: workouts on days with times, the Library beside it" width="320"></td>
</tr>
<tr>
<td valign="top">

### 4. Take it to your calendar and phone

- **Add to calendar**: the week's workouts, each at its time, in Google, Apple or Outlook.
- **Open on phone**: scan the QR code and your version plays on your phone. Turn it sideways or tap full screen.

</td>
<td valign="top"><img src="docs/readme/calendar.gif" alt="Add to calendar: a time per workout, then Google Calendar, Apple Calendar or Outlook" width="300"></td>
</tr>
</table>

## Getting started

1. Install FitQ from the Chrome Web Store (link coming soon), or [build it from source](CONTRIBUTING.md).
2. Pin the FitQ icon to Chrome's toolbar.

No account, no sign-in, no key to paste.

## How to use it

1. **Open a workout video on YouTube.** The FitQ card shows the video split into moves. No card? Click the FitQ icon.
2. **Edit moves** (optional): drag, ⋯ for speed, Duplicate or Skip. Then **Done editing**.
3. **Save for next time** to keep it as My version.
4. **Start.** FitQ plays your version and moves on by itself; the gear opens Playback settings.
5. **Plan:** Schedule this video, then open **My Week** to set times, build routines, Add to calendar or Open on phone.

## How it works

- **Quick cut** at once, from the video's chapters and captions; a **better cut** follows in seconds from Gemini, through FitQ's small server. Each video is cut once and shared.
- **Your data stays in your Chrome:** versions, week and settings live in Chrome's local storage. Only the video's public link, title, channel and length go to the server. [Privacy policy](https://flowq-server.vercel.app/privacy).
- **Two permissions:** `storage` and `activeTab`. It runs only on youtube.com.

## Troubleshooting

- **No card on YouTube:** click the FitQ icon. After an update, reload the YouTube tab.
- **Moves look rough:** wait a few seconds for "Better moves are ready".
- **"Today's limit for cutting new videos is used up":** try again tomorrow; videos already cut still work.
- **No music:** click the page once; Chrome only plays sound after a click.

## Development

Setup, commands and the repo map: [CONTRIBUTING.md](CONTRIBUTING.md). Every product decision, dated: [docs/DECISIONS.md](docs/DECISIONS.md). The README pictures come from `scripts/demo/readme-shots.mjs` and `readme-gifs.py`.
