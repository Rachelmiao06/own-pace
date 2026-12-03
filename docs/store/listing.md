# Chrome Web Store listing: Unrush

Text to paste into the Chrome Web Store developer dashboard ("Store listing" tab). Written 2026-12-03 against
`main` at 0ba2e81 (with My Week, its background service worker and the Google Calendar link). Describes the
product as it is on that `main`. Nothing here has been submitted.

## Name

**Unrush**

The dashboard takes the name from `public/manifest.json` (`"name": "Unrush"`); it cannot be typed separately.
No "YouTube" in the name on purpose (see `checklist.md`, rejection reasons). "Unrush" has not been
trademark-checked (`docs/DECISIONS.md`, 2026-12-02); do a quick search before going Public.

## Short description (summary)

The dashboard also takes this from the manifest (`description`, 132 characters at most). Current text, 116
characters, fine as it is:

> Cuts YouTube follow-along workout videos into moves. Remove, repeat and reorder them, and practise your own version.

Optional alternative if Rachel wants the summary to say it works without any account (would need a manifest
change, a shared file, in its own PR; 111 characters):

> Cut a follow-along workout video on YouTube into moves. Skip, repeat or reorder them and play your own version.

## Detailed description

Paste as plain text (the store shows no Markdown; blank lines and "•" bullets survive).

```
Unrush turns a follow-along workout video on YouTube into a list of moves you can edit.

Open a yoga, stretching, HIIT, dance or strength video on YouTube and switch Unrush on. It cuts the video into
moves, using the creator's chapters or the video's captions. Then make it yours:

• Remove a move you don't want to do
• Repeat a move you want more of
• Drag moves into a different order
• Slow a move down or speed it up
• Turn on "Wait for me" so the video holds after each move until you're ready

Unrush plays your version straight through on YouTube, with a soft chime before the next move. Save it as your
preference and it plays the same way next time.

My Week: put your videos into sessions, place them on the days you want to train, and add a day to Google
Calendar if you like.

Works without any account or key. Optional: if you have your own Google Gemini API key, add it in the settings
and Gemini watches the video to find the moves, which also works for videos with no talking. Google charges that
use to your key (about 3 US cents for a 20-minute video at Google's list price).

Private by design: your edits, sessions and settings stay in your browser. Unrush has no server and no account,
collects nothing, and sends nothing to its makers. With a Gemini key, only the video's public link, title,
channel name and length go to Google (details in the privacy policy).

Unrush is not affiliated with, endorsed by or sponsored by YouTube or Google.
```

Notes on the text:
- "Cuts the video into moves, using the creator's chapters or the video's captions": this is what happens
  without a key (`src/features/moves/moves.ts`). A video with neither usable chapters nor talking captions gets
  "couldn't read" and plays as usual (`docs/DECISIONS.md`, 2026-12-03 "the cut"). The text does not promise
  every video works.
- Only features that are on are listed. Music, sharing, classes, the practice log and "Hold longer" are off
  (`src/shared/flags.ts`) and are not mentioned.
- The Anthropic key section on the options page is not mentioned (see `risks.md`, item 3).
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
Unrush lets people practise YouTube follow-along workout videos at their own pace: it cuts the video they are
watching into moves, lets them remove, repeat, reorder and slow down those moves, and plays their edited version
on YouTube. The My Week page plans which of those workout videos to practise on which day.
```

Why My Week is named: it is a second screen, so the statement says it serves the same purpose (planning the same
workout videos), which keeps it inside "single purpose".

## Other listing fields

| Field | Value |
| --- | --- |
| Official URL | Leave empty (no site). |
| Homepage URL | Optional. Could be the hosted privacy-policy page's parent, or empty. |
| Support URL / email | Rachel's choice. A contact email is required on the account anyway (see `checklist.md`). |
| Mature content | No. |
| Promo video | Optional, must be a YouTube link. `docs/demo/unrush-demo-30s.mp4` would need to be uploaded to YouTube first (Unlisted is fine). |
| Screenshots | `docs/demo/store-shot-1-cutting.png` … `store-shot-5-first.png` (1280×800, checked). They show the card only; the card and My Week are being redesigned in another session, so re-check them (and add a My Week shot) after that lands. |
| Small promo tile (440×280) | `docs/store/promo-tile-440x280.png` (this folder). |
| Store icon (128×128) | `public/icons/icon-128.png`, see `icon-check.md`. |
