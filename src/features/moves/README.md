# moves
Turns a video's captions and chapters into the list of moves (name, start, end) that the player steps through.
It works step by step, so the card never waits on a slower step it does not need (`moves.ts`, `cutVideo`):
1. A cut remembered from an earlier visit (`cache.ts`, one `chrome.storage.local` entry per video, `ownPace.cut.<id>`) is shown at once; nothing is asked of YouTube.
2. Otherwise the first usable list is shown as soon as it exists: the creator's chapters (3 or more, and only when
   they look like moves: see "Chapters are checked first"), or, when the captions come first, the rough guess from the captions after waiting at most 0.8 s for the chapters (`cutSettings.chapterGraceMs`).
3. Only with a saved Anthropic key and captions: the AI cuts again in the background.
4. Gemini watches the video itself and its cut replaces the quick one. See "The Gemini cut" below. With no key of the user's own the requests go to FlowQ's server (`server/`, `src/lib/flowq-server.ts`), which uses Rachel's key, keeps each piece for everyone and caps new pieces per day; the thumbnails fallback then is not tried. A saved Gemini key (options page) goes straight to Google instead. Gemini is used whenever it can be, so the Anthropic route is only asked when the server is off (`FLOWQ_SERVER_URL` empty) and no Gemini key is saved.
A better list (AI over chapters over the rough guess) replaces the one on the card only while nothing has been edited and the first move still plays (the caller decides, `mayReplace`); otherwise it is only remembered for the next visit. Once a version is saved, the remembered cut never changes, because the saved edits are matched against those moves.
The AI is asked only for caption line numbers, never times; times are looked up in code, and moves under about 15 seconds are merged into a neighbour.
The AI is also told how many moves to aim for, worked out from the video length (`targetMoveRange` in `move-count.ts`, numbers in `content.ts`): about one move per 60 to 100 seconds on average, at least 2, so a 20-minute class gets "Aim for between 12 and 20 moves." The system prompt states the same average, so the model gets one target. Only a clearly over-split reply, more than 1.5 times the top of that range, has its shortest neighbouring moves joined until it fits (the joined move keeps the longer one's name); up to 1.5 times, the reply is kept so real short moves are not lost. Two moves that differ only by side ("..., right side" and "..., left side") are never joined, because the pause between sides is the point. Fewer moves than the bottom of the range are kept as they are. The numbers are a first guess; no real AI reply has been checked against them.
Talk parts: each part can be marked `kind: "talk"` when it is not exercise: the opening chat, a sponsor or ad read, or the closing "thanks for watching, subscribe" part. Nothing is removed; the list keeps every part, and whoever builds "my version" decides to leave talk out by default (a later PR). A part with no `kind` is a move. When unsure, a part stays a move, because wrongly skipping a real move is worse than keeping some chat. The logic is in `talk.ts`, the word lists in `content.ts` (`talkWords`).
- AI: the model labels each part "move" or "talk" (the reply schema now requires it, and the prompt says what counts as talk). A missing or odd label means move.
- Chapters: a title with a word like intro, welcome, sponsor, ad, outro, "thanks for watching" or subscribe is talk.
- Rough guess: only the first part, if its captions greet ("welcome", "hi everyone") and never guide a move, and the last part, if its captions say goodbye ("thanks for watching", "subscribe") and never guide a move. Only when there are at least three parts.
- The opening (eval mode B, issue 125): every route's part at 0:00 that names no move and comes before the first named move is talk, so "Skip intro and talk" catches it. Caption cut: a plain "Flow" at 0:00 of at most 2 minutes (`openingTalkMaxSeconds`), called "Welcome" when its captions greet; in another language the unnamed part before the first named pose ("开始", "시작"), same limit. Chapters: a first chapter at 0:00 whose title names no move (a channel bumper, the video's title as a title card) shorter than 60 s (`openingChapterMaxSeconds`), or shorter than 2 minutes with a talk word ("Workout Structure", "Overview"). A title names a move when it holds a known pose in any language, or a word from `talkWords.openingMove` ("Warm-up", "Breathing", "Calentamiento", "热身"); "Workout" alone does not count. `hasTalk(moves)` in `talk.ts` says whether there is any talk to skip.
- Safety rules for every route: a name or title with an exercise word (breathing, relaxation, rest, savasana, meditation, warm-up, stretch, pose and so on) is always a move, even next to a talk word ("Intro and warm-up", "Final relaxation"). Two parts joined because one was too short are talk only if both were talk. An over-split AI reply never joins talk with a move, so a sponsor read stays its own part. If every part came out as talk, they are all kept as moves.
- Known gap, on purpose: an outro that says "enjoy the rest of your day" stays a move in the rough guess, because "rest" is an exercise word.

