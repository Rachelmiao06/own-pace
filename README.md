<h1 align="center">
  <img src="docs/readme/banner.jpg" alt="FlowQ: your favorite workout, your way" width="728">
</h1>

<div align="center">

**A Chrome extension that turns any YouTube workout into moves you can rearrange.**

<a href="docs/demo/flowq-walkthrough.mp4">🎬 Demo film</a> • <a href="docs/store/tester-guide.md">🧪 Tester guide</a> • <a href="CONTRIBUTING.md">🛠 Build from source</a> • <a href="https://flowq-server.vercel.app/privacy">🔒 Privacy</a>

</div>

<br/>

<p align="center">
  <img src="docs/readme/demo.gif" alt="FlowQ in 20 seconds: tap the icon, the video splits into moves, rearrange them, press Start" width="440">
</p>

Follow-along videos are fixed: the teacher's order, the teacher's speed, the teacher's chatter. FlowQ splits the
video into moves. You drag them into your order, slow one down, do one twice, skip the talking. Then YouTube plays
your version.

**Status:** getting ready for a small Unlisted test on the Chrome Web Store.

## Features

<table>
<tr>
<td width="50%"><img src="docs/readme/cut.gif" alt="The video splits into moves"></td>
<td width="50%"><img src="docs/readme/edit.gif" alt="Dragging, slowing and duplicating moves"></td>
</tr>
<tr>
<td><b>Splits into moves</b>: switch it on and the video becomes a list of moves in seconds.</td>
<td><b>Make it yours</b>: drag, slow down, duplicate, skip. <b>Start</b> plays your version.</td>
</tr>
</table>

![The FlowQ card: Ready, Edit moves, and a move's ⋯ menu](docs/demo/flowq-short-live-card.jpg)

- **Pause after each move:** the video stops at the end of a move and waits until you press Next.
- **Skip the talking:** jumps past the intro, chat and outro.
- **Mirror video:** flips the picture so the teacher moves like your mirror.
- **On-screen timer:** the move and time left, even in fullscreen.

### Plan your week

![My Week with the Library beside it](docs/evals/2026-12-05-planning-panel/arrive-scheduled.jpg)

- **My Week:** put videos and routines on days, with a time.
- **Library:** every saved video, playlist, routine and your own versions.
- **Routines:** several videos back to back, planned like one.

### Calendar and phone

<table>
<tr>
<td width="62%"><img src="docs/evals/2026-12-05-planning-panel/cal-times.jpg" alt="Add to calendar: pick workouts and times"></td>
<td width="38%"><img src="docs/evals/2026-12-06-phone-fullscreen/fs-1-portrait.jpg" alt="Your version on a phone"></td>
</tr>
<tr>
<td><b>Add to calendar:</b> Google, Apple or Outlook, with a time for each workout.</td>
<td><b>Open on phone:</b> scan the code and follow along on your phone.</td>
</tr>
</table>

## Getting started

1. Install FlowQ from the Chrome Web Store (link coming with the test), or [build it from source](CONTRIBUTING.md).
2. Pin the FlowQ icon to Chrome's toolbar.
3. Open a workout video on YouTube and switch FlowQ on in its card.

No account, no sign-in, no key to paste.

## How it works

- **Quick cut** in your browser, from the video's captions and chapters.
- **Better cut** a few seconds later from Gemini, through FlowQ's small server. Each video is cut once and shared,
  so it stays fast and cheap.
- **Your data stays in your Chrome.** Your versions, week and settings live in Chrome's local storage. The server
  keeps only the shared cuts of public videos. [Privacy policy](https://flowq-server.vercel.app/privacy).
- **Two permissions:** `storage` and `activeTab`. It runs only on youtube.com.

## Troubleshooting

- **No card on YouTube:** click the FlowQ icon in the toolbar. After an update, reload the YouTube tab.
- **Moves look rough:** wait a few seconds; the better cut replaces the quick one ("Better moves are ready").
- **"Today's limit for cutting new videos is used up":** the shared daily budget ran out. Try again tomorrow; videos
  already cut still work.

## Development

Setup, commands, the repo map and how changes are made: [CONTRIBUTING.md](CONTRIBUTING.md). Every product decision,
dated: [docs/DECISIONS.md](docs/DECISIONS.md). Tests with personas and journeys: [docs/evals/](docs/evals/).
