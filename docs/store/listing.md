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

Rewritten 2026-12-08 (Rachel: "not straightforward enough, see the examples"): like Unhook's and Enhancer's, the
first line says plainly what it does, then one short paragraph, then features as "name: what it does", grouped.
Paste as plain text (the store shows no Markdown; blank lines and "•" bullets survive).

```
Split any YouTube workout video into moves. Slow down, repeat, skip or reorder them, and pause after each move.

FitQ adds a list of moves next to any YouTube workout video: yoga, pilates, HIIT, stretching, dance or strength. Edit the moves into your own version, and the video waits for you after each one. Turn it on from the card next to the video.

Key features:

Edit the workout:
• Move list: every move in the video, with its length.
• Slow down: play a hard move at 0.75×.
• Repeat: do a move twice.
• Skip: drop a move you don't want, or skip the talking at the start and end.
• Reorder: drag moves into your own order.
• My version: your changes are saved, and the video opens that way next time.

Follow along:
• Pause after each move: the video waits until you press Next.
• Music: calm, chill or upbeat music instead of the video's sound.
• Chime: a soft ding before each new move.
• On-screen timer: the current move and the time left, even in fullscreen.
• Mirror: flip the video left to right.

Plan your week:
• My Week: put workouts on days, and build routines from several videos.
• Add to calendar: Google Calendar, Apple Calendar or Outlook.
• Open on phone: scan a QR code to take the workout with you.

No account, nothing to set up. Your versions, week and settings stay in your browser. To find the moves, only the video's public link, title, channel name and length are sent to FitQ's server and Google's Gemini, never anything about you.

-----

FitQ is a third-party extension and is not affiliated with, endorsed by or sponsored by YouTube or Google. YouTube is a trademark of Google LLC.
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
