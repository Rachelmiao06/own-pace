<h1 align="center">
  <img src="docs/readme/banner.jpg" alt="FlowQ: your favorite workout, your way" width="728">
</h1>

<div align="center">

**A Chrome extension that turns any YouTube workout into moves you can rearrange.**

<a href="docs/demo/flowq-walkthrough.mp4">🎬 Demo film</a> • <a href="docs/store/tester-guide.md">🧪 Tester guide</a> • <a href="CONTRIBUTING.md">🛠 Build from source</a> • <a href="https://flowq-server.vercel.app/privacy">🔒 Privacy</a>

</div>

<br/>

<p align="center">
  <img src="docs/readme/hero.jpg" alt="The FlowQ card beside a YouTube HIIT class, the video split into a list of moves" width="880">
</p>

Follow-along videos are fixed: the teacher's order, the teacher's speed, the teacher's chatter. Click the FlowQ icon and
the video becomes a list of moves you can change. Then YouTube plays your version.

**Status:** getting ready for a small Unlisted test on the Chrome Web Store.

## Features

<table>
<tr>
<td width="50%"><img src="docs/readme/edit.jpg" alt="Edit moves: Jumping jacks skipped, High knees at 0.75×"></td>
<td width="50%"><img src="docs/readme/saved.jpg" alt="The saved list: My version, with the skipped move and the repeat"></td>
</tr>
<tr>
<td><b>Make it yours.</b> Skip a move, slow one down, do one twice, drag them into your order.</td>
<td><b>Save for next time.</b> The video opens as your version from then on.</td>
</tr>
</table>

Also in the card: **Pause after each move** (rest as long as you need, then Next), **Skip the talking**, **Mirror
video**, and an **on-screen timer** that stays in fullscreen.

### Plan your week

<img src="docs/readme/week.jpg" alt="My Week: workouts and a routine on days, the Library beside it" width="880">

Put videos and routines (several videos back to back) on days. Every saved video, playlist and version waits in the
Library. **Add to calendar** sends the week to Google, Apple or Outlook.

### On your phone

<table>
<tr>
<td width="32%"><img src="docs/readme/phone.jpg" alt="The phone page: My version, with what it changes"></td>
<td width="68%"><img src="docs/readme/phone-sideways.jpg" alt="Your version full screen on a phone turned sideways"></td>
</tr>
<tr>
<td><b>Open on phone:</b> scan the code; it plays your version.</td>
<td>Turn it sideways for full screen, with a small timer.</td>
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
