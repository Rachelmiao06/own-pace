# Store screenshots

Five 1280×800 PNG screenshots (RGB, no alpha) for the Chrome Web Store listing, taken 2026-12-06 from `main`
after the FitQ rename (#189). Upload them in this order.

| File | What it shows |
| --- | --- |
| `1-split-into-moves.png` | The FitQ card beside a YouTube yoga class right after it split the class into moves: Ready, Start, the move list with each move's length. |
| `2-edit-moves.png` | Edit moves: Downward dog at 0.75× with its ⋯ open (speed chip, Duplicate, Skip), its copy below, Right leg flow skipped (struck through, Restore), and Low lunge right being dragged to the top. |
| `3-my-version-playing.png` | My version playing (from Low lunge right, the move dragged first) with Playback settings open: Pause after each move, Music instead of the video's sound (Calm), On-screen timer and Chime on. |
| `4-my-week.png` | My Week for Dec 7 to 13: a Morning routine (2 videos), the yoga class twice and a stretch twice, with the Library pane beside it showing the class's details: My version and its saved edits (Right leg flow skipped, Downward dog at 0.75× and ×2, order changed). |
| `5-open-on-phone.png` | Open on phone: the QR code that opens that workout on a phone. |

## How they were made

Real extension, nothing staged or painted over: `scripts/demo/store-shots.mjs` drives headless Chrome for Testing
from `scripts/evals/start.sh` (muted, every `<video>` muted, fresh profile, its own CDP port), draws each page at 2×
device scale and downsizes it to 1280×800. The class's moves are FitQ's own cut from the FitQ cut server (one call),
saved as `scripts/evals/fixtures/cut-doron-Cy1oZLVK2vo-2026-12-06.json` so a rerun makes no server call. My Week's
workouts, days and times, and the saved version are seeded into the extension's storage by the script (made up, the
same edits as shot 2).

On YouTube, recommendations, comments, the description, the channel watermark and promo pop-ups are hidden
(`scripts/demo/hide.css` plus a few rules in the script), so no other creator's content appears.

## Licences

| Content | Source | Licence |
| --- | --- | --- |
| The class on YouTube (shots 1 to 3) and its thumbnail (shots 1 to 5) | "30 Minute Full Body Vinyasa Yoga Class" by Doron Yoga, https://www.youtube.com/watch?v=Cy1oZLVK2vo | Creative Commons Attribution (YouTube's CC BY), as the video's page states |
| The stretch thumbnail in My Week (shots 4 and 5) | "12 Min Daily Stretch Routine (Improve Full Body Flexibility)" by Action Jacquelyn, https://www.youtube.com/watch?v=JhzUnwii3MU | Creative Commons Attribution (YouTube's CC BY) |
| YouTube's page (header, player, title, channel line) | youtube.com, signed out | Not ours: YouTube's interface and logo |
| FitQ card, My Week, logo | This repo | Ours. Geist and IBM Plex Mono are SIL OFL (`public/fonts/`). |

Not checked on a real phone: the QR code was not scanned.
