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

Paste as plain text (the store shows no Markdown; blank lines and "•" bullets survive).

```
FitQ turns a follow-along workout video on YouTube into a list of moves you can change.

Open a yoga, pilates, stretching, HIIT, dance or strength video on YouTube and click the FitQ icon. It splits the
video into moves in seconds. Then make it yours:

• Drag moves into your own order
• Slow a move down, do it twice, or skip it
• Skip the talking at the start and end
• Save it as "My version": the video opens that way next time

Follow along at your pace:

• Pause after each move: the video waits until you press Next
• Music instead of the video's sound: calm, chill or upbeat
• Mirror the video, an on-screen timer, and a soft chime before each move

Plan your week:

• Schedule a video on a day, or save it to your Library
• Build routines of several videos
• Add your workouts to Google Calendar, Apple Calendar or Outlook
• Open a workout on your phone with a QR code

No account, no key, nothing to set up. FitQ has Google's Gemini watch the video to find the moves, which also
works for videos with no talking. A video is cut once and remembered, so popular videos are ready at once.

Private by design: your versions, week and settings stay in your browser. To find the moves, only the video's
public link, title, channel name and length are sent to FitQ's server and Google, never anything about you
(details in the privacy policy). The music is public-domain (CC0).

FitQ is not affiliated with, endorsed by or sponsored by YouTube or Google.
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
| Screenshots | `docs/store/screenshots/1-split-into-moves.png` … `5-open-on-phone.png` (1280×800 PNG, no alpha). The card on YouTube, Edit moves, My version playing, My Week, Open on phone; see `docs/store/screenshots/README.md`. |
| Small promo tile (440×280) | `docs/store/promo-tile-440x280.png` (this folder; redrawn 2026-12-05 with the FitQ icon and tagline). |
| Store icon (128×128) | `public/icons/icon-128.png` (the heart-play icon, 2026-12-05). |