## The cut without a key (issue #49)
Two sources, used together: chapters give the big names, captions find the moves.

**Chapters cut again inside (`refine.ts`).** YouTube's automatic chapters are often 2 to 4 minutes long ("Circuit one repeat"), which is several moves. A chapter longer than 2 minutes (`movesSettings.splitChapterSeconds`) is cut again where the caption cut starts a part inside it. A part the captions can name keeps that name; one they cannot keeps the chapter's title, and neighbours with the same name are one part. Short chapters and talk chapters stay as they are. The result is still the "chapters" list. The captions have nearly always arrived when the chapters do; if not, the plain chapters show after 0.8 s and the finer list replaces them while that is still fine.

**The caption cut (`heuristic.ts`, `poses.ts`).** A part starts where the teacher
- names a different pose ("step back to your downward dog"; about 125 poses and exercises in `content.ts`, `poseWords`);
- announces what comes next: "next up…", "exercise number three…", "we're going to…", "you're gonna…", "let's…", "from here", praise at the end of an interval ("nice job"), a rest ("30 second rest"), or "other side" (`transitionCues`). "We're going to feel this…" and the like are not announcements (`notAMove`).

Starts closer together than 20 s are one part (`heuristicMinMoveSeconds`). Nothing is cut by the clock: a three-minute hold is one part.

**Names.** A part is named after the first pose named at its cut (or within 15 s of an announcement), not the pose said most often in it. With no known pose it is named in the teacher's own words, taken from the announcement ("Hook your arms behind your knees", at most 6 words, never starting with a place or holding a number). A rest is "Rest". A part nobody can name joins the part before it, so the list never fills with "Flow".

**Talk.** The welcome ends at the first line that guides a move, names a pose or announces one, and is marked talk when somebody greets. "Today's workout" and "a quick stretch routine" are chat, not guidance (`talkWords.captionMove` is the short list that counts). The goodbye starts at its first goodbye line ("that is it", "thank you so much", "namaste") in the last fifth of the video and is talk unless it still guides something.

**Timing.** A cue is placed inside its caption line by where it is said (auto-captions come in 6 to 10 s lines). A cut with no cue in its own line is moved back to the line before when that line leads in ("Then step the right toes back…") and started at most 10 s earlier (`leadInMaxSeconds`). A pose name broken over a line end ("…jumping" / "jacks out and in") is still found.

**Captions in other languages (issue 102, `language.ts`, `foreign.ts`).** The captions' language is told from their
text: Korean, Japanese and Chinese by script, Spanish, German and French by their most frequent short words; anything
else counts as English (so English captions take the cut above unchanged, and a Hindi class still gets nothing). For
the six languages a simpler cut runs with that language's word lists (`content.ts`, `languagePacks`): a part starts at
a new pose, a "next" cue, a rest or "other side"; starts closer than 20 s are one part; a part is named after the first
pose said at its start, in the video's own language ("Perro boca abajo", "Herabschauender Hund", "两手托天理三焦"),
a rest by the language's word for rest, the second side with the side added ("Árbol, otro lado"). A part with no known
pose joins the one before. The welcome and the goodbye are talk when someone greets or says goodbye. Measured in
`docs/experiments/quick-cut-languages.md`.

