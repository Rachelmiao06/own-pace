# Better quick cut: captions in other languages and chapter checks

Issue #102, 2026-12-03. The cut without a key (chapters, description timestamps, the caption guess) had two weak
spots found by the catalogue (`docs/video-types/README.md`, top fixes #4 and #5):

1. Captions in other languages gave no cut at all: the caption guess only knew English move words.
2. Three or more chapters always won, even "Warm up / Workout (27 min) / Cool down".

## What changed

- **Captions in Spanish, German, French, Korean, Japanese and Chinese are cut** with that language's move words and
  its "next", "rest" and "other side" cues (`src/features/moves/content.ts`, `languagePacks`; logic in `foreign.ts`).
  The language is told from the caption text (`language.ts`): Korean, Japanese and Chinese by their scripts; English,
  Spanish, German and French by their most frequent short words. English captions take the English cut exactly as
  before. **Names stay in the video's language** ("Perro boca abajo", "Herabschauender Hund", "两手托天理三焦").
- **The backup caption route reads the video's own caption track** (`src/features/captions/timedtext.ts`,
  `pickOwnTrack`): the language the video is spoken in (its default audio track, else its auto-generated captions),
  a written track over an auto-generated one; English when the language is unknown.
- **Chapters are checked before they are used** (`src/features/moves/chapters.ts`). They are not used when:
  - two chapters cover 75% of the video and the longest is 6 minutes or more and has a generic title ("Workout",
    "Main workout", "Circuit one", "レッスン") or alone covers 75% of the video;
  - on a coarse list (on average over 100 s a chapter), fewer than 3 titles name something specific and generic ones
    are at least as many ("Intro / Warm up / Round 1 / Round 2 / Cool down");
  - after the long chapters were cut again with the captions, one part is still over 8 minutes, more than 3 times the
    median of the others, and has a generic title or covers most of the video.
  The caption cut then takes over; if it has nothing either, the card gives its plain "couldn't read" message instead of
  a 27-minute "Workout" part. Kept on purpose: fine chapters whatever their titles ("Exercise 1…12" every 50 s), long
  named holds ("Sleeping Swan 3 minutes each side", 10 min), a dance tutorial's "Part 1 Explanation / Part 1 Practice".
  With a Gemini key, chapters that fail the check no longer count as "fine", so Gemini is asked.
- **The debug trace says why** (`localStorage["unrush.debug"] = "1"`), with numbers only, never a title:
  `[unrush] moves: chapters not used - two chapters cover 93% of the video`.

## How it was measured

19 public videos, read signed out with the same requests the extension makes, no browser and no sound
(`scripts/experiments/video-types/lib/read.mjs`, answers cached and git-ignored), cut with this checkout's own code
before and after the change: `node docs/experiments/quick-cut-languages/measure.mjs before|after`. Full results with
every move name: [`before.json`](quick-cut-languages/before.json), [`after.json`](quick-cut-languages/after.json).
Names were judged by reading the captions around each cut (and, for the Spanish class, against the catalogue's hand
labels, `scripts/experiments/video-types/truth/a376zRhSXXI.json`). "Moves" leaves out talk parts.

Then 8 of them were opened in the built extension (`dist/`, Chrome for Testing, headless, `--mute-audio`, signed out,
no key, real mouse events on the switch): every card showed the same list as the offline run (plus its talk parts), within
about 1.3 s of the switch, and the trace gave the reasons above. Cropped screenshots of the card:
`docs/screenshots/quick-cut-languages/`.

## Results

### Not English

| Video | Language | Before | After | Names that describe the move |
|---|---|---|---|---|
| Xuan Lan yoga, 30 min (`a376zRhSXXI`) | es | nothing | 20 moves | 16 of 19. Against the hand labels: 13 of 39 starts found within 10 s, 13 of 21 cuts on a labelled start. Wrong: "Montaña" for a seated forward bend, "Abdominales" for boat; "Gato-vaca" starts at the bird dog after it. |
| Move With Nicole en Español, pilates, 22 min (`5RlayY0zT-E`) | es | 8 chapters (longest 6:00) | 14 (chapters cut again with the Spanish captions, longest 3:52) | the chapters' own names plus caption names; not checked one by one |
| Mady Morrison flow, 23 min (`e01Lfv0CD6k`) | de | nothing | 19 | 19 of 19 name the pose being done (Planke and Vorbeuge come back inside each sun salutation) |
| Mady Morrison beginners, 23 min (`UErN1VLCXC0`) | de | nothing | 18 | 17 of 18; "Start" (arm circles after the welcome) says nothing |
| Yoga avec Joëlle, 22 min (`SMz1dHXI-1w`) | fr | nothing | 9 | 8 of 9; "Début" says nothing. Coarse: long stretches with no pose named stay one part (longest 3:20) |
| Marine yoga flow, 28 min (`MhXgVY8wlbE`) | fr | nothing | 15 | about 12 of 15; the auto-captions garble a lot ("chiens attendent"), one "Pont" comes from a garbled line |
| 에일린 mind yoga, 21 min (`Wg8VnUkFkcM`) | ko | nothing | 12 | 10 of 12; two "다운독" are really low lunges entered from down dog |
| Baduanjin, written Chinese captions, 12 min (`moYiLzcj89U`) | zh | nothing | 11 | 11 of 11: the preparation, all eight forms and the closing, each where it starts |

