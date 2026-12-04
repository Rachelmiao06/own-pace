# Which captions to cut a non-English video from, and what to say when nothing names moves (issue 111)

**In one line:** read the captions through YouTube's transcript panel, naming the track we want. Pick the track in
this order: one **the creator wrote in English**, else the video's **own language**, else YouTube's default. On five
Japanese and Korean classes, the English captions gave about twice as many moves as their own language, so accuracy
wins over native names. One setting flips it (`captionsContent.preferWrittenEnglish`). The no-moves line now names
one of seven true cases, and says what the user can do.

Measured 2026-12-03, signed out, from a real youtube.com page in headless Chrome for Testing, muted (requests made
from the page with `credentials: "omit"`, as the content script makes them), plus the same requests from Node.

## 1. What YouTube tells us

### The track list
`captions.playerCaptionsTracklistRenderer` in a player response:
- `captionTracks[]`: `languageCode` ("ja", "zh-TW", "en-US"), `kind: "asr"` on auto-generated tracks (none on
  person-written ones), `vssId` (".en" written, "a.ja" auto), `baseUrl` (the track file), and `isTranslatable`.
- `audioTracks[]` with `audioTrackId` ("ja.4", "en-US.10"), plus `defaultAudioTrackIndex`.

**Which player request.** The web client's player request, made from the content script, came back
`UNPLAYABLE` with **no tracks** on all 6 videos tried: "The page needs to be reloaded". The page's own request
carries tokens we can't make. The **Android** client's request (`ANDROID`, `20.10.38`, values from
youtube-transcript-api) lists every track, in 114 to 155 ms. Its `baseUrl`s carry no `exp=xpe`, so they need no
token. This is the track list both routes now use (`fetchTrackList`).

### The spoken language
- **Dubbed videos:** five of the six videos had an English auto-dub. In the audio formats, the original is the one
  whose id ends in `.4`, and YouTube names it "Japanese original". The dub is `en-US.10`, and in an `hl=en` request
  it is marked `audioIsDefault`. `defaultAudioTrackIndex` in the caption renderer pointed to the original in all five,
  but we now look for `.4` first, so the choice doesn't hang on a field that may follow the viewer's language.
- **No audio info** (most single-language videos): the language of the one auto-generated track is the spoken
  language. That is how YouTube makes it, and it was right for the Spanish, Japanese and Korean videos. **But it can
  be wrong.** Master Leung's Cantonese videos have auto-captions labelled Vietnamese (`DyWJdV-Hz88`) and Thai
  (`POIPNeRsgCI`). Asking for `a.vi` gives Vietnamese-looking nonsense. Guard: when the title is in kana, hangul or
  Chinese characters and the auto-captions claim another language, the spoken language is unknown, and YouTube's
  default track is used.
- `microformat.defaultAudioLanguage` is not in the Android answer, and the watch page HTML fetched signed out did not
  carry it, so it isn't used.

### Fetching a chosen track
| Way | Result on 6 videos (from the page) | Speed | Fragility |
|---|---|---|---|
| **A. Transcript panel naming the track** (`get_panel`, params field 6 = vssId, e.g. "a.ja") | Works. 33 to 216 sentence-sized lines in the asked language. Without field 6 it answers with YouTube's default track, which is the creator's English one when there is one, whatever `hl` says (`hl=ja` changed only the UI words) | 85 to 230 ms | The web client's own endpoint. Field 6 is undocumented, but it is how the panel's own continuation token names the track (`qgkUCgszVHRHWEZkcWloVRgBMgMuZW4=` → `.en`); a unit test checks our params against it byte for byte. An unknown track (".ja" when there is none) falls back to the default, so it fails softly |
| **B. Android track file** (`baseUrl`, XML, or `&fmt=json3`) | Works. 151 to 1043 word-sized fragments; XML and json3 hold the same events, json3 is 3× the bytes | 47 to 110 ms | Pretends to be the Android app. yt-dlp has had to change clients several times as YouTube tightened them. Web `baseUrl`s now need a PoToken (`exp=xpe` gives an empty 200; youtube-transcript-api raises `PoTokenRequired`, issue 592), and Android may follow |
| **C. Web player's track file** | No tracks at all from the content script (`UNPLAYABLE`); the page's own tracks carry `exp=xpe` and need a PoToken | none | Not usable without minting tokens |

`&tlang=` gives YouTube's machine translation. It is never used: it adds translation errors, and yt-dlp users report
HTTP 429 on auto-translated subtitles while original tracks are unaffected.

**What the open-source tools do.** youtube-transcript-api lists the tracks and takes an ordered language list. It
prefers person-written over generated tracks in the same language, and translates only on request. yt-dlp picks
subtitles by language codes the user gives (`--sub-langs`), separates `--write-subs` (written) from
`--write-auto-subs`, and since mid-2025 needs a PoToken for the web client's subtitles (PO Token Guide). Neither
guesses the spoken language. We have to, because the user never names one.

**Choice: A first, B as the backup, both from the Android track list.** The panel gives the sentence-sized lines the
English cut was tuned on, it is the web client's own endpoint, and it already worked as the main route. B stays the
backup: it starts after 2 s, or at once if the panel gives nothing. The cost is one more request per cut video (the
track list, about 0.15 s), made side by side with the others. The panel waits for it at most 1.5 s.

## 2. Which language to cut from: measured
Non-English videos where the creator also uploaded English captions. Panel lines run through the cut as it ships
(`movesFromCaptions`), no Gemini (`measure.ts` in the session scratchpad):