**Chapters are checked first (issue 102, `chapterDoubt`, `tooLongPart` in `chapters.ts`).** Chapters are not used
as moves when two of them cover 75% of the video and the longest (6 minutes or more) has a generic title ("Workout",
"Circuit one", "レッスン"; `genericChapterWords`) or alone covers 75%; when a coarse list (over 100 s a chapter on
average) has fewer than 3 specific titles and at least as many generic ones; or when, after the captions cut the long
chapters again, one part is still over 8 minutes, 3 times the median and generic (or most of the video). The caption
cut takes over, or the plain message. Fine chapters are kept whatever their titles, and so are long named holds. The
trace says why: `[flowq] moves: chapters not used - two chapters cover 93% of the video` (numbers only). With a
Gemini key, chapters that fail the check are not "fine", so Gemini is asked. Numbers in `content.ts`, `chapterTrust`.

**Not good enough: no list.** `goodEnough()` wants at least 2 parts named after a real pose and at least one per 6 minutes of video. A film or a podcast fails, and so does a video over 3 hours; the card then says it could not read the video, instead of showing invented moves. A video with no captions and fewer than 3 chapters gets the same plain message as before.

**Remembered cuts.** Each saved cut carries the method that made it (`cacheSettings.method`, now 2). A cut from an older method is made again on the next visit, unless the user has saved changes to that video (their changes are matched against those moves) or the AI made it.

### Measured on 2026-12-03
Captions and chapters of 7 real videos, cut offline with the same code, scored against moves labelled by hand from the captions (the four QA videos) or the creator's own timestamps (the last three, where the chapters were hidden from the cutter). "Found" = real move starts with a cut within 10 s. "On target" = cuts within 10 s of a real start. "Right name" is strict: the name shares a word with the real move's name.

| Video | Parts (real) | Found, before → after | On target, after | Median error, after | Right name, before → after | Longest part, before → after |
|---|---|---|---|---|---|---|
| Talky yoga, 36 min (`OMu6OKF5Z1k`) | 25 → 41 (54) | 18 → 32 of 53 | 31 of 40 | 0.9 s | 15 of 25 → 29 of 41 | 145 → 138 s |
| Yoga with auto chapters (`vNyJuQuuMC8`) | 12 → 24 (18) | 10 → 15 of 17 | 15 of 23 | 1.7 s | 11 of 12 → 14 of 24 | 193 → 154 s |
| HIIT with auto chapters (`L0Ji6oTAovo`) | 6 → 22 (27) | 5 → 21 of 26 | 21 of 21 | 0.6 s | 3 of 6 → 19 of 22 | 229 → 87 s |
| Short stretch (`Ef6LwAaB3_E`) | 5 → 11 (16) | 2 → 10 of 15 | 10 of 10 | 0.9 s | 3 of 5 → 8 of 11 | 184 → 54 s |
| Tom Merrick stretch (`L_xrDAtykMI`, creator timestamps) | 12 → 20 (19) | 6 → 14 of 18 | 14 of 19 | 2.0 s | 5 of 12 → 9 of 20 | 112 → 96 s |
| Lucy Wyndham-Read 7-min (`d5JBx_sKxdg`, creator timestamps) | 7 → 10 (17) | 5 → 8 of 16 | 8 of 9 | 4.0 s | 0 of 7 → 1 of 10 | 114 → 133 s |
| Lucy Wyndham-Read 9-min (`yL_dE81O_mw`, creator timestamps) | 8 → 10 (9) | 2 → 3 of 8 | 3 of 9 | 1.0 s | 0 of 8 → 2 of 10 | 106 → 201 s |