### Junk chapters

| Video | Chapters | Before | After |
|---|---|---|---|
| Japanese yoga (`VdOwkFOCExg`), 22 min | 動画紹介 / レッスン (19 min) / レッスン解説 / 告知 | 4 parts, longest 19:23 | 9 moves from the Japanese captions, longest 3:34; 7 of 9 names right ("スタート" says nothing; "三角のポーズ" is the down-dog shape the teacher calls a triangle) |
| Pilates (`Z46Q04AfAWQ`), 28 min | intro / warm up / main workout (19 min) / cool down | 3 parts, longest 19:11 | nothing: "couldn't read" (the English captions name too few known pilates moves) |
| Eleni Fit HIIT (`_1vWvGfR0yc`), 33 min | Warm Up / Workout (27 min) / Cool Down | 3 parts, longest 26:46 | nothing (almost no speech) |
| Juice & Toya (`3qiBpMkaAMw`), 37 min | Introduction and warm up / Circuit one (17 min) / Intermission / Circuit two / Cool down | 5 parts, longest 17:03 | nothing (almost no speech) |
| MadFit HIIT (`BwKKhqZWkEQ`), 33 min | Introduction / Warm-up / Standing HIIT Workout (22 min) / Cool down | 33 (the captions had already split the long chapter) | 33 from the captions alone (same number of parts; the chapter titles no longer fill unnamed ones) |

### Controls (must not change)

English talky yoga (`OMu6OKF5Z1k`) 40, YouTube's 12 auto chapters (`vNyJuQuuMC8`) 23, 6 coarse auto chapters
(`L0Ji6oTAovo`) 21, Tom Merrick's creator chapters (`L_xrDAtykMI`) 18, Bigsis Korean chapters (`f3EiRou9p3o`) 24,
Chinese bilingual chapters (`-Lqg9xZU9CA`) 25: **all identical before and after.**

Also run over the catalogue's 72 videos (offline, same data): 62 unchanged. Changed: the two non-English ones there
(German, Spanish) now get a list; five coarse lists the catalogue called useless (one chapter of 10 to 28 minutes)
now give the plain message; three keep about the same number of parts from the captions instead of the chapters.

## Follow-up: rough chapters beat no list (#108)

Rachel decided a rough list is better than none. When the chapters fail the check, the caption cut has nothing and
there is no Gemini cut, the chapters are shown anyway (`moves.ts`, `fromRough`; trace
`moves: rough chapters shown, nothing else named moves - two chapters cover 90% of the video`). A caption cut still
wins; a Gemini cut still replaces them. Re-measured offline on the same 19 videos
(`measure.mjs rough`, [`rough.json`](quick-cut-languages/rough.json)): only the three "nothing" rows changed, back to
their chapters (`Z46Q04AfAWQ` 3, `_1vWvGfR0yc` 3, `3qiBpMkaAMw` 5 parts). The Japanese video keeps its 9 caption
moves, MadFit its 33, every control identical.

## Honest notes

- **"Nothing" instead of a bad list** (undone by #108, above). Without a key, three junk-chapter videos went from 3 to
  5 useless parts to the plain message. That followed "accuracy first", but a user lost the one pause after the
  warm-up. With a Gemini key they are cut by Gemini, as before (their chapters were never "fine").
- **The card's message for them was wrong** (fixed in issue 111): it said "This video has no captions or chapters"
  for videos that have both. It now says what the video had ("This video's captions and chapters don't name the
  moves.").
- **The panel route still prefers English.** Revisited in issue 111 (`caption-language.md`): measured, the
  creator's English captions cut Japanese and Korean classes about twice as finely as their own language, so a
  written English track now comes first on both routes, on purpose; otherwise the video's own language is used.
- **The card's message for them was wrong** (fixed in issue 111): it said "This video has no captions or chapters"
  for videos that have both. It now says what the video had ("This video's captions and chapters don't name the
  moves.").
- **The panel route still prefers English** (fixed in issue 111). When a creator wrote English captions (B-Flow,
  Master Leung), YouTube's transcript panel answered in English and the English cut ran, with English names. The
  panel request does take a track (field 6 of its params, as in the panel's own continuation token, for example
  "a.ja"); since issue 111 it asks for the spoken language's track, read from the Android player's track list. B-Flow
  now gets Japanese names, but 6 parts instead of 11 (its Japanese auto-captions are thinner). The bilingual Chinese
  chapters video has no audio-language information and no auto-captions, so it still gets YouTube's default track.
- **The word lists were written while reading these videos**, so a new set will score lower. The other-language cut
  is simpler than the English one (no lead-in sentences, no "into the pose" weighting, no names from the teacher's
  own words), so a part with no known pose joins the one before and stretches of unnamed instruction stay one part.
- **Auto-captions garble names**: "el perú bocabajo", "género 1" for guerrero 1, "四つ葉" for 四つ這い. The common
  ones are in the lists; others are missed.
- **Chinese names are in simplified characters** even for a traditional-Chinese video. Hindi, Portuguese, Italian and
  other languages still get nothing without a key.
- **Remembered cuts are not redone.** A junk-chapters list saved on an earlier visit stays until the user resets it;
  raising the cut method number would also make Gemini cut every remembered video again and charge for it.
- Unverified: Rachel's own signed-in Chrome; the backup caption route picking a non-English track in the loaded
  extension (every video here was answered by the transcript panel).
