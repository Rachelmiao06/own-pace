# Chrome Web Store listing: FitQ

Text to paste into the Chrome Web Store developer dashboard ("Store listing" tab). Written 2026-12-03; updated
2026-12-05 for the cut server (no key needed). Nothing here has been submitted.

## Name

**FitQ**

The dashboard takes the name from `public/manifest.json` (`"name": "FitQ"`); it cannot be typed separately.
No "YouTube" in the name on purpose (see `checklist.md`, rejection reasons). USPTO checked on
2026-12-06 (tmsearch.uspto.gov): the only "FITQ" marks are dead (WebMD, cancelled; Caleres footwear, abandoned), and
every "FITIQ" mark is dead too. "FLOWQ", the name before, has three live applications by Flow IP Holdings (class 9,
35, 42, filed 2026-10-13), which is why the product went back to FitQ (`docs/DECISIONS.md`, 2026-12-06).

## Short description (summary)

The dashboard also takes this from the manifest (`description`, 132 characters at most). Current text, 88
characters, chosen by Rachel on 2026-12-05:

> Splits YouTube workouts into individual moves you can edit and save as your own version.

## Detailed description

Rachel's own draft (2026-12-08), with three additions: • bullets (the store shows plain text, so * would show as
*), the music line, and the privacy line. Edit the moves comes first, as the main feature. The opening
follows Unhook's: what it does in one line, one sentence listing everything, then what it works with (Rachel: leave the
reader with what this is, not a question), and a short FEATURES list like Unhook's OPTIONS.
Paste as plain text (the store shows no Markdown; blank lines and "•" bullets survive).

```
Split YouTube workout videos into moves you can slow down, repeat, skip, reorder, and pause after.

A browser extension for YouTube follow-along workouts that turns any class into a list of moves, including the intro and outro to skip, a speed for each move, moves to do twice, your own order, a pause after every move, a chime before the next one, and music instead of the talking. Save it as My version and follow every workout at your own pace!

Works with any workout video on YouTube: yoga, Pilates, stretching, HIIT, dance, and strength, even videos with no chapters or no talking. No account required. Take your workout to your phone with a QR code.

FEATURES:
- Edit the moves
  - Jump to any move
  - Slow down a move
  - Repeat a move
  - Skip a move
  - Reorder moves
  - Skip the talking (intro, outro, chat)
  - Save as My version
- Keep up
  - Pause after each move
  - Chime before the next move
  - On-screen timer, even in fullscreen
  - Mirror the video
  - Music instead of the video's sound (calm, chill, upbeat)
- Plan your week
  - Import a YouTube playlist as a routine
  - Build routines from several videos
  - Schedule workouts in My Week
  - Add to Google Calendar, Apple Calendar, Outlook
  - Open on your phone with a QR code

More features coming soon!

Private by design. Your versions, week, and settings stay in your browser. To find the moves, only the video's public link, title, channel name, and length are sent to FitQ's server and Google's Gemini, never anything about you.

FitQ is a third-party extension and is not affiliated with, endorsed by, or sponsored by YouTube or Google. YouTube is a trademark of Google LLC.
```

Notes on the text:
- "Cuts the video into moves in seconds": the quick cut (chapters or captions) shows at once and Gemini's cut
  through FitQ's server replaces it after about 10 to 20 seconds (`src/features/moves/moves.ts`). Past the daily
  limit only the quick cut is made. The text does not promise every video works.
- Only features that are on are listed (2026-12-06): sharing, the practice log and "Hold longer" are off
  (`src/shared/flags.ts`) and are not mentioned.
- The optional own-key and Anthropic sections of the settings page are not mentioned (see `risks.md`, item 3).
- The "not affiliated" line is a common safe practice for extensions that name a third-party site.

## Category

**Lifestyle → Well-being** (closest fit: a fitness practice tool). Second choice: Lifestyle → Entertainment.
Not Productivity; reviewers check that the category matches the purpose.

## Language

**English (United States)**. All interface text is English (`src/**/content.ts`); there is no `_locales/`
folder, so there is one listing language.

## Single purpose statement

For the "Privacy practices" tab, "Single purpose description" box:

```
FitQ lets people practise YouTube follow-along workout videos at their own pace: it cuts the video they are
watching into moves, lets them remove, repeat, reorder and slow down those moves, and plays their edited version
on YouTube, with optional music instead of the video's sound. The My Week page plans which of those workout videos
to practise on which day and can add them to the person's calendar or open them on a phone.
```

Why My Week is named: it is a second screen, so the statement says it serves the same purpose (planning the same
workout videos), which keeps it inside "single purpose".

## Other listing fields

| Field | Value |
| --- | --- |
| Official URL | Leave empty (no site). |
| Homepage URL | Optional; leave empty. |
| Support URL / email | Leave empty to use the store's own Support tab (the privacy policy points there). |
| Mature content | No. |
| Promo video | Optional, must be a YouTube link. `docs/demo/fitq-demo-30s.mp4 (recorded under the old name FitQ; re-record before using)` would need to be uploaded to YouTube first (Unlisted is fine). |
| Screenshots | `docs/store/screenshots/1-any-video.png` … `5-open-on-phone.png` (1280×800 PNG, no alpha). Framed with a headline: own pace, make it yours, everything to keep up, stick with it, take it with you; see `docs/store/screenshots/README.md`. |
| Small promo tile (440×280) | `docs/store/promo-tile-440x280.png` (this folder; redrawn 2026-12-08: the logo and name big on pink, "Workouts at your own pace", by `scripts/demo/store-tile.mjs`). |
| Store icon (128×128) | `public/icons/icon-128.png` (the heart-play icon, 2026-12-05). |