Still weak, honestly:
- **Names in the teacher's own words** are not counted as right above. Some read well ("Step the right foot back", "Grab the opposite elbow", "Come to sit on your heels"); some say little ("Take both hands", "Flip it over", "Bring the blanket"); on unpunctuated auto-captions a few are junk ("Change take", "We've got coming up").
- **A teacher who talks without pause and uses her own names** (the two Lucy Wyndham-Read videos: "Running ab toner", "Belly fat burner run") is still cut poorly: half or fewer of the moves found, almost no right names.
- **The yoga class with chapters is now cut finer than my hand labels** (24 parts for 18): the extra parts are real instructions inside a pose, which some will find too fine.
- **Wrong pose names remain** where a pose is mentioned before it is done ("Upward dog" for a warrior, "Plank" for a lunge twist in the talky yoga video).
- The rules were tuned while looking at the first four videos; the last three were only measured. Nobody followed along; the labels come from reading captions.
- Music-only videos still get nothing. This cutter cannot fix that.

Checked 2026-12-03 with the built extension loaded (headless Chrome for Testing, muted, signed out), screenshots in `docs/screenshots/cut-real-moves/`: the HIIT video showed 21 moves plus the welcome (0.5 s after the switch), the yoga class with chapters 23, the talky yoga video 40, the short stretch 10; a 97-minute film and a music-only stretch video both showed the plain "couldn't read" message. A profile holding cuts from the old method cut a video with no saved changes again and kept the old cut on a video with saved changes.

Unverified: the live AI call (no key was available; tests fake the network), including whether the model labels talk parts well, whether the target move count actually changes what the model returns, whether Chrome lets the script on the YouTube page reach Anthropic directly, the options page in real Chrome (the "storage" permission, the manifest entry and the build entry are now added, but the page has not been opened in Chrome), and how good the lists are across real videos.
Checked on 2026-12-02 through the assembled content script injected into a real YouTube page (no key, so no AI): a 20-minute yoga video gave 12 moves from YouTube's chapters; a 75-second advert video with captions gave one move from the rough guess.
When the AI call fails, the quick list simply stays.
If the video has no captions and fewer than 3 chapters, the card says so plainly ("Couldn't read this video's captions or chapters…") and the video plays as usual. Nothing ever makes up 60-second "Part N" moves.
If Chrome blocks the direct call to Anthropic from the YouTube page, the fix is a background worker plus a host permission for api.anthropic.com; it is not built, because it is not known to be needed.

