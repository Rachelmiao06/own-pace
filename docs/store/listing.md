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

Rewritten 2026-12-08 for the reader (Rachel: write for the intent, not Unhook's or Enhancer's structure): the person
doing a YouTube workout at home. It opens with their problem (the video doesn't wait), then each feature as what it
lets them do, grouped by what they want (keep up, make it theirs, stick with it).
Paste as plain text (the store shows no Markdown; blank lines and "•" bullets survive).

```
Follow along with YouTube workouts at your own pace, one move at a time.

Workout videos don't wait for you. The instructor moves on while you're still getting into position, you reach for the mouse to pause, and you sit through the same long intro every time. FitQ splits any workout video into its moves, so the video works the way you do: it waits after each move, slows down the hard ones, and skips what you don't need.

Made for yoga, pilates, stretching, HIIT, dance and strength classes on YouTube. No account, nothing to set up.

What you can do:

Keep up, without rushing
• Pause after each move: the video stops when a move ends and waits until you press Next.
• Chime: a soft ding before the next move, so you don't have to watch the screen.
• On-screen timer: which move you're on and how long is left, even in fullscreen.
• Mirror: flip the video so it moves like your reflection.

Make the workout yours
• Every move, listed: see the whole class at a glance, with each move's length.
• Slow down, repeat or skip: take a hard move at 0.75×, do it twice, or skip one you don't want.
• Reorder: drag moves into the order that suits you.
• Skip the talking: jump past the intro and the outro.
• My version: save your changes, and the video opens that way next time.
• Music instead of the talking: calm, chill or upbeat music in place of the video's sound.

Stick with it
• My Week: put workouts on the days you'll do them, and build routines from several videos.
• Add to calendar: Google Calendar, Apple Calendar or Outlook.
• Open on phone: scan a QR code to take today's workout with you.

Private by design: your versions, week and settings stay in your browser. To find the moves, only the video's public link, title, channel name and length are sent to FitQ's server and Google's Gemini, never anything about you. The music is public-domain (CC0).

Open your next workout video and do it at your pace.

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
| Screenshots | `docs/store/screenshots/1-any-video.png` … `5-open-on-phone.png` (1280×800 PNG, no alpha). Framed with a headline: any workout video, the video waits for you, make it yours, stick with it, take it with you; see `docs/store/screenshots/README.md`. |
| Small promo tile (440×280) | `docs/store/promo-tile-440x280.png` (this folder; redrawn 2026-12-05 with the FitQ icon and tagline). |
| Store icon (128×128) | `public/icons/icon-128.png` (the heart-play icon, 2026-12-05). |
