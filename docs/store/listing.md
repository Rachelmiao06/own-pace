# Chrome Web Store listing: FlowQ

Text to paste into the Chrome Web Store developer dashboard ("Store listing" tab). Written 2026-12-03; updated
2026-12-05 for the cut server (no key needed). Nothing here has been submitted.

## Name

**FlowQ**

The dashboard takes the name from `public/manifest.json` (`"name": "FlowQ"`); it cannot be typed separately.
No "YouTube" in the name on purpose (see `checklist.md`, rejection reasons). "FlowQ" had a quick web
check on 2026-12-05: no live US mark, used only outside fitness (`docs/DECISIONS.md`, name check). Search the USPTO
directly before going Public.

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
FlowQ turns a follow-along workout video on YouTube into a list of moves you can edit.

Open a yoga, stretching, HIIT, dance or strength video on YouTube and switch FlowQ on. It cuts the video into
moves in seconds. Then make it yours:

• Remove a move you don't want to do
• Repeat a move you want more of
• Drag moves into a different order
• Slow a move down or speed it up
• Turn on "Wait for me" so the video holds after each move until you're ready

FlowQ plays your version straight through on YouTube, with a soft chime before the next move. Save it as your
preference and it plays the same way next time.

My Week: put your videos into sessions, place them on the days you want to train, and add a day to Google
Calendar if you like.

No account, no key, nothing to set up: FlowQ has Google's Gemini watch the video to find the moves, which also
works for videos with no talking. A video is cut once and remembered, so popular videos are ready at once.

Private by design: your edits, sessions and settings stay in your browser. To find the moves, only the video's
public link, title, channel name and length are sent to FlowQ's server and Google, never anything about you
(details in the privacy policy).

FlowQ is not affiliated with, endorsed by or sponsored by YouTube or Google.
```

Notes on the text:
- "Cuts the video into moves in seconds": the quick cut (chapters or captions) shows at once and Gemini's cut
  through FlowQ's server replaces it after about 10 to 20 seconds (`src/features/moves/moves.ts`). Past the daily
  limit only the quick cut is made. The text does not promise every video works.
- Only features that are on are listed. Music, sharing, classes, the practice log and "Hold longer" are off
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
FlowQ lets people practise YouTube follow-along workout videos at their own pace: it cuts the video they are
watching into moves, lets them remove, repeat, reorder and slow down those moves, and plays their edited version
on YouTube. The My Week page plans which of those workout videos to practise on which day.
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
| Screenshots | `docs/demo/store-shot-1-cutting.png` … `store-shot-5-first.png` (1280×800, checked). They show the card only; the card and My Week are being redesigned in another session, so re-check them (and add a My Week shot) after that lands. |
| Small promo tile (440×280) | `docs/store/promo-tile-440x280.png` (this folder; redrawn 2026-12-05 with the FlowQ icon and tagline). |
| Store icon (128×128) | `public/icons/icon-128.png` (the heart-play icon, 2026-12-05). |