| Video | Spoken | Tracks | English captions → cut | Own language → cut |
|---|---|---|---|---|
| `3TtGXFdqihU` B-Flow, 17 min | ja (original `ja.4`, English auto-dub) | 15 written incl. .en, a.ja | **11 parts** (Plank, Downward dog, Chair pose…), longest 4 min | a.ja: 6 parts (アップドッグ, プランク…), longest 5 min |
| `tkQ6PRxNHck` YUMI TAKAMI, 23 min | ja | .en .ja a.ja | **25 parts**, longest 2.4 min | .ja (written): 12 parts, longest 11 min |
| `HCVb47eWgqA` オガトレ, 16 min | ja | .zh-TW .en .hi .ja a.ja .es | **11 parts** | .ja (written): 0 parts (the creator's chapters are used anyway: 14) |
| `3VouSaW_LPw` Thankyou BUBU, 20 min | ko | .en .ja a.ko | **14 parts** (March in place, Burpees, Squats…) | a.ko: 6 parts, one 9:39 |
| `szQ2ujCZW1Y` B-Flow, 23 min | ja | 15 written, a.ja | **19 parts** | a.ja: 9 parts, longest 6.7 min |
| `DyWJdV-Hz88` Master Leung, 6 min | Cantonese (auto-captions say vi) | .zh .en a.vi | 0 parts → the no-moves line | (a.vi would be nonsense; guarded) |
| `a376zRhSXXI` Xuan Lan, control | es | a.es only | (none) | 22 parts, same as before |
| `OMu6OKF5Z1k` Adriene, control | en | default | 41 parts, same as before | (none) |

The own-language cut is simpler than the English one (no lead-in sentences, no "into the pose" weighting; see
`quick-cut-languages.md`), so the gap comes from our word lists, not from the captions. Until the other-language cut
catches up, **a creator's English captions win.** The cost: those videos get English move names. Videos without
written English (most Spanish, German, French, Korean and Japanese classes in our samples) keep their own language.
English auto-captions alone don't count as written English.

**Options compared:**
1. Always the video's own language (the first version of this PR): native names, about half the moves.
2. **Written English first, else own language** (chosen): the finest cut we can make today, and the simplest rule.
   It is the panel's old behaviour for these videos, now asked for explicitly, plus the own-language choice and the
   Cantonese guard for everyone else.
3. Cut both and keep the finer list: best of both, but two caption reads per video and a second heuristic to judge
   "finer". Not worth it while option 2 wins on every video measured.

Flip it with `captionsContent.preferWrittenEnglish = false` if Rachel prefers native names.

## 3. The no-moves line: every case
The card shows it when no list could be made: no caption cut, no chapter list (fine, refined or rough), and no
Gemini cut.

| Case | How it is told | Sentence |
|---|---|---|
| No caption tracks, no chapters | track list empty, 0 chapters | "This video has no captions or chapters." |
| No caption tracks, chapters too few to use (< 3) | track list empty, chapters > 0 | "This video has no captions, and its chapters aren't moves." |
| Tracks listed but neither route could read them | no lines, track list > 0 | "This video's captions couldn't be read." (+ ", and its chapters aren't moves.") then "Reload the page to try again." |
| Captions in a script with no word list (Hindi, Thai, Russian, Arabic…) | over half the letters outside Latin, Chinese, kana and hangul (`readableScript`) | "This video's captions are in a language Unrush can't read yet." (+ chapters clause) |
| Captions read, no moves named | lines read, readable script | "This video's captions don't name the moves." |
| …and the chapters aren't moves either | as above, chapters > 0 | "This video's captions and chapters don't name the moves." |

Junk chapters alone no longer reach this line: since #108 they are shown as rough chapters.

**Then what the user can do:**
- No Gemini key: "Unrush can still cut it, in any language, if you add a Gemini key in Settings (click the Unrush icon
  in Chrome's toolbar, then Settings)."
- Key saved, limit used up / too slow / failed: Gemini's own lines, unchanged ("Gemini's free daily limit is used up.
  Try again tomorrow…").
- Key saved and Gemini not asked (no outcome): "There are no moves to show; the video plays as usual."

Seen live: Master Leung `DyWJdV-Hz88` → "This video's captions don't name the moves. Unrush can still cut it, in any
language, if you add a Gemini key…" (`docs/qa/shots-card-regression/nomoves-captions-no-moves.jpg`). The other
cases are unit tested (`timeline-view.test.ts`, `languages.test.ts`).

## Not done or unverified
- Rachel's own signed-in Chrome. Signed in, the panel's default track and the audio default may differ. Naming the
  track explicitly should make that irrelevant, but it is unchecked.
- Portuguese, Italian and other Latin-script languages without word lists: their captions are called "don't name the
  moves", not "a language Unrush can't read yet" (telling them apart by text would need more word lists).
- The Android client values will need updating when YouTube retires them (the track list then fails, and both routes
  fall back to the panel's default track).

## Sources
- youtube-transcript-api: [README](https://github.com/jdepoix/youtube-transcript-api) (ordered languages, written
  before generated, translate on request); [issue 592, PoTokenRequired / `exp=xpe`](https://github.com/jdepoix/youtube-transcript-api/issues/592).
- yt-dlp: [PO Token Guide](https://github.com/yt-dlp/yt-dlp/wiki/PO-Token-Guide) (web client subtitles need a PoToken,
  tokens bound to the video); [issue 13831, 429 on auto-translated subtitles](https://github.com/yt-dlp/yt-dlp/issues/13831).
- [Why YouTube transcript scrapers return empty strings in 2026](https://dev.to/jamhimself/why-your-youtube-transcript-scraper-started-returning-empty-strings-and-how-to-fix-it-in-2026-20ed)
  (empty 200 bodies without a PoToken).
