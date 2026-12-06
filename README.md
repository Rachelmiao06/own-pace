# FlowQ

**Make any workout video yours.**

FlowQ is a Chrome extension for follow-along workout videos on YouTube (yoga, stretching, HIIT, pilates, dance).
Switch it on and it splits the video into moves. Drag them into your own order, slow one down, repeat it, skip the
talking, and let the video wait for you after each move. Then plan your week and take it to your calendar and phone.

![FlowQ short film, one frame every 2 seconds](docs/demo/flowq-short-strip.jpg)

Demo films: [`docs/demo/flowq-short.mp4`](docs/demo/flowq-short.mp4) (20 s, for social) ·
[`docs/demo/fitq-demo.mp4`](docs/demo/fitq-demo.mp4) (69 s screen recording). What is real and what is staged in
each: [`docs/demo/README.md`](docs/demo/README.md).

**Status (2026-12-06):** working build on `main`, getting ready for an **Unlisted** Chrome Web Store test with a few
friends. Most testing runs in headless Chrome; anything not tried in a real Chrome is marked *unverified* in the
PRs and feature READMEs.

## What it does

### On YouTube: the FlowQ card

![The card: Ready, Edit moves, and a move's ⋯ menu](docs/demo/flowq-short-live-card.jpg)

- **Cut into moves.** Switch FlowQ on and the video becomes a list of moves with their lengths, shown on a timeline.
- **Edit moves.** Drag a move anywhere (a drag to the top lands first), and from a move's **⋯**: speed (0.75× …),
  **Duplicate** to do it twice, **Skip**. Skipped moves can be restored; **Reset to original** undoes everything.
- **Play your version.** **Start** plays your order straight through on YouTube. **Use original this time** plays
  the video as it was.
- **Playback settings** (the gear): **Pause after each move** (the video stops when a move ends and waits until you
  press Next), **Skip the talking** (jumps past intro, chat and outro), **Mirror video**, **On-screen timer** (the
  move and time left, even in fullscreen), and a soft chime before the next move.
- **Save to Library** or **Schedule this video** onto a day of My Week, right from the card.

### My Week and Library

![My Week with the Library beside it](docs/evals/2026-12-05-planning-panel/arrive-scheduled.jpg)

- **My Week**: a weekly planner. Each day holds videos or routines with a time (or All day); **Change date or
  time**, remove, and see what is coming.
- **Library**: every saved video, playlist, routine and "My version". **Import** a YouTube video or playlist link.
- **Routines**: several videos played one after another (**Create routine**), scheduled like a single video.

### Calendar and phone

- **Add to calendar**: tick the workouts of the week, give each a time, then **Choose calendar**: Google, Apple or
  Outlook. One workout on Google or Outlook opens a prefilled event; several, or Apple, download one `.ics` file.
  Each event carries a phone link. Later changes in FlowQ don't update events already added.
- **Open on phone**: a QR code and link to [fitq.app/play](https://fitq.app/play/), a small web page that plays your
  version on the phone (phones can't run the extension). **Full screen** on the phone, and sideways fills the
  screen.

## How the cut works

1. **Quick cut** in the browser, from the video's captions and chapters (`src/features/moves/`). Ready in seconds.
2. **Better cut** with Gemini through the **FlowQ cut server** (`server/`, Vercel project `flowq-server`). Nobody
   pastes a key: the server adds Rachel's Gemini key, which lives only in Vercel's settings and is never bundled in
   the extension. Each answer is cached for everyone, so a video is paid for once (about $0.0066 per 5-minute
   piece), and daily caps keep the total under about $3.30 a day. If the server is busy or out of credit, the card
   keeps the quick cut.

## Your data

- Everything you make (cuts, your versions, My Week, Library, settings) stays in **your Chrome**
  (`chrome.storage.local`). No account, no sign-in. Uninstalling FlowQ removes it.
- The cut server keeps the cut of each public YouTube video (shared by everyone) and, for long routines' phone
  links, the routine's video ids, titles and move times. It never keeps who you are; the network address is used
  only as a hash for the daily cap.
- Permissions: `storage` and `activeTab`; runs only on `https://www.youtube.com/*`.
- Privacy policy: https://flowq-server.vercel.app/privacy

## Try it from source

```bash
npm install
```

```bash
npm run build
```

Then open `chrome://extensions`, switch on **Developer mode**, click **Load unpacked** and pick the `dist` folder.
Open any workout video on YouTube and switch FlowQ on in the card.

After a rebuild, click ↻ on FlowQ's card in `chrome://extensions` and reload the YouTube tab. `npm run dev` rebuilds
on save. Before saying something works: `npm run typecheck`, `npm run lint`, `npm test`.

## Repo map

| Folder | What lives there |
| --- | --- |
| `src/content/index.ts` | Entry point on YouTube; assembles the features, no feature logic |
| `src/features/<name>/` | One folder per feature: `panel` (the card), `moves` (the cut), `playback`, `edit`, `week`, `classes` (routines), `play` (phone links), `captions`, `mirror`, `music`, `log`. Each has its own README |
| `src/pages/` | Extension pages: `week` (My Week and Library), `home`, `popup`, and `play` (the phone page at fitq.app/play) |
| `src/shared/`, `src/lib/` | Shared types and design tokens (`tokens.css`); one file per outside tool (Gemini, the cut server, QR) |
| `server/` | The FlowQ cut server (see `server/README.md`) |
| `public/` | `manifest.json`, icons, page HTML |
| `docs/` | `SPEC.md`, `DECISIONS.md` (every product decision, dated), `store/` (Chrome Web Store listing, privacy, checklist), `demo/`, `evals/` and `qa/` (user-journey tests and error analyses) |

How work is done here (one feature = one branch = one PR, design tokens only, keys never in the extension):
[`CLAUDE.md`](CLAUDE.md).