## The Gemini cut (opt-in, own key; 2026-12-03, issue #57)
Why: an experiment on 8 videos (`docs/experiments/segmentation.md`, PR #50) measured that Gemini watching the YouTube link in 5-minute pieces found 93% of true cut points, including on videos with no speech, where everything above gives nothing.

How (`gemini-cut.ts`, the one network file is `src/lib/gemini.ts`):
- The video is sent as its public YouTube link in 5-minute pieces, all at the same time (`geminiSettings.pieceSeconds`); a tail under a minute goes with the piece before. Each piece has a 45 s limit.
- **Each piece stands on its own (issue 100).** A piece that fails (no answer in time, an unreadable reply, a busy server, or a 429 while another piece got through) is tried once more after 4 s, only while that try can still end before the whole cut's 60 s deadline. A piece that fails twice is filled from the quick cut (the cut the card shows without a key; the caption cut when none is passed in) and its stretch is listed in the cut's `filled`, so whoever compares the cuts can leave those moves out. Only when no piece at all came back does the cut fall back as before (thumbnails, or nothing after a refused key or a used-up limit). Each piece that came back is remembered with the video (`ownPace.cutPieces.<id>`, same model and method only), so a later try or visit asks only for the pieces still missing; the entry is forgotten once a cut is made from Gemini's pieces alone. `moves.ts` passes as the quick cut what the card actually shows (the chapters or the caption cut; the caption cut only when nothing was shown), so a filled stretch looks the same as before Gemini. A cut with filled stretches is remembered as `partial` and is not final: the next visit (with the Gemini key still saved) asks Gemini again, only for the missing pieces, with the remembered moves as the quick cut; once every piece came from Gemini the cut is final as before. Trace: `moves: gemini filled N pieces from the quick cut; asked again next visit`.
- The answers are joined. A part already running when a piece begins (the model puts it at the piece's start) with the same name as the part before the join is that part, not a second one. The same name at a real start later in the piece is a new part (the second side of a move), and differently named sides never merge.
- Then a "rest" (a get-ready break) of up to 30 s starts the part after it, so an explanation sits with the move it explains (a longer rest is its own part), a part under 20 s joins the part before it, and "talk" is kept only when the name does not name exercise.
- If Google refuses the video link (it is a preview feature on their side), one request with YouTube's own preview thumbnails (`storyboard.ts`, a frame about every 10 s) and the captions is tried instead. Not after a refused key or a used-up limit: that would fail the same way.
- What is sent: the public link, the title, the channel name and the length; for the fallback also the thumbnails and the captions. Nothing about the person watching. The key goes in a request header, never in an address, and nothing from a request or reply is ever logged.

When it runs, and when not (`moves.ts`):
- The quick cut shows first, as without a key. Gemini's cut replaces it when ready and the card says "Better moves are ready" for 5 seconds.
- **Chapters that are already about one per move are kept and Gemini is not asked**: 3 or more chapters, on average no longer than 100 s (`geminiSettings.fineChapterSeconds`, `fineChapters`). In the experiment, chapters that fine (47 to 71 s on average) were the ground truth themselves; coarser ones (155 to 160 s: "Sequence 1", a pose with both sides in one chapter) hid moves that Gemini found. YouTube's automatic chapters are of the coarse kind.
- **A video with saved changes is never swapped.** The new cut waits in its own storage entry (`ownPace.cutNew.<id>`, so it is paid for once) and the card asks "Better moves are ready. Using them clears your changes to this video." with "Use the new cut" and "Keep mine". "Keep mine" is remembered: no more asking, no more calls for that video.
- A Gemini cut is remembered like any other and is final (`cacheSettings.method` is now 3). With a Gemini key saved, an AI cut from the older caption-reading route is made again.
- Any failure (no key, refused key, limit, timeout, unreadable reply, a video of unknown length) leaves the quick cut as it is. The card says nothing about it.

Checked on 2026-12-03 with the built extension in Chrome for Testing (headless, muted, signed out), the key typed into the options page by the test and Google's free tier:

| Video | Quick cut first | Gemini cut ready after | Moves | Against hand labels | List price |
|---|---|---|---|---|---|
| HIIT, 18 min, YouTube's 6 coarse chapters (`L0Ji6oTAovo`) | 22 moves at 0.6 s | 13.0 s | 23 (labels: 27) | 8 of 26 starts within 10 s; see the note | $0.027 |
| Marie Steffen deep stretch, music only, 20 min (`-26AWTqKD0c`) | 7 moves at 0.8 s (YouTube's automatic chapters) | 13.5 s | 19 (labels: 22) | 18 of 21 within 10 s, every cut on a real change, typically 5 s after the changeover begins | $0.030 |
| Talky yoga, 36 min, no chapters (`OMu6OKF5Z1k`) | 41 moves at 0.8 s | 9.0 s | 40 (labels: 54) | 31 of 53 within 10 s, 18 within 3 s; 31 of 39 cuts on a labelled start | $0.055 |
| HIIT with 31 creator chapters (`ZKG3fSS3688`) | 31 moves at 0.8 s | not asked: the chapters are fine enough | 31 | the chapters are the truth | $0 |

Honest notes on those numbers:
- **The HIIT result is a difference in where a part begins, not a miss.** The hand labels (made from the captions) start a part when the teacher announces it ("exercise number three is burpees", 2:08); Gemini's cut starts it at "here we go" (2:23), because the get-ready break is folded into the part before. So most cuts are 15 to 18 s after the label. Which is right for the player is Rachel's call: see the open question in `docs/DECISIONS.md`. Folding the break into the part after it instead is a one-line change in `tidyParts`.
- **On the talky yoga video the Gemini cut finds about as many labelled starts as the quick cut** (31 against 32 of 53); what it adds there is names (the pose, not the teacher's sentence). Its clear win is the videos the quick cut cannot do: no speech, or coarse chapters.
- **Known weak spot (partly fixed in issue 100):** two parts with the same name on either side of a 5-minute join were joined into one (the Marie Steffen video's second "Cossack ankle circles" side at 10:00). They now stay two parts when the model saw the second one start after the join; when it puts the second side at the very start of the piece, they are still one. Sides are sometimes left unnamed.
- Joining parts under 20 s loses a few real short moves in fast flows (the experiment found 17 to 18 of 18 sampled cut points on the talky video before this tidy-up; the built version finds 14).
- **The thumbnails fallback ran for real once.** A fourth video opened right after the 36-minute one (free tier) got no answer on the video link; the fallback then cut it from thumbnails and captions (18 moves, $0.011). That run took 190 s, because timed-out pieces were tried three times; they are now tried once, so the worst case is about 45 s plus the fallback. The shorter wait is covered by a unit test, not re-run in Chrome.

**Keeping the good pieces, measured 2026-12-03 (issue 100, paid tier, from Node with the product's own `cutWithGemini`; 3 real cuts):**

| Run | Pieces | Requests sent | Retries | Filled | Moves | List price | Ready after |
|---|---|---|---|---|---|---|---|
| 67-minute class (`iUs9RVc7A2M`), nothing failed | 14 | 14 | 0 | 0 | 87 | $0.101 | 8.0 s |
| Talky yoga, 36 min (`OMu6OKF5Z1k`), piece 4 made to fail twice in the test (not sent) | 8 | 7 | 1 | 15:00-20:00 from the caption cut | 40 | $0.048 | 10.7 s |
| The same video again, with the 7 pieces remembered | 8 | 1 (piece 4 only) | 0 | 0 | 40 | $0.008 | 6.2 s |

No piece failed by itself on the paid tier (21 real requests, all 200 in 3 to 11 s); the failure was made in the test
script, so the retry's 4 s wait and the fill ran for real but Google's own failures did not. Without the remembered
pieces the second visit would have cost the full $0.055 again. The trace's last Gemini line is now
`pieces: total, remembered, asked, retried, filled` (numbers only), after one `piece: number, status, try` line per try.

Test switches (localStorage on youtube.com): `flowq.debug` = `1` prints which source was shown and, for Gemini, every step: the start (pieces, seconds), each request's status code, the thumbnails fallback, the give-up, then the route, requests, token counts, list price and seconds (numbers only; never a name, a caption or the key). `flowq.gemini` = `frames` skips the video link and uses the thumbnails fallback.

Unverified: a signed-in Chrome with Rachel's own profile; Google's paid tier (limits, the real bill, whether 8 pieces at once are allowed there; they were on the free tier); videos over 36 minutes or not in English; what happens when Google retires `gemini-3.1-flash-lite` (the model name is one line in `src/lib/gemini.ts`).

**Gemini limits and waits (2026-12-03, real Chrome finding).** A 429 (nearly always the free daily limit) is not
tried again and the thumbnails fallback is not run: the card says "Today's limit for cutting new videos is used up. Try again
tomorrow; videos already cut still work." Only a busy server (500, 503) is tried again. The whole Gemini cut
gives up after `geminiSettings.totalTimeoutMs` (60 s) and the card says it took too long. While Gemini watches a
video nothing else could cut, the card shows Reading with "Gemini is watching the video · about 15 s". Tests fake
the network for a 429 and a never-answering request; checked in a loaded extension with Google's answer faked as 429
inside the test browser (a fake key, nothing sent): `docs/screenshots/timeline/gemini-*.png`.
