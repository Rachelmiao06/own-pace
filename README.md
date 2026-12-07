<h1 align="center">
  <img src="docs/readme/banner.jpg" alt="FitQ: your favorite workout, your way" width="728">
</h1>

<div align="center">

**Turn any YouTube workout into moves you can rearrange, then plan your week around them.**

<a href="#getting-started">⬇️ Install</a> • <a href="#how-to-use-it">👟 How to use it</a> • <a href="docs/store/tester-guide.md">🧪 Tester guide</a> • <a href="CONTRIBUTING.md">🛠 Build from source</a> • <a href="https://flowq-server.vercel.app/privacy">🔒 Privacy</a>

</div>

<br/>

<p align="center">
  <img src="docs/readme/hero.png" alt="The FitQ card beside a YouTube yoga class: the video split into a list of moves, with Start and Edit moves" width="880">
</p>

## Features

<table>
<tr>
<td width="50%" valign="top"><img src="docs/readme/drag.gif" alt="Edit moves: a move is dragged to the top of the list"></td>
<td width="50%" valign="top"><img src="docs/readme/menu.gif" alt="A move's ⋯ menu: speed 0.75×, Duplicate, Skip"></td>
</tr>
<tr>
<td><b>Split into moves.</b> FitQ cuts the video into moves. <b>Edit moves</b>: drag them into your order.</td>
<td><b>Make each move yours.</b> ⋯ sets its speed, <b>Duplicate</b> or <b>Skip</b>. <b>Restore</b> or <b>Reset to original</b> undoes it.</td>
</tr>
<tr>
<td valign="top"><img src="docs/readme/save.gif" alt="Done editing, then Save for next time: the card now says My version"></td>
<td valign="top"><img src="docs/readme/my-version.png" alt="The card opened later: My version, with Use original this time"><br><br><img src="docs/readme/settings.gif" alt="Playback settings: Pause after each move, Music with Calm, Chill, Upbeat, On-screen timer"></td>
</tr>
<tr>
<td><b>Save for next time.</b> The video opens as <b>My version</b> from then on.</td>
<td><b>Use original this time</b> keeps your version for later. <b>Playback settings:</b> pause after each move, mirror, music instead of the video's sound (Calm · Chill · Upbeat), an on-screen timer, a chime, skip the talking.</td>
</tr>
</table>

### Plan your week

<p align="center"><img src="docs/readme/week.png" alt="My Week: a routine and videos on days with times, the Library beside the calendar" width="880"></p>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/readme/schedule.gif" alt="Schedule this video: a day picker on the card, then Scheduled for Wed"></td>
<td width="50%" valign="top"><img src="docs/readme/routine.png" alt="A routine's details: Video order, My version and its Saved edits, Edit on YouTube"></td>
</tr>
<tr>
<td><b>Schedule this video</b> or <b>Save to Library</b>, right from the card.</td>
<td><b>Routines:</b> several videos back to back, each with its own My version.</td>
</tr>
</table>

<p align="center"><img src="docs/readme/library.png" alt="The Library: a routine and two videos, one with My version; tabs for Playlists, Routines, My versions" width="760"></p>

**Library:** every video, playlist, routine and My version in one place. **Import** a YouTube video or playlist link.

### Calendar and phone

<p align="center"><img src="docs/readme/calendar.gif" alt="Add to calendar: a time per workout, untick one, then Google Calendar, Apple Calendar or Outlook" width="560"></p>

**Add to calendar:** the week's workouts, a time for each, in Google, Apple or Outlook.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/readme/qr.png" alt="Open on phone: a QR code for the workout"></td>
<td width="50%" valign="top"><img src="docs/readme/phone.png" alt="The phone page with its My version sheet: Right leg flow skipped, Downward dog at 0.75× and twice, move order changed"></td>
</tr>
<tr>
<td><b>Open on phone:</b> scan the code with your phone's camera.</td>
<td><b>The phone page</b> plays your version. <b>Full screen</b> or turn it sideways; on iPhone, YouTube's own full-screen button.</td>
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
