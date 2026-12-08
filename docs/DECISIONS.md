# Decisions
One line per decision: date, what, why.

- 2026-12-02: Chrome extension, not a hosted web page. YouTube's official API only returns captions for videos you own, and unofficial fetchers are reported to get blocked on cloud servers (from web search, unverified); an extension reads the page the user already has open.
- 2026-12-02: Plain TypeScript + esbuild, no Next.js, Tailwind or shadcn/ui. The product is one content script on youtube.com, not a website; fewer parts means fewer things to break.
- 2026-12-02: The panel lives in a shadow root with its own tokens (`src/shared/tokens.css`), so YouTube's styles and ours cannot affect each other.
- 2026-12-02: Captions are read with a same-origin POST to YouTube's `/youtubei/v1/get_panel` (the transcript panel), keyed only by the video id in the address bar. The caption track URL returns an empty body without a token, `get_transcript` returns 400, and the on-page transcript panel kept the previous video's lines after an in-app navigation. No fallback: if YouTube changes this, captions come back empty. Settings in `src/features/captions/content.ts`.
- 2026-12-02: Chapters include YouTube's auto-generated ones when the creator added none (`useAutoChapters`), because 30 of 36 yoga videos checked had only those. `Chapter` in `src/shared/types.ts` was reworded to say so. To go back to creator chapters only, set the flag to false. Rachel has not confirmed this.
- 2026-12-02: The Anthropic API key is typed on the options page and kept in `chrome.storage.local` (this computer only, not synced). Never bundled, never in `.env`, never logged. This needs the "storage" permission, the only permission asked for.
- 2026-12-02: The AI provider, model id (`claude-haiku-5-5`) and API version live only in `src/lib/ai.ts`. The content script calls the API directly; no background worker and no host permission for api.anthropic.com until a real test shows Chrome blocks the direct call.
- 2026-12-02: Move order is AI (needs key and captions), then chapters (3 or more), then a rough guess from cue phrases. With no captions and too few chapters the panel says so instead of showing even "Part 1, Part 2" chunks.
- 2026-12-02: `src/content/index.ts` keeps one panel across videos and makes a new player per video; a counter makes results from a video the user already left get ignored. It listens to YouTube's `yt-navigate-finish` event only.
- 2026-12-02: Space pressed on a panel button is left to that button (hidden from YouTube, not treated as "next"). The panel's element id is shared in `src/shared/ids.ts`.
- 2026-12-02: No Vercel. An extension has no site to deploy; "shipping" is loading `dist/` in Chrome, later the Chrome Web Store (only with Rachel's go-ahead).
- 2026-12-02 (review fixes): Own Pace is OFF on every video until the user clicks the "Start Own Pace" pill, and the panel has an "Off" button. Nothing is read, paused or sent to the AI before that click. Reason: it used to switch itself on for every YouTube video (podcasts, music) and send every transcript to the API. Not remembered between videos.
- 2026-12-02 (review fixes): Space means "next" only during a hold. While a move is playing, and during ads, Space is left to YouTube (pause/play). Skipping ahead is the Next button or a click in the list. Reason: Space is YouTube's pause key and skipping on it lost the user's place.
- 2026-12-02 (review fixes): The chime and voice play when a hold STARTS ("Holding. Press space for <next move>."), not when a move starts. Reason: the hold is silent, so nothing is spoken over the teacher, and the user can tell a hold from a stalled video. Chime volume raised from 0.08 to 0.2. Not heard in real Chrome yet.
- 2026-12-02 (review fixes): In fullscreen the panel is moved inside the fullscreen element (YouTube's player) and back out afterwards; mouse events on the panel are stopped at its host so YouTube does not also react. The panel can be dragged by its header. Both unverified in real Chrome.
- 2026-12-02 (review fixes): AI timeout lowered from 60 s to 20 s (`src/lib/ai.ts`), and a failed AI call is reported to the panel (`aiFailed` on `MoveList` and `PanelView`) instead of being silent. The options page still saves a key without testing it.
- 2026-12-02: Second caption route in `src/features/captions/timedtext.ts`: ANDROID `/youtubei/v1/player` request, English track file (manual over auto), parsed as XML; used only when `get_panel` gives no lines. Kept as backup, not main: on vNyJuQuuMC8 and uC2Q6KynZi8 both worked with the same words, the track file only splits them into ~2.5x more lines with fractional times, and the ANDROID client is the likelier one to be shut off. The earlier "track URL is empty" finding was for the WEB player's URLs; the ANDROID ones had no `exp=xpe/xpv` and returned full files.
- 2026-12-02: When YouTube returns no creator or auto chapters, chapters are read from timestamps in the description (`videoDetails.shortDescription` from the player response; `src/features/captions/description-chapters.ts`, idea from yt-dlp, Unlicense). Strict: must start at 0:00, 3 or more, strictly rising, inside the video, else none. Off switch: `useDescriptionChapters`. Not run in the real loaded extension yet.
- 2026-12-02 (player safeguards): The player follows YouTube if it swaps the `<video>` element mid-page (MutationObserver on `#movie_player`, keeps the move and hold); page changes are heard from `yt-navigate-finish`, the Navigation API (`navigate`, `currententrychange`) or `popstate`, de-duplicated by video id in `pageChange`; key presses from an input method (isComposing, "Process", keyCode 229) are ignored. This replaces "listens to yt-navigate-finish only". Tested on a local page in the built-in browser, not on YouTube.
- 2026-12-02: The AI prompt says how many moves to aim for, from the video length (average move 60 to 100 s, at least 2; a 20-minute class aims at 12 to 20), an over-splitting guard taken from a published transcript-chaptering write-up. A reply above the top of the range has its shortest neighbouring moves merged; a reply below the bottom is kept. Numbers in `src/features/moves/content.ts`. Effect on real model output unverified (no key).
- 2026-12-02 (merge review): One move-count target for the AI. The system prompt now says the same as the user line, an average of one move per 60 to 100 s, and points to the number given with the captions (it used to say "one move per 30 to 90 seconds"). A reply is merged down to the top of the range only when it has more than 1.5 times that many moves (`overSplitFactor` in `src/features/moves/content.ts`); between the top and 1.5 times it is kept, so real short moves are not lost. Replaces the "above the top of the range is merged" part of the line above. Effect on real model output still unverified.
- 2026-12-02 (merge review): When the move count is capped, two moves whose names differ only by side (right/left, `isSidePair` in `src/features/moves/move-count.ts`) are never joined, because the pause between the sides is the point; if nothing else can be joined, the list stays above the target.
- 2026-12-02 (v2 plan): Working name changed from "Own Pace" to "Unrush" (placeholder, not trademark-checked). Full plan in `docs/BLUEPRINT.md`.
- 2026-12-02 (v2 plan): One switch replaces Start, Off and Hide; a pace mode per video (Wait for me, Flow, Just play) replaces the fixed pause; a fixed command set (next, again, back, wait, go, longer, slower, faster, skip) shared by keys and voice. Why: v1 felt confusing (Rachel's test, 2026-12-02).
- 2026-12-02 (v2 plan): Look is "cloud, mat and blush" with one-line stick figures and a switch logo (tokens in BLUEPRINT.md). Why: Rachel found v1 not soothing and liked hand-drawn line figures and a calm cloud palette.
- 2026-12-02 (v2 plan): A session is a virtual edit inside YouTube (skip moves, open the next video), never a downloaded or re-encoded video, because downloading breaks YouTube's terms.
- 2026-12-02 (v2 card): The card stays in a shadow root on the same host id as v1 (`PANEL_HOST_ID`), so playback's "leave the panel's own keys alone" check still works; `mountPanelV2` also removes a v1 panel.
- 2026-12-02 (v2 card): After a "wait" (phase "waiting") the big blush button says "Go on" and sends `go`; at the end of a move it says "Next" and sends `next`, matching the blueprint rule that go continues and next starts a new move. While a move plays, Again and Next stay but step back (smaller, Next not blush).
- 2026-12-02 (v2 card): Back, Wait, +15 s and Skip are small buttons under Again/Next, so every command can also be clicked; slower/faster are the speed control.
- 2026-12-02 (v2 card): The acknowledgement of `lastCommand` sits as a tag on the card's top edge for 1.5 s so it never shifts the layout. The contract has no counter, so a repeated command (Again, Again) shows once; slower/faster show again because the speed changes. A `commandCount` or timestamp on `PlayerStateV2` would fix this.
- 2026-12-02 (v2 card): The drawer is open/closed by the card itself; `PanelViewV2.drawerOpen` is followed only when its value changes. With the drawer open the ring, small buttons and settings hide so the list has room.
- 2026-12-02 (v2 card): Move names use a serif already on the computer (Iowan Old Style, Palatino, Georgia), no web font files. Pose figures are our own placeholder art in `figures.ts`, drawn into the DOM with createElementNS; a caption never reaches SVG markup.
- 2026-12-02 (v2 card): Toolbar icons are PNGs drawn by `scripts/make-icons.mjs` (built-in modules only: a pixel buffer with supersampling, encoded with zlib). Re-run it after a colour change; its colours are typed in because a script cannot read tokens.css.
- 2026-12-02 (Rachel): The product's core changed from "the video waits for you" to "edit a video into my own version": moves are cut automatically, and you remove, repeat, reorder and set the speed of moves (0.75, 1, 1.25 per move), save your version, and it plays that way on YouTube. Why: other tools (TrainFlow, looping extensions) make you mark timestamps by hand; automatic cutting is the difference. "Wait for me" becomes a toggle, off by default (step 5), with an optional whole-video speed shortcut. The command engine and voice work is paused; `rachel/v2-session` is kept for step 3.
- 2026-12-02 (v2 look, Rachel): New look for the card: a warm rose base with one raspberry-pink pop, teal only for the waiting disc, a flat inked style (ink outline only on the card, the Next action and the disc; hairlines elsewhere; no shadows, gradients or clouds), one font (DM Sans), doodle figures (skin tone, pink top and leggings, a bun), and the video's own cover in the header. The move list moved from a drawer onto the card (three rows plus a round button for the rest). Colours were sampled from the mockup; the pink was darkened to #D02E6D so white text on it passes 4.5:1. Why: Rachel found the old card busy, too colourful and childish, and picked this direction from an AI mockup. Replaces the "cloud, mat and blush" look and the serif move names above.
- 2026-12-02 (v2 look, Rachel's PR #5 feedback): Figures are stick drawings (ink lines only, no skin or clothes); the off switch sits inside the video player's top-right corner instead of floating over YouTube's sidebar; colours are re-sampled from the mockup's pixels (muted text darkened to #6F6058 for 4.5:1, pink #D32E6D passes as sampled); the round arrow over the list is replaced by an "All moves" text button under it; `src/shared/tokens.css` is the single source with fixed role names (`--op-text`, `--op-text-muted`, `--op-accent-soft`, size, weight, radius, spacing and motion tokens), the options page links a copy the build places next to it, and a test fails on any colour written elsewhere. Why: Rachel found the filled figures too heavy, the pale off switch covered page content, and the card greyer than the mockup.
- 2026-12-02 (home page, #16): Clicking the toolbar icon opens the FitQ home page (`home.html`) in a new tab, through a manifest `action` with no popup and a tiny service worker (`src/pages/home/background.ts`). No permission added. A popup was not used because it closes on any click away; reusing an open home tab was not done because it needs the `tabs` permission. Pages live in `src/pages/<name>/` and may import from features, like `src/content/index.ts`. The practice log is one `chrome.storage.local` key (`ownPace.practice`, format 1), newest first, capped at 200.
- 2026-12-02 (edit widget, #18): The card's controller (`src/features/panel/controller.ts`) is the one panel file that uses other features (edit, playback, mirror), and only through their `index.ts`; `panel-v2.ts` stays a pure view and `src/content/index.ts` only creates one controller per video. Edit-list view types (`CardViewV2`, `EditAction`) live in the panel folder, not in `src/shared/types.ts`, because only the panel produces and reads them.
- 2026-12-02 (edit widget): A new version leaves talk parts out (removed, tagged "talk"), and "Reset to original" goes back to that same state (talk removed), not to every part playing.
- 2026-12-02 (edit widget): On a copy, the row's remove action is "Delete copy" (it goes away); moves from the cut are removed and stay faded so they can be put back. A row also has "Play from here", which replaces clicking a row to jump (a click now opens its settings).
- 2026-12-02 (edit widget): An edit while the video plays rebuilds the segment player and puts the video back where it was, so the player follows it like a scrub (into the part there, or on to the next kept part). The segment player has no "change the segments" call; a `setSegments` there would be cleaner. Checked on YouTube: no audible jump, speed changes at once.
- 2026-12-02 (edit widget): Mirror applies only while FitQ is on for the video: the saved choice comes back when the switch goes on and the flip is taken off when it goes off or the page changes, so a music video is never flipped. "Wait for me" is saved too (`ownPace.waitForMe`, one global choice, off by default).
- 2026-12-02 (edit widget): "Reset to original" asks once more ("Click again to reset", 3 s) because it undoes every change and there is no undo. (Replaced by Undo in #30, below.)
- 2026-12-02 (edit widget): The old move player (`createPlayer`) is no longer used by the card; `src/features/playback/` still has it (outside this PR's fence) for the playback owner to remove.
- 2026-12-02 (playback smoothness, #26): A removed stretch under 10 s between two segments that follow forward is played at 4x with the sound faded out (`shortSkipSettings.mode = "fast"`), not seeked over and not played normally, because a seek stalls visibly and normal play shows what was removed. "play" and "seek" remain as settings. Real jumps start 0.3 s early and fade the video's own volume (150 ms out, 150 ms in), always restoring the user's exact level; YouTube's own volume setting is not touched (checked).
- 2026-12-02 (wiring, #27): A YouTube page opened from a running class (`#unrush-class=`, or the saved run) or a link with a shared version (`#unrush=` for that video) switches FitQ on by itself. Every other video still starts off. Why: both come from a deliberate click (Start class, a friend's link), and a class that stops at every video is not a class. Replaces "nothing is read before that click" for these two cases only (`session-start.ts`).
- 2026-12-02 (wiring): A shared version never replaces my own without a Yes on "Use the shared version?"; either answer takes the code out of the address with `history.replaceState`, so the question comes once per opening of the link. A shared version equal to mine is not asked about.
- 2026-12-02 (wiring): The next class video opens with a full page load (`location.assign`). YouTube's own in-page navigation could not be triggered from a content script (a plain link click and a `yt-navigate` event both did a full load or nothing); doing it from the page's own world would need a manifest change. So the music stops between class videos and starts again on the next one (a click may be needed if the browser keeps the page silent). Revisit with a `world: "MAIN"` content script if it matters.
- 2026-12-02 (wiring): On the last part, the card pauses the video 1.5 s before the video's own end and counts that as the version finishing (`endGuardSeconds`). A last part ending at the video's end never reaches its end point in the segment player, and YouTube treats a video paused within ~0.5 s of its end as ended and autoplays another video, which broke classes. The real fix belongs in playback (finish a last segment that runs into the video's end); then this guard can go.
- 2026-12-02 (wiring): The card keeps its own list of videos with a saved version (`ownPace.myVersions`: title, creator, length, changed-moves count, my version's seconds), written on each save, because the edit feature's saved version has no title and a page must not read another feature's storage. Versions saved before this go on the list at their next edit. The home page's class length uses those seconds with the same rules as `classLength`.
- 2026-12-02 (wiring): A practice is logged when the version ends after at least 30 s of playing, or when FitQ is switched off or the page changes after at least 60 s (`wiringSettings`). Only time the video really plays counts. Moves done: all when finished, else the parts before the furthest one reached. Closing the tab logs nothing (an async write may not finish).
- 2026-12-02 (wiring): "Spoken cues" is saved as one global choice (`ownPace.cues`); missing means playback's default (on). "Add to class" → "+ New class" makes "My class" with no name prompt; it is renamed on the home page.
- 2026-12-02 (wiring): `controller.ts`, `class-run.ts` and `session-start.ts` are the panel files that use other features (through their `index.ts`); this widens the "only `controller.ts`" line of #18. The card is mounted with `features: { session: true }` for the "Video 1 of 2" line; "+15 s" is a quiet word next to Again/Next, not the old `extraCommands` row.
- 2026-12-02 (wiring, coach): The home page's Classes section is a plain placeholder list (name, length, Start class), not an editing UI. Why: Rachel is redesigning how a class looks (an editor-style strip of videos on top, details below); a follow-up PR builds that, including rename, reorder, adding by link and delete. Classes are made and filled with "Add to class" on the card until then.
- 2026-12-02 (card polish, #30): An edit while playing calls the segment player's `setSegments` instead of rebuilding the player and seeking back. Replaces the "rebuilds the segment player" line of #18. Why: a rebuild re-seeks (a small stall) and drops a hold or countdown; `setSegments` keeps the part, its hold and the video's place.
- 2026-12-02 (card polish, #30): Remove, Delete copy and Reset to original act at once and offer "Undo" for 5 s, instead of asking first. Replaces the reset's "Click again to reset". Why: a confirm interrupts every time; an undo costs nothing when the click was meant. Speed, copy, put back and moving a row get no Undo (each is one click to change back). While the "Use the shared version?" question is open no Undo is shown, so that question is not lost.
- 2026-12-02 (card polish, #30): The "Next" moment during a jump is a layer over the playing screen (figure, "Next", name on one line with an ellipsis), the same height as that screen, so the card never changes size for it. The skipping line takes the dots' place. Both come from the segment player's state through the controller (`CardExtras.moment`), not through `PlayerStateV2` in `src/shared/types.ts`, because only the card reads them.
- 2026-12-02 (card polish, #30, finding for playback/moves): Playback fast-skips only removed stretches under 10 s, but the cutter never makes a move that short (chapters at least 10 s, captions and AI at least 15 s), so `skipping` cannot happen on a real video today. The card handles it anyway (checked with one synthetic 8 s chapter). Raising `shortSkipSettings.maxSeconds` (for example to 20) would be playback's call.
- 2026-12-02 (class builder, #31): The home page's Classes section is the class builder Rachel approved: class tabs, then for the open class a strip of its videos (width by how long each plays, a rest chip between, drag or arrow keys to reorder, click to select, a dashed drop zone at the end), a scrubber across the whole class, and the selected video's moves as the card's own edit list. Replaces the placeholder list above. Moves stay a vertical list (Rachel rejected horizontal timelines for moves).
- 2026-12-02 (class builder): The edit list on the home page is the card's own (`createEditList`, `describeEditList`, `applyEdit` from `src/features/panel/`), imported, not copied, and drawn in a shadow root with the card's own CSS (`panel-v2.css`), so it looks and behaves the same in both places. Nothing in the panel folder was changed.
- 2026-12-02 (class builder): The home page has no cutter, so a video's moves come from its saved version: it asks the edit feature's `loadVersion` once against no moves (all saved steps come back as `dropped`, which gives the moves) and again against those moves (every change kept). A video with no saved version shows "Open it once on YouTube to cut its moves". Limit: the card saves a version only on the first edit, so a video opened on YouTube but never edited still shows that message. A card change (save the version when it is first cut) would fix it; left to the panel's owner.
- 2026-12-02 (class builder): A saved version does not keep which parts are talk (the cutter marks them; storage drops `kind`). So the home page shows no "talk" tag, has no "Reset to original" (it could not leave talk out the way the card does; reset stays on the card), and saves the card's "changed moves" count as the old count moved by the difference, so removed talk parts are not counted as changes.
- 2026-12-02 (class builder): A video added by link has no title until it is opened (the home page cannot ask YouTube without a host permission). It borrows the title, creator and length from the card's "My versions" list when the video is there; otherwise it shows "YouTube video" with its cover, and the card fills in the title when the class plays it. Its length counts as unknown ("at least" in the total) and its block is drawn as a 10-minute video.
- 2026-12-02 (class builder): The page widened from 720 to 880 px so a strip of three or four videos fits; more videos scroll sideways. Drag reorder uses pointer events, not HTML drag and drop, so it never clashes with dropping links. A link dropped or pasted anywhere on the page goes into the open class (a new "My class" when there is none); typing in the class name is left alone. The open class is kept in the address (`#class=<id>`).
- 2026-12-02 (toolbar popup, #34): The toolbar icon opens a small popup (Rachel's choice; an icon that toggles on one page and opens a tab on another was confusing). On a YouTube video: one big switch "FitQ on this video" that shows and changes the same state as the switch on the player, the video title under it, and "Open my practice page". Anywhere else: "Open a follow-along video on YouTube to start", a pink "Find a yoga video" (YouTube search for "follow along yoga") and "Open my practice page". This replaces the home page decision above (icon opens home directly); the service worker is removed, because `action.onClicked` does not fire when the action has a popup. No new permission: `tabs.query({ active, currentWindow })` gives the tab's id without its address, `tabs.sendMessage` / `tabs.create` work by id, and "is this a YouTube video" is decided by whether the content script answers `POPUP_MESSAGE` (`src/shared/ids.ts`), never by reading the URL. The on-video switch was not broken: a real mouse click works in Rachel's Chrome and in a loaded test extension on two videos; the report was the toolbar icon opening the home page.
- 2026-12-03 (fast start, #35): Moves show step by step instead of after everything is read. The cut of each video is remembered in `chrome.storage.local` (`ownPace.cut.<videoId>`, format 1: moves, source, title, creator, length) and shown at once on the next visit, with no request to YouTube. Without a cache: chapters as soon as they come; caption moves as soon as the captions come, after waiting at most 0.8 s for the chapters (`cutSettings.chapterGraceMs`) so the list is not swapped a moment after it appears; the AI (only with a saved key) cuts again in the background. Why: Rachel found it "too slow to be useful"; the old code waited for all three YouTube requests (no timeouts) and then for the AI.
- 2026-12-03 (fast start): A better list replaces the one on the card only while nothing has been edited (no saved version) and the video is still in the first move; the video is never moved for it. Otherwise the better list is only remembered for the next visit, and once a version is saved the remembered cut is never changed, because saved edits are matched against those moves. Ranking: AI over chapters over the caption guess.
- 2026-12-03 (fast start): Every request to YouTube gives up after 6 s (`requestTimeoutMs`). The backup caption route (the Android track file) starts at once when the transcript panel gives nothing, or after 2 s if the panel has not answered, and the first route with lines wins. Replaces "only when the transcript panel gives no lines" in the captions README.
- 2026-12-03 (fast start): The caption guess never names a move "Part N" and never cuts the video into even 60-second chunks. A move starts where the teacher names a different pose; it is named after the pose its captions name most (a list of about 100 poses and exercises in `src/features/moves/content.ts`); a stretch with no pose gets "Welcome", "Closing", "Rest", "Breathing", "Warm-up", "Stretch" or "Flow"; a stretch over 150 s with no new pose is split into pieces of about 90 s. Only one-sided moves (lunges, warriors, twists…) get "right side" / "left side". `aiFailed` is no longer set (nothing on the card read it).
- 2026-12-03 (fast start, Rachel via coach): A move name must tell someone who has not seen the video what to do, so names come only from the creator's or YouTube's chapters, the description's timestamps, or the transcript matched against pose names; never "Part N", never even 60-second chunks. With none of these the card says it could not read the captions and the video plays as usual. On-screen text is not read (the video's pixels are cross-origin; no OCR). An opt-in console trace (`localStorage["fitq.debug"] = "1"`) shows which route returned what in a real browser.
- 2026-12-03 (card clarity, #38): While a move plays, the card shows "Move 4 of 12 · about 18 min left" and one slim bar instead of one dot per move. Why: with 35 moves the dots were two rows of tiny marks Rachel could not read. The time left comes from the play order with each move's speed applied plus any extra hold already asked for; holds while waiting (Wait for me) are not counted, so it is "about". The controls are "Hold longer +15 s", "Repeat move" and "Next move", each with a one-sentence tooltip and aria-label, and the extra-hold badge says "Holding 15 s longer" (counting down) instead of "+0:15". Replaces "+15 s", "Again"/"Next" as bare words and the "A little longer" line of #27. The time left reaches the card as `CardExtras.timeLeft`, not through `src/shared/types.ts`, because only the card reads it.
- 2026-12-03 (speed slider, #37): Speed per move is any value from 0.5× to 1.5× in steps of 0.05 (`editSettings.minSpeed`, `maxSpeed`, `speedStep`), set with a slider in the open row instead of three buttons. A value outside the range (saved, shared or passed in) is clamped to the nearest end and rounded to the step (`clampSpeed`), not reset to 1; only a value that is not a number becomes 1. Why: Rachel wants to drag to any speed she likes. Replaces "speed 0.75 / 1 / 1.25" (#3) and "a value that is not an option returns the version unchanged" for speed.
- 2026-12-03 (speed slider): Saved versions keep their format (2): they already store the speed as a number, so old 0.75 / 1 / 1.25 load unchanged and no bump was needed. Share codes went to format 2: the flags hold removed + 2 × the speed in hundredths (0.85× is "4q"), at most two characters a step; format-1 links (the speed's place among the old three) are still read. A code with a speed out of range is clamped, not refused.
- 2026-12-03 (speed slider): The slider moves in 0.01 while dragging and rounds to the 0.05 step; a drag within 0.04 of 1× snaps to 1× (`editCardSettings.speedSnap`), so 0.95× and 1.05× can still be reached by drag. Arrow keys move exactly one step and never snap; Home and End go to 0.5× and 1.5×. A drag reports the speed only on release (a rebuild mid-drag would drop the thumb), and gives focus back to the page so Space keeps reaching the video. The track has a small mark at 1×, placed at its middle in CSS, so it must move if the range stops being centred on 1×.
- 2026-12-03 (speed slider): The card's whole-video speed buttons (`SPEEDS` in `src/shared/types.ts`, hidden on the card today) were left as they are; only speed per move changed.
- 2026-12-03 (switch and ads, #47): Switching FitQ on no longer sends the video to the first move. In the first 15 s of the video (`segmentSettings.freshStartSeconds`) my version starts from the first move of my order; later than that the video is not moved and my version carries on from the move at the current time (a removed part: the next kept move; past every move: the first). Why: switching on at 10:03 went back to 0:00 and lost the place (QA run, E17). The 15 s rule keeps a freshly opened video, a class video and a video after a pre-roll starting at the top of my order even when it was reordered. Replaces "It starts at the first segment in the list (seeking there)".
- 2026-12-03 (switch and ads): Switching off restores the speed the video had before my version set one; a speed the user picked in YouTube's menu meanwhile is theirs and is left. Why: switching off inside a 0.75x move left the video slow while YouTube's menu said 1x (E18).
- 2026-12-03 (switch and ads, Rachel's rule): While an ad plays the card shows one plain line ("An ad is playing. Your practice starts when it ends." / "…carries on when it ends.") in place of the move and its buttons; the list stays and can be edited. Nothing of ours is seen or heard on an ad: the mirror is taken off and the music stopped until it ends, no cue, no jump, no speed change, and commands are not queued. Ad time is not practice time. The segment player's state carries `ad`; it is known from YouTube's `ad-showing` class only. Replaces "nothing happens during ads" as the whole story.
- 2026-12-03 (the cut, #49): Chapters no longer simply win over the captions. A chapter longer than 2 minutes is cut again inside with the caption cut (`refine.ts`); the chapter's title stays on any part the captions cannot name. Why: YouTube's automatic chapters are 2 to 4 minute blocks (a HIIT video got 6 parts for about 27 intervals; QA run, error mode A). Short and talk chapters are untouched. Replaces "chapters as they are" in the 2026-12-02 move-order line.
- 2026-12-03 (the cut): The caption cut also starts a part on the teacher's announcements ("next up", "exercise number", "we're going to", "nice job", a rest, "other side"), with a 20 s minimum instead of 30 s, and nothing is cut by the clock any more (the 90 s split of long stretches is gone). A part is named after the first pose at its cut, else in the teacher's own words from the announcement; a part nobody can name joins the one before. Replaces "named after the pose its captions name most" and "a stretch over 150 s is split into pieces of about 90 s" (2026-12-03, fast start).
- 2026-12-03 (the cut): A caption cut with fewer than 2 pose-named parts, or fewer than one per 6 minutes, or of a video over 3 hours, is not shown at all; the card gives its plain "couldn't read" message. Why: a 97-minute film became 62 parts named "Flow". A breathing or meditation video that names no pose now also gets no list; accepted for now.
- 2026-12-03 (the cut): Each remembered cut is stamped with the cutting method (`cacheSettings.method` = 2). An older cut is made again on the next visit unless the user has saved changes to that video or the AI made it. Why: otherwise every video Rachel already opened would keep its coarse cut. Replaces "once remembered, never changed" for unedited videos only.
- 2026-12-03 (quieter cues, #54): The spoken cue and its chime are always given at a real jump, but when the video just plays on into the next part they are given only if that part has another name and the last cue was at least a minute ago (`cueSettings.quietMs`). Why: with parts of 20 to 40 s the cue came about forty times in a 36-minute class (second QA run, N2). Replaces "3 s before a segment ends it says Next: …" for parts that follow on.
- 2026-12-03 (truthful list, #54): The edit list has no done ticks, each row shows how long it plays in my version instead of its timestamp in the original video, a copy is tagged "copy" with no number, the header gives my version's length, and the end says "Done". Why: each of the old details was false after an edit (QA E19 to E22, E28); a detail that could not be made true was removed rather than explained. Replaces "a check mark on moves done" and "copy 2" in the 2026-12-02 edit-widget lines.
- 2026-12-03 (log, tagline, description): A practice of the same video that starts within 10 minutes of the newest log entry's end is joined onto that entry (`sameSittingMinutes` in `src/features/log/content.ts`). Why: switching FitQ off and on again in one sitting left two entries (QA E33). The home page's tagline is now "Your own version of any follow-along video." and the extension's description says what it does since the 2026-12-02 change of core ("Cuts YouTube follow-along workout videos into moves. Remove, repeat and reorder them, and practise your own version."); only the `description` text of `public/manifest.json` changed, the name stays "FitQ".
- 2026-12-03 (stretch art, #42): The loading slot shows a hand-drawn woman in a slow standing side stretch (`public/art/stretch.webp`, 144 px = 2× the 72 px slot, ~3.3 s loop, 16 KB), with the deepest stretch as a still under prefers-reduced-motion (`stretch-still.webp`). Made at build time by `scripts/make-stretch-art.mjs` with OpenAI's newest top image model on Rachel's account (gpt-image-2.6-sunburst, high quality; sunburst over flare because it holds detail and consistency across edits at the same price). Only frames 01–04 are generated, with the hero as the reference image; the rest are copies and mirrors so both sides match. Both files are inlined into content.js as data URLs by the build (esbuild `dataurl` loader for `.webp`), like the fonts, instead of `web_accessible_resources`: no manifest change, and YouTube's page can't probe for the extension's files. The art is opaque with the slot circle's `--op-surface` as its page, not transparent: ffmpeg's animated WebP keeps earlier frames under transparent pixels, so every pose ghosted. The other hero takes (`assets-src/stretch/hero-a.png`, `hero-c.png`) are kept so Rachel can pick differently.
- 2026-12-03 (stretch art, Rachel's composition): Very minimal: a small raspberry spot (`--op-accent`) at the bottom, the figure standing on it, nothing else; the spot is the only colour (the pink top is gone; a tiny pink hair tie was tried and disappears at 72 px). The spot is painted by `scripts/make-stretch-art.mjs`, not taken from the model: the model's spot is erased and one exact ellipse is painted under the feet in every frame, and every frame's feet are pinned to the same point, so only the figure moves. Replaces the pink-crop-top hero (hero-b) of the entry above; those takes are kept in `assets-src/stretch/`.
- 2026-12-03 (stretch art, Rachel's final brief): The loading art is a pure thin-line figure (one ink line, no fills, no colour) flowing through floor stretches: child's pose → glide forward → lie flat → low cobra → cobra (held) → back, about 3.7 s a loop, 128 × 80 px with no circle, 40 KB lossless WebP (lossy left near-white blocks that showed under the blend). The art's page is pure white and the card draws it with `mix-blend-mode: multiply`, so it takes exactly the card's colour: a cream page showed as a faint box in real Chrome (lossy WebP and colour handling put the image's cream a few units off the CSS colour). Under it, the small raspberry loading ring is the loading indicator itself: an SVG in the card (`loadingRing` in `panel-v2.ts`, `--op-accent`, thin stroke, a quarter arc turning every 1.4 s, still under prefers-reduced-motion), not part of the frames. The loading state with art is a column: figure, ring, "Reading the video"; the seated-stick-figure fallback keeps its row. Replaces the standing side stretch, the pink top and the red spot of the two entries above; those heroes were removed.
- 2026-12-03 (Gemini cut, #57): With the user's own Gemini key (options page, `chrome.storage.local` only), Gemini watches the video in 5-minute pieces and its cut replaces the quick one ("Better moves are ready"). Why: measured in `docs/experiments/segmentation.md`; it is the only route that cuts videos with no speech. Opt-in and no server: nothing is deployed, the key never leaves this computer except to Google. `cacheSettings.method` is 3. Adds to the 2026-12-02 move-order line: with a Gemini key the order is remembered cut, quick cut, then Gemini; the Anthropic route is only used when no Gemini key is saved.
- 2026-12-03 (Gemini cut): Chapters that are about one per move (3 or more, 100 s or less on average) are kept and Gemini is not asked; coarser chapters are replaced by Gemini's cut. Why: in the experiment fine chapters were the truth, coarse ones hid moves. This replaces "the AI always beats chapters" for the Gemini route only.
- 2026-12-03 (Gemini cut): A video with saved changes is never swapped. The better cut waits (`ownPace.cutNew.<id>`) and the card asks; "Use the new cut" clears the saved changes to that video, "Keep mine" is remembered and ends the asking. Without saved changes the swap happens at any point in the video, not only during the first move (that limit stays for the Anthropic route). Why: the Gemini cut takes 10 to 15 s, often longer than a first move.
- 2026-12-03 (Gemini cut): No new permission. Chrome allows the call to `generativelanguage.googleapis.com` from the YouTube page and the options page as long as only the `content-type` and `x-goog-api-key` headers are sent; Google's optional `api-revision` header made Chrome block it, so it is left out (`src/lib/gemini.ts`). If Google stops allowing calls from web pages, the fix is a host permission for that one address plus a background worker; not built.
- 2026-12-03 (Gemini cut, decided by Rachel 2026-12-03, #59): when the teacher explains the next exercise during a break, the explanation belongs to the move it explains. A part starts at the break ("next up, burpees…"), so removing or repeating a move takes its explanation with it. In the Gemini cut a break of up to 30 s (`geminiSettings.leadInMaxSeconds`) starts the part after it; a longer one is a real rest and stays a part of its own; a break at the very end stays with the part before. The caption cut already works this way (a cut sits on the announcement; a short break and the announcement fold into the next move; a named "30 second rest" stays "Rest"), now pinned by a test. `cacheSettings.method` is 4, so unedited videos are cut again; a video with saved changes keeps its version. Replaces "the break is folded into the part before it" (#57), which was the open question here.
- 2026-12-03 (remaining QA, #59): In fullscreen the card is a small chip in the player's top-right corner ("Show moves" and the switch); it opens into the card only on a click and every fullscreen starts with the chip. Why: the card lay on the teacher and could not be put beside the picture (QA E30). Replaces "the card floats inside the fullscreen element" for the closed state.
- 2026-12-03 (remaining QA): What we pin in the player (the off switch, the fullscreen chip) fades out with YouTube's own controls when the mouse rests (YouTube's `.ytp-autohide` class on the player) and comes back when it moves. It stays in the top-right corner, left of YouTube's buttons. Why: it sat on the corner where some teachers show a countdown (QA E29); no corner of a picture is always empty, so it is there only when YouTube's own buttons are. Replaces "the off pill is always shown".
- 2026-12-03 (remaining QA): A scrub into a stretch that is in my order more than once lands on the copy nearest in my order to the step that was playing (the later one on a tie), also for the next kept step after a removed move. Why: it took the first copy found from the current step onward, wrapping round, so a scrub back could land on an early copy and two moves played again (QA E24). Switching on and editing keep their own rules.
- 2026-12-03 (remaining QA): While YouTube's player shows its own error screen the card says "YouTube can't play this video right now. Reload the page to try again." in place of the move and its buttons. Checked once a second, not through the segment player's state, because nothing in playback has to act on it.
- 2026-12-03 (remaining QA): The home page's "My versions" leaves out a version with nothing changed (after "Reset to original"). The entry stays in storage, because the class builder borrows titles from it.

- 2026-12-03 (remaining QA, Rachel via coach): No stick figures anywhere: not on the card's rows, the waiting disc, the "Next" moment or the class builder. The figure code and its tests are deleted. Why: FitQ cuts any exercise video (HIIT, dance, strength), the figures only knew yoga poses and were mostly the same standing one (QA E34). A row is grip, name, how long it plays, tags. The loading art (the line figure stretching) stays. Replaces the figure lines of the 2026-12-02 card decisions and #59's own first step (a figure only when the pose is recognised).
- 2026-12-03 (remaining QA, Rachel via coach): Five extras are built but hidden behind `featureFlags` in `src/shared/flags.ts`, all off: background music (no switch, never started), Share my version (no item; a shared link is ignored quietly), classes (no Add to class, no class builder, no next-video flow), the practice log (nothing recorded, no history or "This week") and Hold longer (+15 s: no button, the L key is left to YouTube, no badge). Why: Rachel wants the simplest version first. For Hold longer: someone who cannot keep up mid-move will not reach for a button; more time is already served by the speed slider, "+ Copy" and Wait for me. Code and tests stay; to bring one back, set its flag. The rules live in `wiring-view.ts` (`actionAllowed`, `shownOptions`, `keyHandlers`, `canLonger`, `practiceSummary`) and are tested both ways.
- 2026-12-03 (remaining QA, Rachel via coach): The home page is: one line of what FitQ does, "Find a follow-along video" (a YouTube search for follow-along workouts, not only yoga), My versions, a link to settings for the Gemini key, and the loading animation preview at the bottom. Practice history, This week and Classes are hidden with their flags. The toolbar popup is unchanged.
- 2026-12-03 (remaining QA): Music level not changed. QA measured it 28 dB under a teacher's voice (too quiet to matter, E31); with music hidden this is left for when the flag is turned on.
- 2026-12-03 (tokens and timeline, #62, Rachel via coach): No speech. The cue is one short, soft chime ("ding", 880 Hz, a fixed level of 0.12) a few seconds before a real change of move, at most about once a minute unless there is a jump, and once when a Wait-for-me hold starts; nothing during ads. "Spoken cues" became "Chime before the next move" (on by default). Why: a chime is enough; move names change with every video, so they cannot be pre-recorded in a calm voice, and the browser's voice sounds harsh. Replaces the spoken "Next: …" and the hold speech; the browser speech code is deleted.
- 2026-12-03 (tokens and timeline, Rachel via coach): The look of `docs/design/reading-cutting-ready.png`: a white card, near-black text and primary button, grey secondary controls, colour only on the timeline (gradient #EA62A6 → #B78CE7 → #7695E7, playhead #7695E7). Geist for everything, IBM Plex Mono for the countdown's digits, both bundled (SIL OFL) and inlined into the card, no font request to anyone. DM Sans, the cream, raspberry and teal tokens are gone. Replaces the 2026-12-02 Look.
- 2026-12-03 (tokens and timeline, Rachel via coach): One timeline is the card's progress and its loading state. Reading (nothing cut yet): a short band in the timeline colours slides along the empty track. Cutting (only while a first cut is on the card and the Gemini cut is being made): the first cut's ticks appear one by one. Ready: each part is a button that plays it; the played part is in the gradient up to the playhead. Buttons are greyed in Reading and Cutting. A cut that is ready at once goes straight to Ready. With reduced motion there is no band and the ticks appear at once. The stretching-figure animation is no longer on the card (its files stay).
- 2026-12-03 (tokens and timeline): The playing card drops "Move 4 of 12 · about 18 min left" and its bar: the timeline shows where you are and the header gives my version's length. The countdown beside the name is what is left of the current move ("0:24 left"). The list of moves sits behind the list icon; "All moves" is gone.
- 2026-12-03 (tokens and timeline): The played colour runs from the start of the timeline to the playhead (as on the reference), not only over the current move.
- 2026-12-03 (tokens and timeline): No moves and no Gemini key: the card says a Gemini key would cut it and how to reach Settings (the toolbar icon, then Settings; the popup got a Settings link). A key that hit its daily limit, or any other Gemini failure, gets its own plain line. A clickable link from the card to the options page would need a manifest change (a background worker or a web-accessible options page), so it was not made.
- 2026-12-03 (Gemini waits, Rachel via coach after a real-Chrome try): A 429 from Gemini stops the cut at once (no retry, no thumbnails fallback) and the card says the free daily limit is used up and how to go on (tomorrow, or billing in Google AI Studio). The whole Gemini cut has one 60 s deadline (`geminiSettings.totalTimeoutMs`), after which the card says it took too long. While Gemini watches a video with nothing else to cut, the card shows Reading with "Gemini is watching the video · about 15 s". Every Gemini step is in the opt-in trace (`fitq.debug`), numbers only. Replaces "a rate limit (429) gets more tries" (#57).
- 2026-12-03 (move list, #65, Rachel via coach): The move list follows `docs/design/move-list.png`: handle, play icon, name, length, speed chip, "⋯". A click on the play icon, the name or the length plays that move now; the chip, the menu and drags never play or move the playhead. Drag from the handle only, with a blue drop line; the current move plays on and the new order applies when it ends; "Move reordered · Undo". The chip opens 0.75× / 1× / 1.25× and a 0.05× slider. "⋯" holds Playback speed, Duplicate move, Remove move, Move up, Move down. Replaces the open-row editor of #30 / #37 ("+ Copy", "Remove", "Play from here" and the slider in the open row).
- 2026-12-03 (move list): Notices are a toast at the bottom of the card instead of a line that pushed the card down. The switch stays near-black when on (the timeline is the only colour on the white card). The current row is a pale pink token (`--op-current`).
- 2026-12-03 (list: fewer controls, #68, Rachel): Fewer controls on the move list. No play icon: a click anywhere on a row plays it, and the current move is its pale pink row. The speed chip shows only when the speed is not 1× or the row is hovered or focused, so an unchanged list is names and lengths. "⋯" holds only Duplicate move and Remove move (Put back / Delete copy). Move up / Move down are replaced by Alt+↑ / Alt+↓ on a focused row (read out); Enter plays it. Replaces the five-item menu and the play icon of #65.
- 2026-12-03 (list: drag anywhere, #68, Rachel): A row drags from anywhere on it, not only the handle: press and move more than 5 px (`editCardSettings.dragThresholdPx`) and it lifts, with the blue line and a gentle auto-scroll near the list's edges; less is a click that plays it. The six dots stay as a hint. Why: in her own Chrome Rachel could not drag a move at all. In headless Chrome with real CDP mouse input the handle drag did work, outside the player and in fullscreen; the likely cause is the target (the handle was 20 px wide with faint dots, and a press anywhere else on the row did nothing). The press listens on the window in the capture phase (the card's host stops pointerup from bubbling to YouTube), captures the pointer only once it is a drag (so a plain click stays a click), and the list is not rebuilt mid-drag. Replaces "drag from the handle only" of #65.
- 2026-12-03 (list: drag feel, #68, Rachel via coach): A drag feels physical. The row lifts within 120 ms (scale 1.02, a soft shadow from the one new shared token `--op-shadow-lift`) and follows the pointer 1:1 through its `translate` only, with positions measured once per drag. The rows it passes slide aside (180 ms ease-out), and on release it settles with a short spring (200 ms, a tiny overshoot) before the order is saved. No tilt: it was tried and looked less calm. The blue insertion line is gone: the sliding gap shows where the row lands. With reduced motion nothing animates. After a reorder the list keeps its scroll and re-centres only when the current move itself changes. Replaces the blue drop line of #65.
- 2026-12-03 (My Week step 1, #70, Rachel via coach): The planning place is the extension's home page
  (`public/home.html`, section "My Week"): import videos, put whole videos in a session, later put sessions on days,
  and see which videos have a "My version". The YouTube card stays the place to edit moves inside one video and to
  practise. No new permission: a small service worker (no permission) opens or brings forward the home page for the
  card's and the popup's "Open My Week". Replaces the first draft of this PR, which used Chrome's side panel and
  needed the `sidePanel` permission.
- 2026-12-03 (My Week step 1, Rachel via coach): A session is an ordered list of whole videos (video ids only). Moves
  are edited only inside one video, in its per-video "my version"; a session never stores move edits, so the same
  video on two days plays the same saved version. Between videos (a later step) the card shows "Next video: <title>
  →". The picker offers "Add N as a new session" and "Add to Unscheduled"; the session plays the videos in the
  order they were ticked.
- 2026-12-03 (My Week step 1): Videos and playlists are read by the content script on a YouTube tab (it fetches
  youtube.com from youtube.com), not by the panel, so no host permission and no API key are needed. The panel asks
  every open tab and the first YouTube tab answers. With no YouTube tab it says so. If YouTube stops serving the page data,
  the fallback line tells the user to add videos one at a time from the card.
- 2026-12-03 (My Week step 1): My Week is one object under `unrush.week` in `chrome.storage.local`, shaped
  (`Source`, `SavedSession`, `Occurrence`) so a website can read the same JSON later. A source is keyed by its video
  id: one video is in My Week once.
- 2026-12-03 (My Week step 1): A pasted single video goes straight into Unscheduled; a playlist opens the picker
  with nothing ticked, several links with all ticked. Videos under a minute (Shorts) are refused and not pickable.
  A link to a video inside a Mix adds that video (Mixes cannot be read). Nothing is cut on import. A "My version"
  badge is read from the existing "My versions" record, never copied.

- 2026-12-03 (friction QA): The 15 s fresh start counts from the start of the earliest kept part, not from 0:00, so a removed talk intro does not use it up. Why: a video that had played its 30 s intro began my version at the move the video had reached, and the move dragged to first place was skipped (QA friction report, F07). Switching on well into a class still leaves the video where it is. Extends the 2026-12-03 "Switching on does not rewind" entry.
- 2026-12-03 (friction QA): The ⋯ menu of a removed move has only Put back. Why: Duplicate made a copy that plays (copies start kept), so duplicating the left-out intro brought the talk back into my version (F09).
- 2026-12-03 (friction QA): In the Gemini cut a part named like a chapter of talk ("Talk", "Intro", "Welcome") is talk even when the model marked it a move, unless the name names exercise; "talk" joins the chapter talk words. Why: on a no-talking stretch video Gemini returned a 25 s opening "Talk" marked as a move, and it played as move 1 (F05). A cut already cached is not made again.
- 2026-12-03 (save as preference, Rachel's design via coach): Edits no longer save themselves. The card offers "Save as preference" at Ready (also with no edits), "Save changes" once the card differs from what is saved, "Using your preference" with "Use original this time" on a later visit, and "Remove saved preference" (with Undo) in ⋯. A video with a saved preference is played from it at once: the cutter does not run and Gemini is not asked. The store is unchanged (`ownPace.version.<id>`, format 2; a talk mark is now kept on saved moves), so every version auto-saved before this is a saved preference and "My version" badges mean "has a saved preference". The options page's speed for new videos (`ownPace.newVideoSpeed`) applies only without a preference. Replaces "every edit is saved at once" (#18).
- 2026-12-03 (friction follow-ups, Rachel via coach): (1) With a Gemini key the quick cut is usable at once: the card is Ready with its buttons on while Gemini cuts, and the better cut arrives as the quiet "Better moves are ready" swap. `cutStage()` no longer returns "cutting". Replaces "Buttons are greyed in Reading and Cutting" (2026-12-03, tokens and timeline) for Cutting. (2) A video with a saved preference switches FitQ on by itself when its page opens (YouTube, My versions, My Week) and starts at the first move of the saved order, wherever YouTube resumed it; a video without one still starts off. Extends the #27 list of pages that switch on by themselves. (3) The move list is open the first time a video is Ready; after that the list icon's last choice is kept (`ownPace.listOpen`). Remove stays in ⋯ and the speed chip stays hidden at 1×. (4) Better moves must not be worse: a Gemini cut with fewer than 70% of the shown cut's moves (talk not counted, at least 4 shown) is offered ("Gemini found 6 moves · Use them / Keep these") and kept as a pending cut, so it is not paid for again; Gemini's opening and closing runs of talk-named parts ("Intro and warmup talk", "Explain circuits and workout", "Wrap up") are talk unless they name a rest, stretch, pose or flow. (5) Not now: a welcome page on install and a Settings link on the card (they need a background worker in the manifest).
- 2026-12-03 (My Week step 2, #74, Rachel via coach): Scheduling. An occurrence points at a saved session; the same
  session on Tuesday and Saturday is one session, so an edit to it (or to a video's version) shows on both days.
  Moving an occurrence changes only its date; "Remove from day" keeps the session (with Undo); deleting a session
  takes it off every day. A loose video dropped on a day becomes a one-video session named after it. A day holds a
  one-line goal (chips Mobility, Balance, Heat add themselves to it). Lengths count each video's saved version.
- 2026-12-03 (My Week step 2): Drag onto a day reuses the card's move list (its threshold, timings, shadow token and
  six-dot grip, imported from the panel feature); while lifted a card shrinks to its title line so it never covers
  the days it is aimed at. Every drag has a keyboard path: "Schedule…" / "Move…" opens the shown week's days.
  A session's name is a title that drags with the card; a click turns it into a text field to rename.
- 2026-12-03 (My Week step 2): The import box is a growing textarea, not a one-line input: an input drops the line
  breaks of several pasted links, so they ran together (bug in step 1, found by a real Cmd+V paste in testing).
- 2026-12-03 (My Week step 2, from the QA report W01): With no YouTube tab open, the home page opens youtube.com in a
  background tab, reads through it and closes it again (`helperTabUrl`, no permission needed). Replaces "with no
  YouTube tab it says so". Deleting a session and taking a video out of My Week have Undo (W04, W05).
- 2026-12-03 (My Week step 2, Rachel via coach, QA W03 and W08): Videos in Unscheduled can be ticked and made into a
  session ("Make a session of N", in the order ticked). The "Not cut yet / Cut" labels are gone from the page
  (users cannot act on them); `cutStatus` is still kept in the data. Nothing shows for a feature that is not built.
- 2026-12-03 (My Week steps 3 and 4, #80, Rachel via coach): A session's videos are edited on the home page (order,
  add, remove with Undo); a video's moves are only shown there (its saved version, read only, or "Not set up yet")
  with "Open on YouTube": moves are edited only on the YouTube card.
- 2026-12-03 (My Week step 4): Start session reuses the classes run state and fragment (`#unrush-class=<session
  id>&i=<n>`, `saveRun`); `findAutoStart` resolves My Week sessions first and is never hidden by
  `featureFlags.classes`. Unlike a class, a session never moves on by itself: after a video's last kept move the
  card's primary button reads "Next video: <title> →" and opens it in the same tab ("Opening <title>…" meanwhile);
  each video starts from its first kept move. A line "Tuesday mobility · video 2 of 3"; after the last video
  "Session done · 42 min" (saved versions counted) with "Back to My Week". If the browser keeps the next video
  paused, the card offers "Start next video". The card action "rest" is no longer hidden with classes, since it
  also drives sessions.
- 2026-12-03 (My Week, Add to Google Calendar, #82): A day's session has "Add to Google Calendar": Google's prefilled
  new-event link (calendar.google.com/calendar/render?action=TEMPLATE), opened in a new tab; no API, no sign-in from
  us, no permission. Title = the session's name; the entry's start time and the session's estimated length in the
  browser's time zone (`ctz`), or an all-day event without a start time; details = how to start it in FitQ, then
  the videos in order with their YouTube links. The way back into FitQ is the first video's YouTube link with
  `#unrush-class=<id>&i=0`, not an extension page: Chrome blocks chrome-extension:// pages opened from a web page
  (ERR_BLOCKED_BY_CLIENT, tested), and Google's link redirect keeps the fragment, so the session starts by itself.
  The text says it needs FitQ installed in Chrome.
- 2026-12-03 (My Week full QA, Q1): The saved playing run (`ownPace.classRun`) counts for 10 minutes only
  (`classSettings.runMaxAgeMs`). Why: a session left halfway came back by itself ("video 1 of 4") whenever its first
  video was opened again, days later too. It is only a fallback for YouTube dropping the address fragment while the
  next video opens. A fragment in the address still always resumes.
- 2026-12-03 (My Week polish, Rachel via coach, after the full QA): First visit shows only the three steps
  (Import · Plan your week · Start) and Import's paste box, focused; the week strip and the lists appear once there is
  something in My Week. "Set up" on a video that is not set up yet (open session, Unscheduled) opens it with
  `#unrush-setup`: FitQ on, the move list open, ready to edit and "Save as preference". Pages opened by Set up or
  Start keep the off switch shown while YouTube hides its controls. "YouTube may play an ad before each video." under
  Start session and on the card during the first video's ad. The "Next video: <title>" button takes its own row and
  shows the whole title (up to three lines); the "Next: <title>" line is hidden while the button names it.
  My versions gets no Set up: it lists only videos that already have a saved version.
- 2026-12-03 (Schedule and Save to Library, #86, Rachel via coach): The card's "Add to My Week" is replaced by two
  actions under the header (docs/design/schedule-card.png): Save to Library (the old Unscheduled tray, renamed
  Library) and Schedule, a compact date picker in the card (this week, ‹ › other weeks, days before today greyed).
  Picking a day schedules the video as a one-video session (reusing its own one-video session if there is one) and
  confirms inline "Scheduled for Sat, Dec 5 · View in My Week →", which opens `home.html#my-week&date=…&entry=…`.
  Playback is not touched. The buttons show while FitQ is on (the off state stays a small switch); the toolbar
  popup offers Save to Library at any time. On My Week the selected day's entries come first, each with a dark
  Start; Library rows have Schedule (the same picker) and "Create session" when several are ticked. A one-video
  session's line on the card is just its name (no "video 1 of 1").
- 2026-12-03 (My Week as a full-width weekly planner, #88, Rachel via coach): My Week has its own page,
  `week.html` (src/pages/week/), full width: "FitQ · My Week", ‹ week › and a black "Import from YouTube" on top;
  seven equal columns Monday to Sunday with real dates (the mockup's dates were wrong), today in pale pink; each
  day's workouts as cards (covers, stacked for a session; name; length from saved versions; Start; "⋯" for Move,
  start time, Open session, Google Calendar, Remove from day); an optional goal under the date ("+ Add a goal");
  the Library in a right-hand drawer that can be hidden (remembered in this browser). The selected-day panel and the
  goal chips are gone (every day shows). The home page keeps a small "Open My Week" card; settings stay on the options
  page (a link in the header). "Open My Week" and "View in My Week" open week.html. Narrow windows: the board keeps
  150 px columns and scrolls sideways; the drawer goes under it. No data changed: sessions, days, Library and
  preferences read as before. The Sessions list in the drawer shows sessions of several videos and any session on no
  day (one-video sessions live on their days).
- 2026-12-03 (#88): YouTube now serves some browsers the page data as JSON in `<script id="yt-initial-data">` instead of
  `var ytInitialData = …`; the reader takes both (found on a fresh profile, where every playlist import failed).

- 2026-12-03 (a My Week session never dead-ends, Rachel via coach): when a session's video can't play (YouTube's
  error screen in the player, a removed video whose page has no player at all, or the card could not start on it:
  no player, no moves), the card says "This video can't play here. You can go on with the session." and its button
  reads "Next video: <title> →" at once, or "Skip this video" on the last video (which finishes the session: "Session
  done" and "Back to My Week"). Again is hidden then (nothing to repeat). Outside a session the old messages stay
  ("Reload the page to try again", the no-captions note). A removed video is detected by YouTube's
  `ytd-watch-flexy[player-unavailable]`; an error inside the player by `#movie_player .ytp-error`.
- 2026-12-03 (close the gaps, #93, Rachel via coach): the UI says "workout" everywhere (planner, card); the data
  keeps its names (`sessions`, `SavedSession`, `#unrush-class`). The Library is every saved video: the Unscheduled tray
  is folded in, so a video stays in the Library when it is on a day or in a workout (its × shows only while no workout
  uses it). Imported playlists are kept as one Library item (`WeekData.playlists`, keyed by list id, videos in
  playlist order; older saves read as none) that opens to its videos; "Use all" picks them in playlist order.
  "+ Add workout" under each day opens the drawer for that day: tick videos (in order), Use all on a playlist, or
  paste a link (video, several, or a playlist, saved and ticked); "Add to Sat, Dec 5 (n)" makes one workout there
  (one video reuses its own workout; picks from one playlist take its name). Each day card has a visible
  "Reschedule" (the day menu; "Move…" left the ⋯ menu). Start keeps the run as `{ workout id, index }` and reads the
  order from the saved workout when the next video opens, so a reorder in the planner still counts (not a frozen
  copy of the list). On the card: "1 of 3 · <video title>", "Start workout" when the browser kept the video paused,
  "Workout complete · 42 min", "Update preference" for a changed preference, and "Retry" next to Next video / Skip
  video when a video can't play (reloads the page; the workout stays).
- 2026-12-03 (planner polish, #93, Rachel via coach): My Week stays optional; following along on YouTube stays one
  click and no copy says My Week is needed. A day card reads: title, time if set · estimated length, "Start on
  YouTube", then Reschedule and ⋯. The daily goal is optional and written by the user; Mobility, Balance, Heat show
  under the open field and a click fills it (it stays open to edit). "Add to Google Calendar" on a workout with no time
  asks first, in the menu: a time (saved as the workout's start time too) or All day; then it opens the prefilled event.
- 2026-12-03 (three flows, #97, Rachel via coach): **Import lives in the Library.** One "Import from YouTube" button,
  in the Library header (the page header's and the empty Library's are gone); it opens inside the Library pane, so
  opening or closing it never moves the calendar. No tabs: one field for a video or playlist link. Import only adds to
  the Library: "Add N videos to Library" (the old "Add N as a new workout" left Import; a workout is made by
  scheduling, or by ticks in the Library). A pasted single video now shows a preview first (one click more, so it is
  never added by mistake); a playlist opens with every video ticked. Picked videos from one playlist become one group
  under its real name **in YouTube's order**, whatever order they were ticked in, also across imports. A failed read
  keeps the link and offers Retry.
- 2026-12-03 (#97, Rachel): **"Browse my playlists" is dropped.** It doesn't serve the core (following along on YouTube
  with a saved version), and pasting a playlist link already covers it. No code reads the user's own playlists page;
  Watch later and Liked stay unread as before.
- 2026-12-03 (#97): **My versions** is a Library filter (All · Playlists · My versions): one row per video with an
  explicitly saved preference (the edit feature's saved record exists), also videos never added to the Library;
  titles from the card's own list. "My version" now marks exactly those videos everywhere in My Week (before: only
  versions with a changed move). Start on YouTube there opens the plain watch page; the card switches on with the
  saved preference by itself.
- 2026-12-03 (#97): the calendar and the Library sit side by side with a draggable divider (or arrow keys on it). The
  Library is 300 px at least and leaves the calendar 560 px at least (narrower, the calendar scrolls sideways); its
  width and open state are remembered in this browser (`localStorage`), not synced. "View in My Week" shows the day's
  week, rings the new card for a few seconds and floats "<name> is on Saturday." over the page; it scrolls only if the
  card is out of view. Library rows are compact (72 px covers, one Schedule button; "Set up" is small text).
- 2026-12-03 (card rows, #96, Rachel; design `docs/design/move-rows.png`): each move row is [grip] [name] [length]
  [speed, always shown] [+] [−] on one line. + puts an independent copy right below (same move, same speed, a quiet
  "Copy" tag): its own row to drag, play, speed up or remove (the edit engine's `duplicateStep`, so saved data is
  unchanged). − on a move from the cut skips it (struck through, Restore); on a copy it removes only that copy. A
  rounds counter was built first and dropped the same day at Rachel's word: do not bring it back. The ⋯ row menu and
  the big Repeat / "Next move" buttons are gone; a move name or a timeline part starts that move, moves follow on by
  themselves, and with Wait for me on a small play control shows only while the card waits. Every row edit shows
  "… · Undo" that reverses only that edit. The line beside the list icon says "Unsaved changes · Update preference"
  (or "Save as preference"); the new order becomes the default only on that click.
- 2026-12-03 (Ready before Playing, #96, Rachel): switching FitQ on and finishing the cut stops at **Ready**: the
  video paused (never an ad; the pause waits for the ad to end), the list editable, a Start button. This replaces
  the rule that a saved preference plays by itself: it now shows "Using your preference" and waits for Start too.
  Start reads the current order and begins at its first playable move (skipped moves and talk are not in the
  order). An explicit Start from My Week (Start on YouTube, Next video in a workout) carries through: that video plays
  at once from its first move, no second Start ("Start workout" stays only when the browser needs a click). A play
  from YouTube's own controls more than 2 s after Ready begins my version where the video is; YouTube's autoplay
  right as the page (or an ad) ends is paused again. While playing, a reorder keeps the current move and its time;
  "Up next: <move>" says what really plays next; when a reorder puts a move before the current one, the Undo notice
  also offers "Restart from first move", and only that click seeks back.

- 2026-12-03 (Library QA, L01, L02): A day never holds the same workout twice: scheduling a workout on a day it is
  already on, or adding the same videos in the same order to a day that has them, gives back the existing entry
  (single videos already did). Another order or another day is still a new workout. Removing an imported playlist
  keeps a video that was saved on its own before the import (the import only grouped it).

- 2026-12-03 (#100, AI cut keeps the good pieces): one failed 5-minute piece no longer throws the Gemini cut away. A failed piece is tried once more after `geminiSettings.retryAfterMs`, only while the try can end before the 60 s deadline; a piece that fails twice is filled from the quick cut and listed in `GeminiCut.filled`. A timeout or unreadable reply now gets that one retry too (replaces "a piece that times out is not tried again", #57: the deadline now bounds the wait). A 429 still stops the cut at once when no piece got through (the used-up limit, as decided earlier today); a 429 while another piece got through is taken as a per-minute limit on pieces sent together and gets the one retry. A busy server gets one retry instead of two. Pieces Gemini answered are remembered per video (`ownPace.cutPieces.<id>`, kept for the same model and `cacheSettings.method` only, forgotten once a cut is made from Gemini alone), so no piece is paid for twice. At a join, a same-named part already running when the piece begins merges with the part before; the same name at a real later start stays a new part (second side). Not wired yet (outside this change's files): moves.ts passing the shown quick cut (`quick`, today the caption cut is used) and treating a cut with `filled` stretches as not final, so a later visit asks for the missing piece; `geminiSettings.retries` is no longer read.
- 2026-12-03 (talk rows, issue 104, Rachel): nothing is skipped automatically. A new version plays every part, talk
  too, because some people want to hear the teacher; the user skips a part with − (struck, Restore). This replaces
  "a new version leaves talk parts out" (2026-12-02, edit widget) and makes "Reset to original" go back to every
  part playing. Talk rows say what they are with a small neutral tag, by where they sit in the video: "Intro"
  (before the first move), "Talk" (between moves), "Outro" (after the last move); the name stays as the cut gives
  it. For people who never want talk, "Skip intro and talk" in ⋯ (`ownPace.skipTalk`, off by default, remembered
  across videos) makes talk rows start struck on new versions; switching it on or off changes the card at once only
  while it shows an unedited new version, and a saved preference keeps its own skips. A teacher's explanation of the
  next exercise still belongs to that move (#59); only stretches not tied to a move are talk.

- 2026-12-03 (follow-up to #100/#101): the two "not wired yet" pieces are wired in `moves.ts`. Gemini fills a failed
  piece with the quick cut the card shows (not the caption cut), and a Gemini cut with filled stretches is remembered
  as `partial` (cache entry field), so the next visit asks Gemini only for the missing pieces; a complete cut stays
  final. The unused `geminiSettings.retries` is removed (one retry per piece, `retryAfterMs`).

- 2026-12-03 (quick cut, #102): **Captions in es, de, fr, ko, ja and zh are cut with that language's words, and names
  stay in the video's language** (no translation). English captions take the English cut unchanged. When the creator
  wrote English captions, YouTube's transcript panel answers in English and the English cut runs; only the backup
  caption route picks the video's own track. Kept because the English cut is the best tested.
- 2026-12-03 (quick cut, #102): **Chapters are checked before they are moves.** Two chapters covering most of the video
  with a long generic one ("Workout", 27 min), a coarse list of mostly generic titles, or a part still much longer than
  the rest after the captions had their go: the chapters are not used and the caption cut takes over. **Changed by
  #108 (Rachel: rough chapters beat no list):** when the captions name no moves either and there is no Gemini cut, the
  chapters are shown anyway as rough chapters (trace "moves: rough chapters shown, nothing else named moves - …")
  instead of the plain message; a caption cut still wins over them and a later Gemini cut replaces them. Fine chapters and long named holds (yin) are always kept. Undo by making
  `chapterDoubt` and `tooLongPart` return null. The cut method number was not raised: that would make Gemini re-cut
  (and charge for) every remembered video.

- 2026-12-03 (card and captions, issue 111, research in `docs/experiments/caption-language.md`): **a non-English
  video is cut from captions the creator wrote in English when there are any, else from its own language** (written
  over auto-generated), else YouTube's default. On 5 Japanese and Korean classes the English captions gave about
  twice as many moves (11 vs 6, 25 vs 12, 11 vs 0, 14 vs 6, 19 vs 9): accuracy first, at the cost of English names
  on those videos. Flip with `captionsContent.preferWrittenEnglish = false`. Both routes name the track they want
  (the panel through field 6 of its params), from the Android player's track list, now fetched for every cut video
  (one more request), because the web player request from the content script is "unplayable" with no tracks. The
  spoken language is the original audio track (".4"), else the auto-captions' language unless the title's script
  rules it out (Master Leung's Cantonese auto-captions say Vietnamese). Replaces #102's "only the backup picks the
  own track".
- 2026-12-03 (card, issue 111, L15): a video already on a day from today on shows a quiet "In My Week · Sat, Dec 5"
  (a link to that day) instead of Schedule and Save to Library; a video only in the Library shows "In Library" and
  keeps Schedule. Past days do not count. A one-video workout named after its video shows no workout line (YouTube
  shows the title right above); a renamed one still shows its name.
- 2026-12-03 (card, issue 111): the no-moves line says what is true, one case each (no captions; captions that
  couldn't be read, with "Reload the page to try again."; captions in a script with no word list; captions that name
  no moves; each with the chapters if any), then what would help (a Gemini key, "in any language"). Table in
  `docs/experiments/caption-language.md`.

- 2026-12-03 (Library QA fixes, #110): **Schedule on a playlist longer than 90 minutes asks first** ("Schedule all 27
  videos (10 h 53 min)?" → Schedule all / Pick videos), on the button and on a drag onto a day; shorter playlists stay
  one click. The limit is `weekPageSettings.longPlaylistSeconds`. **A video already in the Library shows the
  Library's length in every preview** (YouTube's watch and playlist pages round differently). **"+ Add a goal" sits
  under "+ Add workout" while a day has no goal** (a set goal stays under the date), so the hover-only hint leaves no
  empty strip at the top. **The ticks bar is at the bottom of the Library**, sticky, so ticking never moves the rows.
  The day card ⋯ keeps its time row, now labelled "Time" instead of "Start".

- 2026-12-03 (Ready after ads, issue 114): **at Ready only a real user action starts playback**: the card's Start, a
  tap on a move, or YouTube's own play pressed after the ads are over. A play while an ad shows is the ad's, never the
  user's (it used to begin the version mid-ad on the second of two pre-rolls). Every ad that ends while Ready (one,
  two or more pre-rolls, or a mid-roll after a scrub) pauses the video and restarts the 2 s window in which a play is
  taken for YouTube's autoplay; the ad check notes the time while the ad still shows, so a play that comes before the
  check sees the end is caught too, and a second look 2 s later pauses a video YouTube set going with no play event.
  A play pressed within 2 s of an ad ending is paused like the page-load autoplay; press again. The My Week start
  (not Ready) is unchanged. Extends #96.
- 2026-12-03 (issue 116, Rachel): **the calendar folds away too**, the same way the Library does. A "Calendar" toggle
  sits next to "Library" in the header (same style). At least one pane always stays open: hiding the last one shows
  the other. Alone, the Library takes the page up to 960 px wide, centred; the week's ‹ range › hides with the
  calendar. Dropping the divider within 120 px of the row's left edge folds the calendar, within 120 px of its right
  edge the Library. While held there the pane is dimmed and "Release to hide Calendar" / "Release to hide Library"
  shows by the pointer; it folds only on release there, and dragging back out cancels (Rachel). The Library keeps its
  width from before the drag. Both open states are remembered in this browser (`unrush.calendarOpen`, `unrush.libraryOpen`); the first visit
  shows the calendar. Schedule in the Library keeps its own day picker, so it works with the calendar hidden; "View in
  My Week" opens the calendar. The arrow keys on the divider only resize (no fold).
- 2026-12-03 (issue 118, Rachel): **one clear path from Library to Start.** Each action has one result:
  - **Import** ends in the Library: the video or playlist is added (or reused) and lit, nothing else opens and the
    calendar is untouched. An import never makes a workout (test). The light used to be wiped by the redraw that
    follows every save; it now lasts its whole fade (`freshMs`).
  - **Schedule** on a video puts one card on that day under the video's title. A one-video workout FitQ named
    ("New workout 3") is reused and shown under its video's title; a one-video workout the user named is left alone
    (Schedule makes the video its own workout). One-video workouts are listed under Workouts only once renamed; the
    saved record always stays, so nothing scheduled is lost.
  - **Create workout**: checkboxes stay visible; one tick keeps using that row's Schedule; two or more show the bar
    "N selected · Create workout". It opens a short preview in the right pane (order, drag or arrow keys; name; the
    line about Next video; Save workout / Schedule workout). Ticking never saves anything. Starting names: one video
    its title; all from one playlist the playlist's name; hand-picked the first title + " + N more" (it follows the
    order until she types a name). Library hint: "Select 2 or more videos to create a workout."
  - **Details** open in the right pane only on purpose (a calendar card, a Workouts entry), with Start on YouTube
    always shown; Close brings back the Library, the panes and the scroll as they were. The full-width panel under
    the calendar is gone.
  - **Calendar cards** are for scanning: small cover, title (two lines), follow-along length (My version when there
    is one), time if set, "My version", "3 videos". Start (a play icon, "Start on YouTube") and ⋯ (Reschedule, Time,
    Add to Google Calendar, Edit moves on YouTube, Remove from calendar) appear on hover or keyboard focus, over the
    cover, so nothing moves; on touch they stay hidden and the card opens its details. Remove from calendar takes off
    only that day's entry. "Set up" is now "Edit moves on YouTube", in ⋯ and the details, no longer on Library rows.
  - **Today** is the dot by the date only (no tinted column). A just-scheduled card gets a brief ring and is brought
    into view, as "View in My Week" (`#…&entry=`) already did.
- 2026-12-03 (issue 121, Rachel): **card features are findable.** Testers did not know + duplicates, that ⋯ holds
  Mirror, or whether + did anything. The simplest set, no tour and no modal:
  - **Tooltips** on every icon control, one small component (`panel/tooltip.ts`, tokens only): grip "Drag to
    reorder", + "Add a copy below", − "Skip this move" / "Remove this copy", Restore "Play this move again", speed
    "Speed for this move", ⋯ "Mirror, chime and more", the switch "FitQ on/off". After 400 ms of hover, at once on
    keyboard focus (`:focus-visible` only), never on touch. A row control's tooltip sits above its row (below when
    there is no room), ⋯ and the switch avoid the whole header, so what is being acted on stays in view. After a press
    no tooltip shows until the pointer moves 8 px (the list redraws under a still pointer). The native `title` on these
    controls is gone (an empty `title` also keeps the header's own tooltip off them). Accessible names start with the
    same words ("Add a copy below: Squats"); ⋯ is now named "Mirror, chime and more", no longer "Settings". The
    switch keeps "FitQ on" / "FitQ off" with its checked state.
  - **Feedback.** + : the Copy row slides open under the original (200 ms; no slide under prefers-reduced-motion),
    glows soft pink for 1.2 s, and the toast says "Copy added · Undo" for 4 s (`undoSettings.copyMs`; was
    "Squats copied" for 5 s). − : the strike draws across the name (200 ms; plain strike under reduced motion). A drop
    (drag or Alt+arrow): the row glows as it settles. The glow is a colour fade, so it stays under reduced motion.
  - **One-time tip** at the top of the list: "Tip: + adds a copy · drag to reorder · ⋯ has Mirror and more" and ×.
    It is remembered as seen (`ownPace.cardTipSeen` in chrome.storage.local) the moment it first shows, not on ×, so
    it appears on one video only, ever, even if ignored; it stays through a better cut of that video until × or the
    page changes. Chose "first time only" over "until dismissed" so it can never nag.
  - **⋯ descriptions:** each switch already had a line under its name; Mirror now reads "Flip the video so it
    matches your left and right", the chime "A soft ding a few seconds before the next move starts", and Remove saved
    preference shows its line under it (it was a hover title).
  Checked headless (Chrome for Testing, muted) on `JhzUnwii3MU`: screenshots in `docs/screenshots/discoverability/`.
  Unverified: Rachel's own Chrome with a real mouse, touch, a screen reader by ear.
- 2026-12-03 (issue 124, eval modes D and F): **the card folds over the video; Schedule is in the popup.**
  - **D, narrow window.** When the card, where it stands, would lie on the YouTube player (one-column layout, about
    900 px wide, or dragged there), it **folds itself to its header while a move plays** and opens again at a hold, at
    Ready, Done, a rest or a message. The folded header is one slim strip (no cover picture) that names the move:
    "Plank · Move 4 of 12". A click on it opens the card for the rest of that move; a second click folds it again. The
    wide layout is unchanged (the card sits beside the player there and never folds). Chose folding over placing the
    card under the player: under the player means moving our card into YouTube's own page layout (`#below`), which
    YouTube rebuilds on navigation and A/B tests, and the card's fixed-position styles, drag and fullscreen chip would
    all need a second mode. Folding reuses the existing fold, needs no YouTube DOM, and works wherever the card is.
    With "Wait for me" off (the default) moves follow each other without a hold, so the card stays folded until Done.
    Measured: covers 5% of the player while a move plays (was 39%) on T02 T08 T12 T17 T21 T31.
  - **F, Schedule while off.** The toolbar popup has **Schedule** next to Save to Library, with the same week picker
    as the card (Monday first, past days greyed, ‹ ›). A day puts the open video on it ("Scheduled for Sat, Dec 5")
    without switching FitQ on or cutting the video. The off pill stays just the switch. The popup's existing message
    (`weekMessages.addCurrent`) now takes an optional `date`, answered by `scheduleOpenVideo` in `week/current.ts`.
  - **Row names** wrap to a second line inside the same 44 px row instead of ending in "…" at about 14 characters.
  - **"Skip intro and talk"** on a video with no intro, talk or outro rows: the line under the switch says "No intro
    or talk in this video" instead of nothing happening silently.

- 2026-12-03 (issue 125, eval mode B): **the opening part is tagged Intro.** A part at 0:00 that names no move and
  comes before the first named move is talk. Caption cut: a plain "Flow" (or, in another language, the unnamed
  opening such as "开始") of at most 120 s (`movesSettings.openingTalkMaxSeconds`); longer, it stays a move, because a
  long stretch nobody named may be exercise and wrongly skipping a move is worse than keeping some chat. Chapters: a
  first chapter at 0:00 whose title names no move, under 60 s (`openingChapterMaxSeconds`), or under 120 s with a
  talk word ("Workout Structure"). "Names a move" means a known pose in any language pack or a word in
  `talkWords.openingMove`; "Workout", "Exercise", "Round" and "Set" do not count there (unlike `alwaysMove`), so a
  title card like "Killer HIIT Cardio Workout" is talk. "structure" and "bumper" joined `talkWords.introOutro`. Checked
  on the 6 repro videos and, as controls, the 25 other eval videos and the language samples: the only other changes
  were openings the creators' own chapters call Intro (`AvWVYgzH_f4`, `f3EiRou9p3o`) and "動画紹介" (video intro).
  The opening keeps its row; nothing is removed.

- 2026-12-03 (issue 128, Rachel): **the card's preference, Schedule and My Week actions say what they do.** Testing in
  her Chrome she could not find how to save her version or reach My Week: L15's quiet "In My Week · Fri, Dec 4" did
  not look clickable, and "Saved for this video" did not say what was saved. Same layout, clearer words:
  - **Set preference** (was "Save as preference") at Ready when the video has a cut and nothing is saved. After the
    click, a small **My version** badge replaces "Saved for this video"; a later visit that plays the preference shows
    the same badge with "Use original this time" (was the words "Using your preference"). Any difference from the
    saved version shows **Update preference** ("Unsaved changes · Update preference"). Saving stays an explicit click.
  - **Schedule this week** (was "Schedule") is always shown, also once the video is on a day. It opens the same day
    picker: another day adds a new entry; the same day still gives back the existing one (no double).
  - **View My Week →** is always shown, an underlined link next to the buttons. When the video is on a day from today
    on, that day is beside it ("View My Week → Fri, Dec 4", or "Today") and the click opens My Week on that day with
    its card ringed (`#my-week&date=…&entry=…`, the next entry from today); otherwise it opens My Week on this week.
  - Save to Library is still offered only while the video is not in My Week at all; "In Library" is gone.
  - **This reverses part of L15** (issue 111): Schedule is no longer hidden for a scheduled video, and the "In My
    Week · <day>" / "In Library" line is replaced by the link above.
  - **Timeline tooltips.** The timeline's parts (each named after its move) used the native `title`, which stayed over
    the big current-move title with the previous move's name ("Push-up to reach through"). They now use the card's own
    tooltip (`panel/tooltip.ts`), placed below the timeline (the title is right above it). Every card tooltip goes away
    when the card moves on to another move, when its control is redrawn, hidden or renamed, on any scroll (card or
    page) and when the pointer leaves the card. Not on every playback redraw: that would make the list's tooltips
    vanish within a quarter second while a video plays.

- 2026-12-03 (My Week journeys, `docs/design/my-week-journeys.md`): **one next step per case.** Rachel kept
  Calendar on the left and the Library on the right (both foldable), **Save to Library** as its own button, and the
  day goal (moved, not removed). Changes:
  - **Below 1200 px** (`weekPageSettings.onePaneBelow`) the two panes show **one at a time**; the header's Calendar
    and Library buttons switch. At 1100 px the Library used to cover Saturday and Sunday. A choice forced by the
    narrow window is not remembered; going wide again restores the panes as last left.
  - **Links pasted together keep the pasted order.** chrome.storage gives object keys back sorted, so videos saved
    in one batch (same `addedAt`) came back sorted by id; the tray's order now breaks the tie (`libraryItems`).
  - **A one-video card opens just that video** (title, length, Start, its moves or Edit moves on YouTube), not the
    reorder / + Add a video editor. A renamed one-video workout still opens the full editor.
  - **▶ is always on a day card**; ⋯ still waits for hover (on touch only ▶ shows).
  - **The goal moved into the day's header**: clicking the date opens a small panel (goal, Mobility / Balance /
    Heat, Save, Clear). A set goal still shows under the date. No "+ Add a goal" line in the columns.
  - **Past days offer no + Add workout** (dragging onto them still works).
  - **+ Add workout = pick mode:** rows show only their ticks (no Schedule, no ×); a playlist has one tick that picks
    all its videos in order, then **Add to <day>**.
  - **Same videos, same order = the same workout.** Scheduling a playlist on Saturday and again on Sunday is one
    workout on two days, not "Morning Yoga 2". A workout that is exactly a playlist (name and order) is not listed
    again under Workouts: after one import and one Schedule, the user sees one Library entry and one day card.
  - **Popup:** after Schedule, "Open My Week" reads **View My Week** and opens that day with the new card ringed.
  - Not done here: Browse my playlists (needs Google sign-in and the `identity` permission) and one video a day
    across a long playlist (a new feature).

- 2026-12-04 (My Week round 2, `docs/design/my-week-round-2.md`): **who am I adding to, where did it go, where do I
  start.** From Rachel's review of PR #130 and six reference images:
  - **+ Add workout = one "Add to <day>" pane:** title, Cancel, **From Library** / **Paste a YouTube link**, rows
    with only a check circle (a playlist or a workout can be picked whole), one full-width **Add to <day>**. The
    Library's header, Import, tabs and hint step aside meanwhile. Afterwards the pane is the Library again. A pasted
    link is saved to the Library and ticked (the button beside it says "Find", not "Add").
  - **Just scheduled vs Today:** the dot by the weekday is Today only. A new, moved or re-found card gets the ring
    and an outlined **"✓ Scheduled"** chip right above it (full sentence for screen readers), fading after ~5 s. No
    ×, because it would read as "remove". No toast while the calendar shows (it remains when the calendar is
    folded and for Undo).
  - **Popup:** one line, "Scheduled for Sat, Dec 5 · View in My Week →". "Open My Week" stays a plain button.
  - **Library:** tabs All · Playlists · **Workouts** · My versions. Workouts are rows in the list (Delete workout
    moved into the workout's details). Ticks show only in **Select videos** mode or while adding to a day.
  - **Look:** Calendar | Library styled as one control (each pink while open). The weekday is bold with the date
    quiet below. Cards have ▶ at the top right in a fixed 28 px spot, and the cover hides in columns under 150 px
    (container query). The goal is a pale pink pill with text in the text colour. + Add workout shows on hover or
    focus of a future day (always on touch). Create workout has ← Back, the title, Workout name, "2 videos · 22:11",
    numbered rows and a full-width Save workout.
  - **Corrected from the references:** the single-choice check (several allowed), the pink main button (the
    primary stays near-black), pink-on-pink text, the × on the chip, and the search box (left out).
  - **After Rachel's first look at round 2 (2026-12-04):**
    - **The Calendar / Library buttons always show their view** (`showPane`). A hidden pane opens. A shown pane with
      the other beside it takes the page alone. A pane already alone stays. Toggling had hidden the pane she
      clicked, so "Library" brought up the Calendar.
    - **Compact day cards like a Notion calendar:** a 40 px square cover, a two-line title, the length and a 24 px
      ▶. No coloured bar. The cover hides in columns under 190 px. On a wide window the cards had grown into large
      thumbnails.
    - **The goal is pinned in the day header**, under the date ("◎ Mobility"). Every header keeps room for it, so
      the headers stay one straight row. The inline goal editor went (the header's panel edits it).
    - **The "✓ Scheduled" chip is removed once faded:** a see-through chip had left a gap above the card.
    - **The Library alone on the page** is 880 px wide and centred, with content-width tabs, a line between rows,
      152 px covers and no blue ring on a clicked tab.
    - **Header layout from Rachel's reference (tokens stay ours):** the name, then **My Week | Library** as the
      page's two views (tabs by the name; the active one is pale pink, not the reference's strong pink). Settings
      (and Home) sit at the far right, with a line under the header. The week row below has ‹ range › on the left and
      **Open Library / Close Library** on the right, for the panel beside the calendar. The right pane shows either
      the Library or a card's details. Chose tabs at the front over buttons at the right: they are page navigation,
      read first, as in Notion.
    - **Details like the reference:** × at the top right, a big cover (YouTube's larger still), the title,
      "channel · 21:41" (a workout: "2 videos · 22:11 · on Fri"), a full-width **Start on YouTube**. One video:
      **Customize moves** under it, nothing else (the moves list and the ads line went). A workout: its order list,
      + Add a video, Delete workout. The open card is pale pink.
    - **Cards keep the video cover** (Rachel: covers are what make it intuitive), workouts included (their first
      video's cover). In a narrow column the cover moves above the title instead of hiding. The text is one line:
      "22 min · 2 videos · My version". + Add workout is a plain line, not a dashed box.
    - **My Week | Library are two switches again (Rachel preferred it):** each is pale pink while its view shows.
      Both on means the two views side by side, with the divider to drag. A view that is on turns off while the other
      is on too, and the only view on stays on (`dualToggle`), so a click never swaps it for the other one. The extra
      "Open Library" button went. Below 1200 px the one clicked shows alone.

## 2026-12-04: My Week divider: seven days always whole, a quiet grey line, smooth drag
- Rachel: the divider was not smooth, and widening the Library cut a card in half and hid the weekend. (A first try
  let the calendar shrink to 260 px; that is what cut the cards, so it was undone the same day.)
- The calendar beside the Library is never narrower than seven 96 px days; the divider stops there. For more
  Library room, drag to the left edge to fold the calendar (the full-page Library), as before.
- Below 1060 px wide the two show one at a time (My Week / Library switches); a Mac window on half the screen is
  there.
- The divider is a thin grey line with the six-dot grip; near it both darken (text-muted, not the blue that read as a
  scrollbar), and the grab area is 24 px wide.
- Drag: the row is measured once on press; the width is written at most once per frame and nothing is read back;
  nothing animates during the drag. The split is remembered as a share of the row, not in px.

## 2026-12-04: "View in My Week" shows the card and its Library row
- Wide window: Calendar and Library both open, even one folded before. The calendar goes to the week, the exact new
  occurrence (by id) is ringed; the Library switches to All, opens the video's playlist if it is in one, scrolls to the
  video's one row (by video id, or the workout / playlist it is listed as) and lights it more lightly (surface grey).
- Narrow window: the calendar first; switching to Library shows that row, lit.
- Checked: a video scheduled Friday, then Sunday, from the card: the link rings the Sunday card and lights the one
  Library row.

## 2026-12-04: Calendar cards always keep their cover; a pill handle on the divider
- A day narrower than 150 px used to hide the cover (an empty gap stayed above the title). Covers now show in every
  day width; the narrowest days (96 px) show a 40 px cover.
- The divider's handle is a small white pill (card border, soft shadow) on the hairline: it grows on hover and
  stretches and darkens while held. Plain CSS transitions with the page's easing; GSAP or Lenis were not added
  (Lenis smooths page scrolling, GSAP drives animation timelines; neither changes how a divider feels here, and both
  add weight to the page).
- 2026-12-04 (card, Rachel's reference: a clean follow-along card, editing behind "Edit moves"): **the card reads
  first and edits on purpose.** Same functions, new look:
  - **The header** shows the video's title in bold (two lines at most) with "Creator · 12 min" under it (it showed
    the creator only). `videoTitle` was added to the card's view (`src/shared/types.ts`).
  - **On a day**, the week row is one grey bar: "Scheduled for today" (a click still opens the day picker to
    schedule another day) … "My Week ↗". Before a day is set it is unchanged (Schedule this week, View My Week →).
  - **The move list reads clean:** name, time, and the speed only where it was changed. No handles or buttons, and
    skipped moves are left out (as they are when it plays). The current move is pale pink. A click still plays a
    move, and a press no longer drags while reading. "Moves ▾" (a word, not the list icon) shows and hides it.
  - **"Edit moves" / "Done"** above the list switch to the editing controls. Editing makes each control say what it
    does: "Speed" over the speed column and "1× ▾" on every row (it read as a plain number), a copy icon
    ("Duplicate move") instead of +, and the word "Skip" ("Skip move") instead of −. Restore and Reset to original
    are unchanged. The tip line, now shown only while editing, says "Drag the handles to reorder moves. Use the
    copy icon to repeat a move.", under a new storage key so it shows once more where the old tip was seen.
  - **Not copied from the reference:** "FitQ" beside the switch (the 360 px card has no room next to the title)
    and a "My version ▾" dropdown (there is no menu behind it; the My version badge and "Use original this time"
    stay as they were).
  - **Skip intro and talk, one click away again (Rachel: "the talk feature looks gone").** The switch lived only in
    ⋯, and the new reading list hid skipped rows, so once talk was skipped it simply vanished. Now a
    **"Skip intro & talk"** pill sits on the list's head whenever the video has an intro, talk or outro. It reads
    "✓ Intro & talk skipped" while on, and it is the same setting as the ⋯ switch (they move together). Skipped rows
    stay in the reading list, faded and struck through, with their Intro / Talk / Outro tag.
  - **What stays in settings, and how it shows (Rachel agreed):** only what depends on this video is on the card
    (Skip intro & talk). Personal habits set once (Mirror, Chime, Wait for me, Music) stay in settings, but an option
    that is on now shows. A **"Mirrored"** tag sits under the title while Mirror is on (a click turns it off), and
    **"Up next: Neck rolls · waits for you"** shows while Wait for me is on. The settings button is a **gear** instead
    of "⋯", which did not read as settings.
  - **Folding only on purpose:** a click anywhere on the header used to fold the whole card, so clicking the title
    or cover collapsed everything below it (Rachel: "it shrinks everything"). Now the header only drags (and opens a
    folded card). A small **fold arrow** beside the gear folds it. The automatic fold over the video and the
    fullscreen chip are unchanged.
  - **The palette stays the tokens' calm one (Rachel, after trying a stronger pink):** pale pink only as a
    background (the current move, the Mirrored tag, Skip intro & talk when on), the bright pink→purple→blue gradient
    on the timeline's played part with the blue playhead, and a near-black switch, buttons and links. A strong pink on
    the switch, playhead and links was tried and taken back. The cover shrank to 88 px so the title keeps its room
    beside the fold arrow and the gear.
  - **The move list is always on the card** once there are moves (Rachel: a list folded behind "Moves ▾" is no
    use). The show/hide button is gone and the list's remembered open/closed choice is no longer used.
  - **Edit moves laid out as Rachel's second reference (same tokens):** the head reads **"Edit moves"** (a title) …
    "Done". Each row is handle, name, time and **⋯**. The ⋯ opens a strip under that row: "Speed 1× ▾",
    "Duplicate" (copy icon) and "Skip". A skipped row shows "Restore" at once. A changed speed shows as a tag on the
    row. Under the list: **Save as preference** (Update preference once one is saved), with "Use these edits next
    time you play this video.", or "✓ Saved as your preference". Reset to original stays under it. While editing,
    the "Set preference" link above the list is hidden (one place for it), and so is the Skip intro & talk pill (Skip
    is in each row's ⋯). Rows read as plain lines in both modes, the current move pale pink. The inline "Speed"
    column heading went with the inline chips.
  - **FitQ is opened from the toolbar icon only (Rachel, 2026-12-04).** Before, some videos showed a switch in the
    player's corner and some did not, which was a rule users had to learn, and clicking the icon showed a popup while
    the card appeared elsewhere. Now:
    - **Off:** nothing on the video at all (the corner switch is gone).
    - **On a video, the toolbar icon** switches FitQ on and opens the card beside the video, or unfolds it when it
      is folded, and the popup closes itself (`{ open: true }` on `POPUP_MESSAGE`).
    - **Off a video,** the popup shows Find a follow-along video and Open My Week, as before.
    - **Fullscreen while on:** the corner chip names the move and its time left ("Neck rolls · 0:21") and stays
      while YouTube hides its controls. It is no longer a "Show moves" button.
    - **Fullscreen while off:** nothing changes. Leave fullscreen and click the icon.
    - The popup's Schedule / Save to Library / switch on a video are no longer reached (the card has all of them).
      **Settings** (the Gemini key) moved into the card's gear (`SETTINGS_MESSAGE` to the service worker, in
      `src/shared/ids.ts`), and the no-captions line now points there.

## 2026-12-04: Edit row speed menu closes on a quick value; Skip is quieter than Duplicate
- Rachel kept landing on Skip after changing a speed: the menu stayed open, and Skip was bold black next to Duplicate.
- A quick value (0.75× / 1× / 1.25×) now closes the speed menu. The slider ("Custom") keeps it open while you adjust.
- Under an open row: a "1× ⌄" pill, Duplicate (icon), Skip (muted grey), all on one line. The open row is pale pink.
- The menu opens under its pill, left-aligned and kept inside the card (it used to run off the card's left edge).
- "Done" reads "Done editing". Save as preference and Reset to original share one line; the explanation moved to the
  button's tooltip. Don't bring back the bold Skip at the far right.

## 2026-12-04: Fullscreen shows nothing of FitQ unless it has something to say
- Rachel: no FitQ icon sitting on the picture while following along. Most HIIT videos show their own timer.
- While a move plays in fullscreen: nothing. The chip never carries the on/off switch.
- When FitQ pauses for you ("Wait for me"): one line, "Paused · Next: Neck rolls"; a click on it goes on.
- A rest between My Week videos shows its time.
- "Time left in fullscreen" (gear, off by default) brings back "Neck rolls · 0:45" for videos without a timer.
  Don't make it on by default.

## 2026-12-04: activeTab, so the popup can say "Refresh page" on a video that has no FitQ yet
- A YouTube tab opened before FitQ was installed or reloaded has no content script, so the popup said "Find a workout"
  on a video (Rachel hit this). activeTab (no install warning, only on an icon click, only that tab) lets the popup read
  the tab's address: a YouTube watch or Shorts page that does not answer gets "Refresh this page to start FitQ." and a
  Refresh page button (tabs.reload). Rachel approved the permission on 2026-12-04.
- Later the same day: "Time left in fullscreen" is a frosted bar copied from Rachel's reference (a ring timer was tried
  and dropped: she had not asked for a new design). It is built from the card's own pieces and tokens: grip dots, the
  move's name, the countdown digits with "left", the timeline's played bar. Only the glass (the card's white,
  see-through, blurred behind) is new. Drag it anywhere in the player; drag its bottom-right corner to resize; a click
  opens the card. Position and size last while the page is open.
- Standing rule from Rachel: adding a function never changes colours, tokens, fonts or corners unless she asks.

## 2026-12-04: Edit mode never skips Intro by itself; Intro written once; Done editing is a button
- Checked on Rachel's video (MWBaMd-qNN8) and a MadFit video in a clean profile (no saved version, Skip intro and talk
  off): Intro is not skipped after the cut, nor after Edit moves. It is skipped only by Skip, by Skip intro and talk
  (remembered for every video once turned on), or by a saved version that skipped it.
- A tag that only repeats the move's name is not shown ("Intro" was "Intro  Intro").
- "Done editing" is a small outlined button; "Save as preference" uses the grey secondary style (Repeat move's), so
  Start is the one black button.

## 2026-12-04: Hide the card without switching FitQ off; the timer never opens the card
- The card has a × (far right of the header): it hides the card; FitQ keeps running (pauses, cues, edits, progress).
- The toolbar icon on a video that is on toggles the card: shown → hidden, hidden → shown (open). In fullscreen it
  opens or puts away the card over the picture.
- Fullscreen always starts with the card put away. Only the timer (if on) and "Paused · Next" show. Leaving fullscreen
  brings back the card as it was; a card hidden with × stays hidden.
- The fullscreen timer cannot be clicked open; it only drags and resizes. Its × closes the timer until that
  fullscreen ends.

## 2026-12-04: Saving the whole video is not in edit mode any more
- Rachel: "Save as preference" under the edit list read as "save this row" right after changing a speed.
- An edit takes effect at once and shows on its row (1.25×, a copy, a skip). Under the list while editing: only
  Reset to original. Done editing ends the editing.
- On the card after editing, a light grey box: "Use these edits next time you play this video?" with
  "Save for next time" (nothing saved yet) or "Update saved version" (a version is saved). After saving: the small
  "My version" badge.

## 2026-12-04: Fullscreen timer, round 2
- Rachel: too small, the name's type looked off, the glass weak, the drag not smooth, and no sign it drags.
- Starts at 1.4× (cardSettings.timerScaleStart); the name uses the card's move-name weight (bold).
- Lighter glass: the card's white at 82%, blur 24px, a bright top edge, a deeper shadow.
- Drag: only a transform changes while the pointer moves, once per frame; the place is written on drop. No library:
  drag libraries (neodrag, interact.js) do the same thing, and the content script stays small.
- Hover shows it moves: the grip darkens, the shadow lifts, the resize corner's two lines appear (a bigger grab area).
- 2026-12-05 (visual pass, Rachel: "clean and premium, Lovable meets Notion; keep what is good"): three new tokens
  (`--op-page` warm off-white page, `--op-line-strong` field borders, `--op-shadow-card` one soft resting shadow).
  Containers lose their black outlines for a hairline plus that shadow (home cards, settings sections as white cards,
  My Week's details panel); section labels on home are sentence case, not capitals; the settings' quiet button is
  white like every other secondary button. Kept as they were: colours, the pink and the timeline gradient, Geist,
  radii, the card on YouTube, the popup, My Week's grid. Only token values and small CSS, so it merges cleanly with
  the open My Week, card and phone PRs.
- 2026-12-05 (Add to Google Calendar, one place, Rachel): "Add to Google Calendar" lives in exactly one place: a
  workout's details, under "Scheduled", one row per coming day ("Sat, Dec 5 · 07:30" + the button; at most
  `maxScheduledRows` rows, "+ N more later"). The day the details were opened from is marked. It is gone from the
  calendar card's ⋯ menu, and nothing else (scheduling toast, YouTube card, popup) offers it. Why: Rachel found the old
  entry (⋯ on hover only, never on touch) hard to find and wants one clear entry, never several. Hierarchy: the workout
  (details) owns its days; a Google Calendar event is one of those days. A day with no time asks in the row (a time,
  saved as that day's start time, or All day). Replaces the ⋯ menu item of #82.
- 2026-12-05 (Google Calendar event text): title "<workout> · FitQ" (a long name is cut before the suffix); details
  start with "▶ Start on your laptop (Chrome with FitQ):" and the session link, then "3 videos · 42 min" (plus
  "your saved versions" when every video has one) and the videos in order with their lengths. The per-video YouTube
  links are gone: they played the whole video, not the user's version, and made the event long. Plain text, not HTML,
  so calendars that sync Google events (iPhone Calendar) show it cleanly (unverified). When phone playback exists, a
  "Play on your phone" line goes first (docs/design/phone-playback-flow.md).
- 2026-12-05 (eval fixes, docs/evals/2026-12-05-calendar-phone.md): still one Google Calendar entry. Signposts only:
  the schedule toast adds "Open it to add it to Google Calendar."; the card ⋯ menu ends with a muted, non-clickable
  line "Google Calendar: click the card, then Scheduled". A workout with no coming day says so in place of Scheduled;
  an empty workout lists its days without Add; a second click on Add within 1.5 s is ignored; the day the details
  came from keeps its place in time order with "+ N more" where days were left out.

- 2026-12-04 (issue 132, Rachel via the coach session): **a phone play page, opened from a link.** Phones cannot run
  the extension, so `src/pages/play/` is a small web page that plays one video as my saved version through YouTube's
  embedded player (the IFrame Player API, wrapped in `src/lib/youtube-embed.ts`). No accounts, no database, no sync,
  no QR code. It is built on its own into `dist-web/play/` by `node scripts/build-web.mjs` (a new script; the
  extension's `scripts/build.mjs` and `package.json` are unchanged), so it can be hosted as a plain static site.
  - **The link format (1).** Everything is in the URL fragment, which browsers never send to a server:
    `<page>#p=1&v=<video id>&t=<title>&e=1&s=<seg>,<seg>,...`. `e=1` only when it plays differently from the
    original cut (the "My version" tag). A segment is `<start>-<end>[-<speed>]:<name>`, or `_<k>[-<speed>]` for a
    repeat of segment k; times are tenths of a second in base 36, speed hundredths in base 36 (left out at 1×).
    Text is encodeURIComponent with spaces as "+". Names are cut to 40 characters and the title to 80, ending in
    "…". A link with another `p` is refused with a note. Pure code and tests in `src/features/play/`.
  - **Why self-contained, not the share code.** The phone has no cut to match against, and the share code in
    `edit/share.ts` has no names. Cost: about 660 characters for 20 English moves, 1,220 for the bilingual tai chi
    test video. PR 2 must check this fits next to the rest of the calendar event's details (`maxDetails` 1500).
  - **Playing.** Start begins at the first kept move; each part plays at its speed (`setPlaybackRate`), the page
    checks the time 5 times a second and seeks at a part's end unless the next part starts there. Removed parts never
    play; YouTube's own bar still works, and the page follows to the part at that time (or the next kept one after a
    removed stretch). Playing with YouTube's own button instead of Start counts as Start.
  - **Checked headless only** (Chrome for Testing, muted, desktop browser identity; a fake Android identity made
    headless YouTube stop loading after a jump, which looks like YouTube treating headless Chrome as a bot, not the
    page): 0.85× is accepted by the embedded player (the video element reports 0.85), a jump to another part and a
    repeat both work, the Intro never plays. Not yet checked on a real iPhone or Android phone.
  - **Screen awake** uses the Wake Lock API, which browsers offer only on https; the Wi-Fi test link is http, so it
    is off there. Hosting on https turns it on.
  - **Redesign the same day (Rachel tested it on her phone: playback works, the page was too heavy).** The page is
    now three things on white, like a plain YouTube watch page: one line with the title (cut with "…") and the
    card's "My version" badge (not clickable); the video edge to edge at 16:9 with no frame; one line under it
    ("Wild Horse's Mane · 0:15 left", the name in Geist cut with "…", the time in IBM Plex Mono), the card's
    timeline (whole workout, a tick per move; ticks shorter and lighter and the playhead smaller than the card's,
    since it sits right under the text), and a quiet "Next · <name>". Ready adds the card's black button. In
    landscape the page makes the video fill the screen itself (CSS, not the Fullscreen API) and shows one frosted
    chip in the top-right corner (move · time left), copied from the card's fullscreen timer
    look (PR 131); YouTube's own fullscreen button stays as the video-only option, since iPhone's native fullscreen
    cannot show anything on top. Checked headless at 390×844, 375×667 and 844×390: no horizontal scroll, no text
    under 13 px, body text at least 5.3:1 (the chip 11.3:1 even over a black frame), names and titles stay on one
    line, spacing on the token scale.
  - **Liquid glass (2026-12-05, Rachel via the coach session).** The landscape chip is now a pill of glass: the
    video shows through blurred (22 px), more saturated (170%) and deepened (brightness 0.3), under a white sheen
    of 24% to 18%, with a 1 px rim that is bright on the top edge and fades toward the bottom, a soft lift, white
    text with a faint shadow, and the layout "name | 0:17 left" (the played bar is gone). The deepening is what
    keeps white text readable: a plain 18-28% white glass over a bright frame gave 2.7:1, so do not lighten it
    without measuring again. Measured on screenshots: 4.7:1 over pure white, 11.7:1 over pure black, 6.7:1 or
    more over real frames. Without backdrop blur the chip gets a darker see-through fill; with
    prefers-reduced-transparency it is solid. In portrait only the "My version" badge carries a hint of the glass
    (a pill, a light top edge, a soft fill). New shared token: `--op-radius-pill`.
  - **One start, and a "My version" sheet (2026-12-05, Rachel via the coach session).** The page showed three
    things that looked like "start": YouTube's red play button, "Watch on YouTube" and our button, and the first two
    lead into the original video. Before Start (and again after Done) the video's place now shows only its picture
    (i.ytimg.com, the large one with the small one as fallback), with "About 13 min · 22 moves" and one "Start
    workout" button under it; tapping the picture starts too. The player still loads underneath at page load,
    hidden and not tappable: on iPhone only a tap can start a video with sound, and Start calls the already-loaded
    player inside that tap. Loading the player only after the tap would play outside the tap, so do not change it
    without testing on an iPhone. It also shows "can't play here" before anyone taps. Playing shows the card's row:
    the move on the left, "0:15 left" in mono on the right, and a thin line for how much of this move has played
    (the workout timeline, its ticks and the "Next" line are gone). "My version ▾" opens a bottom sheet: "Changes to
    this video" (skipped moves, other speeds, repeats, a changed order) and a folded "View move order". The link
    could not say which moves were skipped, so it gained an optional `x=` list of their names: an older page ignores
    it, a link without it reads as "nothing skipped", and it is left out when the link would pass 1,500 characters
    (the 20-move tai chi test link with one skipped move stays under 1,300).
  - **The landscape timer becomes a small float, off until asked for (2026-12-05, Rachel via the coach session).**
    The chip hugs its content: a grip, the move's short name in small text, a divider, and the time in large mono
    digits without "left", so the time reads first. It is never wider than 40% of the screen. Short names come from
    `shortName` (features/play/names.ts), which drops brackets, the Chinese half of a bilingual name and "on both
    sides". The link has no real short names, so "Part the Wild Horse's Mane" stays as it is; a true short name
    would need a new link field filled in by the extension. Drag it anywhere inside the safe area, by touch or
    mouse; the spot is remembered as a share of the free room, so turning the phone keeps it in the same corner. A
    tap on the chip does nothing and never reaches the video. The timer is off at first (Rachel's call). A glass
    "Show timer" / "Hide timer" pill on the left edge at mid-height turns it on. That spot is free of YouTube's
    title, buttons and bar. The pill shows on turning the phone, when the video plays or pauses, and when YouTube's
    frame takes focus. The page cannot see taps inside YouTube's frame, so frame focus is the only sign of a tap.
    It fades after 4 s. The page now keeps two small things in localStorage (`unrush.play.timer`,
    `unrush.play.chip`), and forgets them quietly if storage is blocked. Portrait is unchanged.
    Follow-up the same day: the short name now cuts to the recognisable core in 2 to 4 words. It drops a leading
    "<verb> the" ("Wild Horse's Mane", "Bird's Tail"); for a name still over 4 words it keeps the last of a comma
    list ("Parry and Punch"), drops a leading "<verb> and" ("Kick with Left Heel"), a trailing "with / at / on …"
    ("Strike Opponent's Ears") or a trailing "and …" ("Brush Knee"). It is tested on all 23 tai chi chapter names
    and 11 yoga names, and they stay distinct. The pill now wears the chip's dark glass and, once faded, is fully
    hidden (visibility: hidden) and not tappable.
  - **Deployed to Vercel by hand (2026-12-05, Rachel's go-ahead: "直接就 deploy 吧", confirmed in the play-page
    session).** The phone play page is its own static Vercel project, `unrush-play`, on Rachel's account, at
    https://unrush-play.vercel.app (`/play/#…` is the page; `/t/` redirects to the tai chi test link with its
    #fragment; `/` forwards to `/play/` keeping any #fragment). There is no Git integration yet, so merges to main
    deploy nothing; it is deployed by hand from this branch until PR 133 merges. It has no keys or env vars and
    needs none. How: `node scripts/build-web.mjs`, copy `dist-web/play` into a folder named `unrush-play`, add the
    two small redirect pages (`index.html`, `t/index.html`), then run `vercel deploy --prod --yes` in that folder. A
    production deploy keeps the URL stable for the calendar links. No custom domain.
  - **Fixes from Rachel's iPhone test (2026-12-05).**
    - **Seek sync bug:** the page checked the video's time only while it was playing, so a scrub with YouTube's own
      bar while paused (her case: 8:52, "Strum the lute") left the row on the old move. It now follows the time
      while playing, paused or loading. A time inside a kept move switches to it, and a time in a removed part jumps
      to the next kept move, the current one included: before, from the first move a scrub into the removed Intro
      skipped to the second move. The countdown stands still while paused.
    - **Landscape timer on by default:** taps inside YouTube's frame never reach the page, so a "Show timer" pill
      could not be relied on, and it is gone. A tap on the chip folds it into a 40 px glass dot with a clock, and a
      tap on the dot opens it again. The fold is remembered (`unrush.play.timer` = "dot"; anything else shows the
      chip), and both stay draggable.
    - **Labels and short title:** the row has small "Current move" / "Time left" labels over the name and a large
      mono time without "left". The top line shows `shortTitle`: it cuts at brackets and separators, drops CJK
      words and trailing descriptors, and keeps at most 5 words, so the tai chi video reads "24-forms Tai Chi
      Chuan". The full title heads the My version sheet.
    - **Segmented bar:** the bar under the row has one piece per move in my play order, as wide as its time, with
      small gaps. Done pieces are pink, the current one fills, the rest are grey. It is my version's progress;
      YouTube's red bar is the whole original video.
  - **Second iPhone test (2026-12-05): landscape, and the bar's colour.**
    - **Why there was no timer:** Rachel was using YouTube's own fullscreen button. On iPhone that opens iOS's own
      player, and nothing of the page can show on top of it. The embed now hides that button (`fs=0`). Turning the
      phone is the way into a full-screen video, and the page's own landscape view replaces YouTube's fullscreen.
      The trade-off: no YouTube fullscreen button, so do not bring it back without a way to show the timer.
    - **Turning the phone did not fill or centre the video on her iPhone.** The page now decides landscape itself
      (`data-landscape`): orientation media query or width > height, height up to 600 px. It checks on resize,
      orientationchange (again 300 ms later) and the visual viewport's resize, rather than one CSS media query. While
      playing sideways only the video shows, on black. The stage is fixed to the visible screen (100dvh, with svh /
      fill-available / vh fallbacks) with the notch and home-bar insets as padding. The 16:9 frame is as large as
      fits (width or height, whichever limits) and centred both ways. The page scrolls to the top on turning, and
      turning back returns the normal page at the same playback state.
    - **iPhone Chrome's bars:** dvh is the visible height, so the toolbars are left out rather than covered; if Chrome
      keeps its bottom bar in landscape, the video is a little smaller. No script tries to hide the bars.
    - **Bar colour:** the segmented bar is one gradient again (`--op-played`, as on the card's thin line). It is a
      single layer across the bar, cut at the edge of what has played and masked to the pieces, so the colour runs
      on from move to move instead of each piece being flat pink.

- 2026-12-05 (Rachel's spec via the calendar session, docs/design/phone-multi-video.md on PR 135's branch): **the phone
  play page plays a workout of several videos.**
  - **How it plays:** one player, one video at a time, each as its own My version. The same YouTube player switches
    videos (`loadVideoById`, inside the user's tap so iPhone allows it). A video's end never starts the next one by
    itself.
  - **Link:** format 2 (`p=2`): `n=` the workout's name, then each video's usual fields numbered (`v0 t0 e0 s0 x0`,
    `v1`…), and `o=` the titles that did not fit. A one-video link stays format 1 and still opens; a format-1 page
    refuses format 2 with "made by another version of FitQ". The link stays within 1,500 characters: whole videos
    are kept in order (dropping a video's skipped-moves list first), and the rest are named on Ready. The first video
    is always kept when it fits on its own. `workoutUrl(pageUrl, name, [{ videoId, title, moves, version }])` builds
    it for My Week's calendar events; one video gives the plain one-video link.
  - **Portrait:** Ready shows "3 videos ▾" and "25 min · Starts with Warm-up". While playing, the top right reads
    "2 of 3 ▾", and the video's own name and its My version pill sit under the picture. "2 of 3" opens a Videos sheet:
    ✓ done, "Playing", "5 min ›"; a tap plays that video. When a video ends, its picture stays, with "Warm-up · done",
    "Next: …", "Video 2 of 3 · 1 min" and "Play … →". The last one ends in "Workout done · N min" with the list.
  - **Landscape:** the existing timer chip. "2 of 3 · <video> ▾" shows top left for 4 s on turning the phone, on each
    video's start, on pause or play, and on a tap on the chip; taps on the picture go to YouTube's frame and never
    reach the page. It opens the same list as a text-only glass panel from the right. At a video's end, "Next video ·
    … →" shows at the bottom straight away. A chip tap still folds it into the dot, as Rachel liked; in a workout it
    also brings up "2 of 3".
  - **Landscape Ready / Done** (from the calendar session's persona walk): the picture and the words sit side by
    side, so Start is on screen without scrolling.
  - **No dead end mid-workout** (from the calendar session's walk, where YouTube's error 5 came up in 4 of 9 runs
    around a part jump). An error after playback started reloads the same video at the part it was in, at most
    twice; errors that mean it never can play here (2, 100, 101, 150, 153, or the API not loading) stay final. Loading
    for 8 s at the same spot without moving counts as stuck and reloads the same way: blocking YouTube's media host
    in a test left it buffering forever, even after the network came back, with no error at all. The can't-play
    screen names the video ("<video> can't play here."); in a workout "Play <next> →" is the main button and "Open
    in YouTube" the quiet one.

- 2026-12-05 (calendar → phone, mode H, after PRs 133 and 139 merged): a Google Calendar event now starts with
  "📱 Play on your phone (your saved version):" and the play page's link (`weekPageSettings.phonePlayUrl`,
  https://unrush-play.vercel.app/play/), built by My Week with the play feature's `workoutUrl`: every video of the
  workout that has a cut, in order, as the saved version (or the plain cut). A video never cut has no moves to play
  and is left out of the phone link (it still shows in the list below). The laptop line stays second. The details
  budget is now 3,000 characters so the phone link (fragment within 1,500) is never cut; a phone link over 2,000
  characters is left out rather than cut. Needs the deployed page to be the merged one: the build on Vercel before
  this refuses workout links (format 2).
- 2026-12-05 (merging PR 130 after 135 and 140, Rachel: "用最新版的合并"): on conflicts the newer design wins, and
  both features are kept. A card opens its details through 130's `openCard` and marks its day for Scheduled. A
  workout's details keep 130's Delete foot plus Scheduled. **One-video details (130's video panel) now show
  Scheduled too:** without it a one-video workout had no way to Google Calendar. 130's "✓ Scheduled" chip replaces
  the schedule toast while the calendar shows, so the toast's "Open it to add it to Google Calendar" hint shows only
  with the calendar folded (walker C07 step 1 now fails by design, like C01). Also fixed a crash in 130: `locate` was
  declared below the first render that reads it, so My Week with any scheduled workout drew an empty board.
- 2026-12-05 (name): The product is now **FitQ**, tagline "Make any workout video yours." (Rachel). Every name a person
  sees says FitQ (manifest, popup, card, home, My Week, calendar titles, store docs, demo, README). Kept on purpose,
  because changing them would lose saved data or break links already made: the storage keys (`unrush.week`,
  `unrush.libraryWidth`, `unrush.libraryOpen`, `unrush.calendarOpen`, `unrush.play.*`, `ownPace.*`), the link
  markers after `#` (`#unrush=`, `#unrush-class=`, `#unrush-setup`), the panel host id `own-pace-panel`, and the
  phone page address `unrush-play.vercel.app` (a live Vercel project; renaming it is Rachel's call). Nobody sees these.
- 2026-12-05 (fullscreen timer, Rachel: "拖动特别不丝滑", "它只能变长，而不能整体放大"): **Drag:** a press on the timer
  never means anything but a drag, so it follows from the first pixel; the old 5 px dead zone (kept from the card's
  header, where a short press is a click) made it sit still and then jump. While held it moves by `transform:
  translate3d` once per frame with the pointer captured, nothing on it animates, the periodic re-measure of YouTube's
  buttons waits, and its pointer moves stop at the timer (they used to reach YouTube's player on every move). The
  place is written once, on release. **Resize:** still one `zoom` factor for the whole timer (text stays sharp,
  everything grows together); what changed is how the corner reads the pointer: the axis moved most, relative to the
  timer's width or height, decides (`scaleFromCorner` in `panel/view.ts`). Before, only sideways moves counted, so on a
  timer about 5 times wider than tall a downward pull did nothing and a diagonal one left the corner behind the
  pointer: it looked like it only got longer. It can now grow to the player's size wherever it stands (at the right
  or bottom edge it moves in instead of stopping). Size and place still last as long as the page is open, as before.
  Measured headless by `scripts/evals/timer-drag.mjs` (docs/evals/timer-drag-before.json / -after.json); the feel
  in real Chrome is unverified.
- 2026-12-05 (icon, Rachel): New Chrome icon: a rounded heart that is also a play button, filled with the timeline
  gradient from `src/shared/tokens.css` (`--op-played`: pink, violet, blue; no new tokens). The one source is
  `assets-src/icon/fitq-icon.svg`; `scripts/make-icons.mjs` now reads that SVG and draws `public/icons/icon-{16,32,48,128}.png`
  (manifest, home and My Week favicons, and the phone page's copies via `scripts/build-web.mjs` all use them). The
  script fails if a colour in the SVG is not in tokens.css, or if the shape does not span the full canvas height
  (edge to edge, no transparent margin, so no pale rim). The SVG keeps hex colours because a standalone SVG cannot
  read CSS variables; it lives in `assets-src/`, outside the folders the token test scans. Replaces the switch-logo
  line above. Chrome's store guide suggests 16 px of padding around a 96 px drawing in the 128 px icon; Rachel's
  edge-to-edge rule wins here, revisit only if the store listing looks cramped.
- 2026-12-05 (brand mark, Rachel): Saved a second mark, `docs/brand/fitq-mark.svg` (near-black rounded square, a
  white pill and a gradient pill; `--op-text`, `--op-bg`, `--op-played`), not used anywhere yet. The difference:
  the Chrome icon is what Chrome itself shows (the toolbar, chrome://extensions, the Web Store listing's icon), so it
  must read at 16 px and look like the product. The brand mark is for places FitQ presents itself as a company or
  app: a future website or landing page, the Web Store's promo tiles, social media avatars, or a future phone app
  icon. Side-by-side pictures: `docs/brand/icon-compare.png`, `docs/brand/mark-compare.png`.
- 2026-12-05: My Week's chosen day is a pink column, not a blue box (Rachel's reference). The day being added to
  ("Add to Saturday", `.wk-col.is-adding`) and the day under the Reschedule picker's focus or pointer
  (`.wk-col.is-chosen`, kept in sync with the picker's `.mw-menu-day.is-chosen`) get `--op-current` as fill, a 2 px
  `--op-current-icon` bar along the top, and the weekday in bold; the today dot is unchanged. Keyboard focus on the
  day picker, menu items, day headers and "+ Add workout" is a pink `--op-current-icon` ring, not the blue
  `--op-playhead` one (kept visible for accessibility, never removed). The generic `#my-week button:focus-visible`
  rule is still blue for other buttons. The FitQ icon (`icons/icon-48.png`, shown at 22 px) sits left of the wordmark
  on My Week and on Home.
- 2026-12-05 (Library redesign, Rachel's mockup `docs/evals/2026-12-05-library-redesign/mockup.webp`): the full-page
  Library (`#my-week.calendar-closed`) reads like a list: a 32 px "Library" title, underlined tabs over a hairline,
  thin row dividers, a 120 px cover, the title with "length · channel" under it, and Schedule as a calendar icon plus
  the word with no border. Import from YouTube stays the only dark button; a light-grey `Create workout`
  (`.mw-quiet`) sits beside it, shown only when the Library holds 2 or more videos. It opens the same select mode as
  "Select videos" did and Continue opens the existing Create workout preview (name, order, Save, Schedule workout).
  On the full page the "Select videos" checkbox and the "…or drag it there" hint are gone (the drag hint and the
  row's "Drag onto a day" tooltip only show while the calendar is on screen). Every row keeps a 44 px leading column
  in both modes so nothing moves; a chosen row stays white and its tick becomes a pale-pink play-order number from
  the first pick. In select mode the title and tabs stay in place (tabs rest, inert), Cancel takes the buttons' place,
  and the bar says "N videos selected · Continue". All of it is scoped to `.calendar-closed`: the panel beside the
  calendar keeps "Select videos", its hint and its look. Kept from FitQ over the mockup: the count after "Library",
  the channel under the title, lengths as 30:00 not "30 min", the × to remove (now shown on hover), and the existing
  Playlists, Workouts and My versions rows. Checks: `scripts/evals/walk-library.mjs` (26 checks).
- 2026-12-05 (cut server, Rachel): **Nobody needs their own Gemini key.** A small server, `server/` (Vercel project
  `fitq-server`, https://fitq-server.vercel.app/api/piece), takes the same Gemini request the extension built before
  and sends it to Google with Rachel's key, kept only in Vercel's settings (`GEMINI_API_KEY`). Why: asking testers to
  get a Google key and paste it in would lose most of them before they saw a cut (Rachel). Replaces "No Vercel" and
  "no server" (2026-12-02, 2026-12-03 Gemini cut) for this one job; the extension itself still has no Vercel site.
  - It is a narrow proxy, not a general Gemini: one public YouTube piece plus one short text, flash or flash-lite
    models only, the body rebuilt from checked fields (`server/core.ts`, `checkBody`). Anything else is a 400.
  - Each answered piece is kept in Upstash Redis for 180 days by model, prompt hash, video and piece (the title text
    is left out of the key, so a translated title still finds it). A video is paid for once for everyone.
  - Caps count only uncached pieces, per UTC day: 40 per install, 120 per address, 500 in total (about $3.30 a day at
    most). Past any cap the server says 429 and the card says today's limit is used up. Change with
    `FITQ_INSTALL_DAILY`, `FITQ_IP_DAILY`, `FITQ_ALL_DAILY` in Vercel. The install id is a random UUID kept in
    `chrome.storage.local` (`ownPace.installId`), used only for the cap.
  - Google's errors go out as status only; a refused server key goes out as 502, so the card never blames the user.
  - CORS allows only https://www.youtube.com and chrome-extension:// pages, with exactly `content-type` and
    `x-fitq-install`. No new extension permission.
  - The thumbnails fallback needs the user's own key (the server refuses images). A saved Gemini key still goes
    straight to Google, for anyone past the cap.
  - Without `GEMINI_API_KEY` or the store the server says 503 and the card falls back to the quick cut, as before.
  - The card's limit line no longer mentions Google AI Studio billing: "Today's limit for cutting new videos is used
    up. Try again tomorrow; videos already cut still work."
- 2026-12-05 (name, Rachel): The product is now **FlowQ** (was FitQ, same day). Every name a person sees says FlowQ:
  manifest, popup, card, home, My Week, options page, privacy policy, store docs, promo tile, README. Code names
  follow (`src/lib/flowq-server.ts`, `FLOWQ_SERVER_URL`, `FLOWQ_*_DAILY`, `x-flowq-install`, `flowq.debug`,
  `assets-src/icon/flowq-icon.svg`, `docs/brand/flowq-mark.svg`). The Vercel project is renamed `flowq-server` and
  answers at https://flowq-server.vercel.app (the extension and the privacy policy use it).
  Kept on purpose: https://fitq-server.vercel.app keeps working (same project) and the server still accepts the old
  `x-fitq-install` header, so a build made before the rename keeps working; the Redis keys stay `fitq:…`, so the
  pieces already cut and today's counts are kept; the storage keys and link markers listed in the FitQ entry above;
  dated records (`docs/evals`, `docs/qa`, `docs/experiments`, `scripts/experiments`, earlier entries in this file)
  keep the name they had; the demo videos `docs/demo/fitq-demo*.mp4` show the old name and need re-recording
  before use. The store screenshots show no name and stay. "FlowQ" has not been trademark-checked.
- 2026-12-05 (name check, Rachel): FlowQ stays; Rachel chose it over going back to FitQ. Quick web search, not a
  legal check: "FitQ" is taken in the same field (FitQ, an Estonian home-workout platform; Fit-Q, an AI fitness
  app), while "FlowQ" is used only outside fitness (Talentica's FlowQ, a Turkish HR and psychometric iPhone app,
  plus its recruiting Chrome extension "Flowq Talent Pick", about 825 users). The one US "FLOWQ" registration
  (77870658, ultrasonic pipe sensors, ClampOn) was cancelled in 2019; no live US mark found (via Justia and
  Markinton, not the USPTO itself). Turkey and EU marks not checked. Before going Public or spending money on
  promotion, search the USPTO directly (https://tmsearch.uspto.gov/). Fine for an Unlisted test now.
- 2026-12-05 (short description, Rachel): The manifest `description` (also the store summary) is now "Customize your
  YouTube workouts. Skip, repeat, reorder, or slow down moves. Save your version for next time." (108 characters;
  "slow down" is the per-move speed, 0.5x to 1.5x). Replaces "Cuts YouTube follow-along workout videos into moves...".
- 2026-12-05 (short description, second pass, Rachel): Replaced the same day with "Splits YouTube workouts into
  individual moves you can edit and save as your own version." (88 characters). Supersedes the entry above.
- 2026-12-05 (springy drag, Rachel): The Edit moves drag is the product's key experience and should feel cute,
  elastic, jelly-like and very smooth. The card's edit list now runs on springs (`src/features/panel/spring.ts`,
  values in `editMotion`): the lifted row squashes and grows to 1.04, tilts with the pointer's speed (at most 3°),
  rows spring aside with a slight overshoot, and the drop lands with a small bounce; Edit moves on/off, Duplicate and
  Skip use the same spring. This replaces the calmer 2026-12-03 drag (no tilt, "1.5° looked jittery"): the tilt is
  now driven by speed and smoothed, so it is 0 when the row is held still. Don't revert to the static tilt. My Week's
  drags keep the old `editCardSettings.drag` timings. Also: where a dragged row lands is decided by its leading edge,
  not its middle (a row dragged to the very top used to land 2nd).
- 2026-12-05 (card settings view, Rachel): The gear on the watch-page card now turns the whole card into
  **Playback settings** instead of opening the switches inline above the moves. Back (top left) returns to the
  workout, × (top right) hides the card; both stay put while only the list scrolls. On opening, the card keeps the
  height it had (never under `cardSettings.settingsMinHeightPx`, 380 px; the window still caps it), so it does not
  jump; before, it grew by about 240 px and in a short window the switches were cut off with no way to scroll.
  The scrollbar is thin, shows only when the list overflows, and sits in a gutter just inside the card's edge.
  Groups: Pause after each move, Mirror video; then **Cues**: On-screen timer, Chime. Skip the talking is NOT in the view:
  the pill on the move list is the same setting, and it is the one entry kept (it depends on the video, the rule
  Rachel agreed earlier: only video-specific things on the card, personal habits in settings). "All settings" at the
  bottom opens the options page; multi-step choices (a custom chime, default playback choices) go there later,
  everyday switches stay on the card. "Open My Week" left the settings (My Week → under Schedule does that).
  Wording (Rachel's final, all in `src/features/panel/content.ts`): Schedule this week → **Add to my week** ("Schedule"
  read too close to the My Week page); Save to Library → **Save for later**; View My Week → **My Week →**; switches
  **Pause after each move** and **Mirror video** (no hint: an empty hint draws no line), **On-screen timer** ("Which
  move you're on and how much time is left, even in fullscreen"), **Chime** ("A soft ding before the next move"); the
  list pill **Skip the talking** / "✓ Talking skipped"; **All settings**. Rows share a 48 px minimum height so rows
  with and without a hint sit evenly. The toolbar popup still
  says "Save to Library" (not changed here). Not yet tried in real Chrome.
  Same PR, the crammed now-playing block (Rachel: "都已经挤在一起了"): when the card hit the window's height,
  `.stage` (which has a min-height) shrank and "Up next" spilled onto the timeline. Now only the move list gives
  way when the card is short (`.body > :not(.drawer) { flex-shrink: 0 }`), and "Up next" is its own line with
  8 px above it and 20 px before the timeline.
- 2026-12-06 (settings hints, Rachel: "什么叫 pause after each?"): the two switches without a hint now have one, like
  the Cues rows. **Pause after each move**: "The video stops when a move ends and waits until you press Next".
  **Mirror video**: "Flips the video left to right, so it moves like your mirror". Supersedes "no hint" above.
- 2026-12-05 (My Week is for planning, Rachel): a workout's details only plan. Removed: the big Start on YouTube
  button and its ad note (the title of a one-video workout opens it on YouTube), "Customize moves", each video's
  Moves button and "Edit moves on YouTube" (moves are edited on YouTube only). Each Scheduled day shows the day
  (click to move it) and the time, with **Set a time** as the most visible thing to click until one is set (inline
  time field, Save, No time). Below: two plain buttons, **Add to calendar** (Google's prefilled event for that day,
  with the phone link) and **Open on phone** (a small dialog with a QR code of the same phone link and Copy link;
  qrcode-generator via `src/lib/qr.ts`, so package.json changed). Times read 8:00 AM. This branch starts from main:
  the calendar-sync work in PR #145/#146 (one Add to calendar panel, subscription feed) and #154 are parked, not
  merged, because Rachel found that flow too complex; their pieces can come back one at a time. Phone links use
  https://fitq.app (bought today) while the product is named FlowQ.
- 2026-12-05 (Add to calendar, one window, Rachel): **Schedule** puts a workout in FlowQ's My Week; **Add to
  calendar** takes workouts already scheduled into the person's own calendar. Two doors, one window: the week bar's
  Add to calendar (shown when the shown week has coming workouts; all of them ticked) and a workout's Add to calendar
  in its details (only that one ticked; others of the same week can be added). The window lists each workout with its
  day and time (All day when none), then **Choose calendar**: Google, Apple or Outlook. One workout on Google or
  Outlook opens its prefilled event page; several workouts, or Apple, download one .ics file with one event each,
  and the next screen says where to import it. Each event carries its own phone link. Events already added are not
  updated by later changes ("Changes you make later in FlowQ won't update these events."). Open on phone stays only
  in a workout's details. Outlook's compose link and real imports are unverified.
- 2026-12-05 (details layout, Rachel's reference): a workout's details are "‹ Library" and × on top; a small cover
  beside the short title and its length (cover and one-video title open the video); one row per coming day,
  "Sat, Dec 5 · All day" with a calendar icon and **Change date or time** (a small dialog: date, All day or a
  half-hour time, Save); then two plain icon rows, **Open on phone** and **Add to calendar**. Cards read
  "25 min · All day" (or "· 8:00 AM"). Combos keep their video list, Add a video and Delete below.
- 2026-12-05 (empty states, Rachel's reference): with nothing imported, the week shows "Add your first workout" and
  Import from YouTube over the empty days, and the Library is only its title, Hide sidebar, and a one-line paste box
  ("YouTube video or playlist link") with Preview: no three steps, no tabs, no hint text. With videos but nothing on
  the shown week: "Nothing planned this week" and **Schedule a workout**, which opens the Library to add to today
  (or the week's first day still to come); the per-day "+ Add workout" links hide while the week is empty. The
  Library header has Hide sidebar (the same switch as the header's Library tab); its Import button reads "Import"
  to fit beside it (full name for screen readers).
- 2026-12-06 (time in Add to calendar, Rachel): each workout in the Add to calendar window has its own time picker
  (All day, or a half-hour time from 5:00 AM to 10:00 PM). Picking one saves it to the plan at once (the card shows
  it) and the events use it. Rows show the name and "Sun, Dec 6 · 9 min"; the footer has the count on the left and
  Choose calendar on the right. The time list is shared with Change date or time (`fillTimes`).
- 2026-12-06 (header tabs navigate, Rachel): the header's **My Week** and **Library** say where you are and take one
  click to get there. My Week is the calendar; Library is the Library alone, full width (replaces the two switches
  that could both be on). Whether the Library shows beside the calendar is a separate **Show / Hide Library** switch
  in the week bar (the Library's "Hide sidebar" does the same); it is remembered, and a visit to the full Library
  leaves it as it was. Changing view uses the browser's View Transitions for a 180 ms cross-fade (no layout that
  shrinks then grows), buttons give a soft press (scale 0.97), and both are off for prefers-reduced-motion. No GSAP
  or Lenis for now: the native cross-fade covers the switch, and a scroll-smoothing library would fight the page's
  own scrolling areas and drag-to-day.
- 2026-12-06 (routine phone links, Rachel: "那你都修了吧"): a routine's phone link dropped every video after the
  first when the first had many moves: links stay within 1,500 characters (QR code and calendar event), and one
  40-move video uses about 1,400. Compressing the link was measured and is not enough (one such video still takes
  about 900 characters). Now, when videos would be left out, My Week keeps the whole routine (format-2 fragment, up
  to 6,000 characters) on FlowQ's cut server (`/api/link`, same Upstash store) and the link becomes
  `fitq.app/play/#r=<16 hex>`; the phone page fetches it and plays every video. The id is a hash of the routine, so
  the same routine gets the same id; kept about a year after it was last made; 100 new links per install and 5,000 in
  total per day. Kept with it: video ids, titles, move names and times, the routine's name; never the install id.
  Routines that fit stay plain links with no server involved, and if the server cannot be reached the old link that
  fits is used. Privacy page updated. Needs `cd server && vercel deploy --prod` after merge, and the phone page
  (fitq.app/play) redeployed, before short links work for people.
- 2026-12-06 (where did it go, Rachel): arriving in My Week from the YouTube card always shows where the video went.
  After **Save for later**, "View in My Week" (and "View My Week →" for a video in the Library but on no day ahead)
  opens the **Library**, full width, scrolled to that video, lit, with "Saved to your Library" (`#my-week&video=<id>`,
  passed card → content script → service worker → page). After **Add to my week**, the week opens on that day with
  the Library beside it: the new card is ringed with "✓ Scheduled" and its Library row is lit too. The Library row's
  light is now the same pink fill and ring as the card's, for 4.5 s (it was a faint grey for 2.4 s).
- 2026-12-06 (sidebar like the reference, Rachel): beside the calendar the Library matches the full page: "Library 3",
  **Create workout** and **Import** in its header; no "Select videos" box, no hint line, no "Hide sidebar" link (the
  week bar's **Hide Library**, now a plain outlined button, does that); × shows on hover. Arriving after Add to my
  week shows "Scheduled for Tue, Dec 8" at the bottom instead of the chip over the card. The full-page Library's lit
  row stays inside the list: a negative margin had let the list clip its sides and rounded corners.
- 2026-12-06 (Create workout beside the calendar): the sidebar's select mode is the full page's three steps: Create
  workout → "Choose 2 or more videos to play in order." with an empty box per video → ticked ones show 1, 2, 3 →
  Continue (on at two) → the existing order/name/Save step. Library title and Cancel stay on top. The old "Select
  videos" only made workouts (no bulk delete), so no separate Select entry is kept.
- 2026-12-06 (routine, Rachel): a set of videos put together in order is a **routine** in everything a person
  reads: Create routine, the Routines tab, Save routine, Schedule routine, New routine, Routine name, Delete routine,
  "Remove from routine". "Workout" stays where it means one session of exercise (Add your first workout, Schedule a
  workout, "2 workouts selected", Start workout on the phone and the card, "YouTube workout" in the popup). New
  default names are "New routine N"; "New workout N" from before still counts as FlowQ's own name (so a one-video
  one shows its video's title). Code names (session, workout) are unchanged.
- 2026-12-06 (one name per thing, Rachel): "workout" meant both a YouTube video and a group of videos, so the UI now
  uses **Video** (one YouTube video), **Routine** (2 or more videos in order, made in FlowQ), **Playlist** (imported
  from YouTube), **My version** (one video's saved move edits), **Schedule** (into My Week: a date, required, and a
  time, optional, "All day" when skipped) and **Add to calendar** (scheduled items into an outside calendar).
  Replaces the card wording of PR #157: **Schedule this video** (was "Add to my week"), **Save to Library** (was
  "Save for later"), **My Week →** unchanged. Library: **Create routine**, tabs **All · Playlists · Routines · My
  versions**, rows read "Morning Strength · 2 videos · 61 min" with a Routine tag, every row's button is
  **Schedule**, the draft saves with **Save routine**. The panel beside the calendar says **Create routine** too (was "Select videos" with a tick box). Schedule on a video, routine or playlist now opens a small
  window ("Schedule video" / "Schedule routine" / "Schedule playlist") with Date (empty until picked; Schedule stays
  off until then) and Time (All day or a half-hour), instead of the week-of-days menu; dragging onto a day and the
  card's own day picker are unchanged. Add to calendar counts "2 selected". The day link is "+ Add". Phone page:
  **Start**, "1 of 3" with the video's name, **Next video →** between videos, "Routine done · 61 min". The card's
  last screen of a routine says "All done · 61 min". Data, links and calendar events keep their names (storage
  keys, `p=`/`n=`/`v0=` link fields, ICS fields); saved one-video entries named "New workout 3" still count as
  FlowQ's names (`legacySessionNames`), new ones are "New routine". Where this differs from the "routine" and sidebar entries above (both 2026-12-06, PR #162), this one wins:
  "workout" is no longer used for a session either. Tried in Chrome for Testing (muted,
  headless) with the built extension; not yet in Rachel's own Chrome.
- 2026-12-06 (phone full screen, Rachel): the phone page has a **Full screen** button on the video while it plays
  upright. It asks for real full screen and a sideways lock where the browser allows (Android, iPad); on an iPhone,
  which allows neither for a web page, the video takes the whole screen on black and turning the phone fills it.
  × leaves full screen (also when the phone's own gesture does). Sideways, the 16:9 video now **fills** the screen
  (cropping a little top and bottom instead of black bars at the sides); "Show whole video" brings the bars back and
  is remembered. This branch also carries the calm welcome screen from the parked PR #146 (fitq.app already ran it),
  so deploying the page does not bring back the old error. Deployed to fitq.app (only play/; the feed API stays).
- 2026-12-06 (older calendar PRs, Rachel: "pick the newer one"): #144 (per-day Add to Google Calendar), #145 (week as
  one .ics), #146 (a subscribe link that keeps updating) and #154 (messy-journey fixes stacked on #146) are closed as
  superseded by the Add to calendar window above. Branches are kept; #154's G1 (double clicks) and G3 (Remove on touch)
  are re-done on main after the 2026-12-06 overnight analysis (`docs/evals/2026-12-06-overnight/FINDINGS.md`, F3, F9).
- 2026-12-06 (overnight eval F3, My Week): a double click or double tap is one press on My Week (`src/pages/week/once.ts`):
  toggles and openers ignore the 2nd click (`detail` > 1) and a repeat within 400 ms; a menu's or dialog's choices and
  its backdrop ignore the rest of the press that opened it (400 ms); Start opens one tab per 1.5 s.
- 2026-12-06 (overnight eval F8): Add to calendar in the week bar offers the coming workouts of the **next 7 days from
  today**, whatever week is on screen; a workout's own Add to calendar still offers its own week.
- 2026-12-06 (overnight eval F9): a workout's details have **Remove from My Week** beside Change date or time on each
  scheduled day (touch hides the card's ⋯), with the same Undo toast as ⋯ Remove from calendar.
- 2026-12-06 (overnight eval F11): My Week says "Scheduled for …" on arrival only when the card (or popup) scheduled
  that entry in the last 10 minutes (a one-use mark, `unrush.week.justScheduled`); the card's My Week link on a video
  already planned lights the card without the line.
- 2026-12-06 (card eval fixes, F3): on the card, the second click of a double-click or double tap, and a repeat
  within 400 ms (`cardSettings.repeatPressMs`), are ignored on Skip the talking, Edit moves / Done editing, Schedule,
  and each row's speed chip, Duplicate, Skip / Restore and ⋯ (`press-guard.ts`; keyboard presses always count).
- 2026-12-06 (card eval fixes, F5): in Edit moves the now-playing block folds to one line (name and time, tighter
  timeline and Start row), the notice floats just above the list instead of on its rows, and a drag's auto-scroll
  band is at most 20% of the list's height (`dragScrollEdgeShare`). Outside Edit moves the notice stays at the foot.
- 2026-12-06 (card eval fixes, F6): over the video the card folds itself only after the move has played 1 s
  (`autoFoldDelayMs`), never while the pointer is on the card or Edit moves is open; once folded it stays folded.
- 2026-12-06 (card eval fixes, F10): the card's day picker opens on the next seven days starting today
  (`scheduleDays`), not on the Monday-first week; ‹ › step seven days. The toolbar popup still uses `pickerWeek`.
- 2026-12-06 (one wording, coordinator): the My Week card's ⋯ says "Remove from My Week", like the details (was "Remove from calendar", which read like the person's own calendar).
- 2026-12-06 (routine on the phone, Rachel: "I made a routine of two videos, Open on phone shows one"): a routine's video that was never cut (imported, not yet opened on YouTube with FlowQ) used to be left out of the phone link without a word. Now it goes to the phone whole, as one part named "Whole video" (`wholeVideo` in `src/features/play/workout.ts`), so the routine keeps every video. A video of unknown length still stays out. A one-video workout keeps its "isn't split into moves yet" note.
- 2026-12-06 (iPhone sideways, Rachel's screenshot from iPhone Safari): sideways, Safari keeps its address bar and tab row over the page, and a page can't hide them, so the page's own landscape view looked squeezed under them. On iPhone the video now has YouTube's own ⛶ (`fs=1`, `fullscreenButton` in `src/lib/youtube-embed.ts`), which opens iOS's real full-screen player over everything; the page's own Full screen button is hidden there so there is one way. Trade-off: in iOS's player the page's timer chip and floats don't show; the stops between moves come from the page's player calls (unverified on a real iPhone). Android and iPad keep fs=0 and the page's Full screen. Supersedes "no YouTube fullscreen button" (fs=0) for iPhone.
- 2026-12-06 (My version, Rachel's two references): a day card with a saved version (one video, or any video of a routine) shows "My version ›" as its own pink pill; the line is only "7 min · All day" or "2 videos · 23 min · All day", and every day card has one layout (cover top left, ▶ top right, words under). The pill opens the details with the change list (a routine: that video's Saved edits) open. One-video details: pill + chevron, a summary ("Intro skipped · 1 move repeated · 1 move slowed down"), the list, and an "Edit on YouTube ↗" link, brought back in details at Rachel's request (opens the video with its move list, `setupUrl`). Routine details: "Video order" cards whose pill opens "Saved edits" in place; the scheduled row is "Set a time" + ⋯ (Change date or time, Remove from My Week) in both details. Changes come from `changesOf(planFrom(...))`, wording in `version-summary.ts`.
- 2026-12-06 (iPhone hint, Rachel: "only YouTube's button gives real full screen"): turning sideways keeps the page's own landscape view (timer and floats stay); on iPhone, while playing, a short hint at the top says "For full screen, tap the full-screen button on the video" for 4.5 s after each turn. Removing the landscape view was rejected: the upright page stretched sideways looks worse.
- 2026-12-06 (motion pass, after Emil Kowalski's "7 Practical Animation Tips"; audit in `docs/design/motion-audit-2026-12-06.md`): motion comes only from tokens (`--op-ease-out` cubic-bezier(0.23, 1, 0.32, 1), `--op-ease-in-out` for loops, 120/150/200 ms, press 0.97, enter 0.96, swap blur 2 px); `--op-ease` now points at the ease-out, never `ease` or ease-in. Buttons scale on press (the `scale` property, never `transform`, so it can't fight a button's own transform); the card, its settings view, pickers, menus, windows and toasts grow in from 0.96 out of their trigger's corner; changed words swap through a 2 px blur; after one tooltip, the next within 800 ms shows at once with no fade. Not on rows, timeline parts, grips or hover backgrounds (used tens of times a session), and the springy drag (#156) is untouched. Reduced motion turns all of it off.
- 2026-12-06 (resize polish, Rachel: text spilled out of the day cards while she dragged the divider; the details looked cut off): the divider stops where the days are 120 px (`minCalendarWidth` 7 × 120 + 2) and the Library at 320–720 px; a day card never lets anything out (parts may shrink, the title breaks in its two lines, the length line wraps only between its facts, the pill truncates, ▶ and ⋯ stack under 150 px of day, a smaller cover under 130 and 110 px); beside the calendar the right pane is the page itself with 16 px inner padding on both sides, no card or shadow around the details; the Library's width variable is set on the drawer, not the page, so a drag no longer restyles the calendar. Check: `scripts/evals/walk-week-resize.mjs`.
- 2026-12-06 (calm music instead of the video's sound, comment research need 5; music picked by the coordinator with Rachel's yes): Playback settings has one music switch, "Calm music instead of the video's sound", with "Calm · Upbeat" under it while on. On: the video is muted with YouTube's own mute button (fallback: the `<video>` element) and four CC0 tracks by HoliznaCC0 play from `public/music/` (two Calm from "Nature Spirit", two Upbeat from "Power Pop!", -18 LUFS, 96 kbps), looped with a 2 s crossfade, 1 s fades, `<audio>` volume 0.6. Off: the music fades and the video's sound comes back exactly as it was. Calm or Upbeat is picked from the title and description (yoga, stretch, pilates, meditation, mobility, breath, relax → Calm), and the person's choice is remembered per video. The mute waits until the music really plays (first-click rule), an unmute by hand turns the switch off, an ad stops the music and leaves the mute alone, and FlowQ off, leaving the video and closing the tab give the sound back. Saved as `ownPace.musicInstead`; the old `ownPace.music` is no longer read. The generated chord music is not used or bundled (Rachel: don't ship it); the switch talks to a `MusicSource` interface so the music can be swapped. `manifest.json` gains `web_accessible_resources` for `music/*.mp3` on youtube.com (no new permission; it does let a YouTube page tell that FlowQ is installed). Flags: `music` is true. How it sounds: unverified (nobody listened).
- 2026-12-06 (music switch wording, coordinator): the row reads "Music instead of the video's sound" (hint: calm or upbeat), since Calm and Upbeat are both offered under it.
- 2026-12-06 (music size, Rachel: "why is the package so much bigger?"): the four tracks are Opus in Ogg at 48 kbps (4.4 MB) instead of 96 kbps MP3 (8.4 MB); same loudness (-18 LUFS), Chrome plays Ogg Opus natively. How it sounds is still unverified.
- 2026-12-06 (one close on the card, Rachel: "keep the × or the switch, not both"): the on/off switch is hidden on the open card; × (hide) is the only control at the top right. The switch shows only in the small off pill, to turn FlowQ on; the toolbar icon turns it off. Same call as Rachel's 2026-12-05 note in the unmerged #142.
- 2026-12-06 (music follows the video, Rachel: "it plays even when the video isn't playing"): the music plays only while the video plays. A pause that lasts 0.7 s (`insteadSettings.pauseGraceMs`, so a jump between parts doesn't cut it) fades it out and keeps the video muted; play fades it back in. Ready (waiting for Start) and Pause-after-each-move holds are silent. Replaces "it also keeps playing during holds" from the music README.
- 2026-12-06 (more music, Rachel: "like Marie Steffen's videos; only two songs"): a third kind, **Chill** (relaxed lo-fi with a light steady beat: Bubbles, Tranquil Mindscape, Roof Tops), picked for pilates, barre, mobility, strength, low impact; Calm keeps yoga, stretching, meditation, breathing, relaxing (checked first); Upbeat everything else. Calm and Upbeat get a third track each (Kodama, Back In The 80s). All HoliznaCC0, CC0, Opus 48 kbps; music now 10.7 MB. Marie Steffen's own music isn't credited in her videos and is licensed library music, so it can't be bundled.
- 2026-12-06 (name, Rachel: "Switch to FitQ"): the product is **FitQ** again. USPTO search before going Public found
  three live, pending "FLOWQ" applications filed 2026-10-13 by Flow IP Holdings, LLC (Kirkland & Ellis): class 9
  (downloadable AI data software), 35 and 42. "FITQ" has only dead marks (WebMD, cancelled; Caleres, abandoned) and
  every "FITIQ" is dead; fitq.app is already ours. Every name a person sees says FitQ (manifest, card, popup, home, My
  Week, options, phone page, privacy page, store docs, README). Kept on purpose: code names (`flowq-server.ts`,
  `FLOWQ_*`, `x-flowq-install`, storage keys), the Vercel project `flowq-server` and its URL (renaming a live service
  is Rachel's call; https://fitq-server.vercel.app reaches the same project), and dated records. The demo films and
  the README banner image still show "FlowQ" until they are re-rendered. Supersedes the 2026-12-05 FlowQ entries.
- 2026-12-08 (store screenshots, Rachel: "the video takes up everything; no emphasis on our product"): the five store
  screenshots follow Unhook's listing, which Rachel chose over Enhancer for YouTube's rendered pictures ("looks like an
  ad"): a soft pink or blue band, a headline above, the feature named below, pink boxes and enlarged call-outs on FitQ,
  YouTube in its dark theme.
  Rounds she turned down: a headline over the full screenshot; the card alone over a blurred page; a collage of four
  full YouTube pages ("messy, not premium"). Then cropped pieces only, which cut too much ("you cut the workflow off").
  Final: the HIIT class (Action Jacquelyn, CC BY) instead of the yoga one (Rachel: not the man doing yoga); slide 1
  three whole dark YouTube pages stacked, then one whole page per slide, YouTube dark, FitQ's card enlarged over it; YouTube's player controls showing and a
  gradient strip of the moves under the video so it reads as a cut YouTube video; order: own pace, make it yours (the
  main feature: slow down, repeat, skip, reorder), everything to keep up (the extras), stick with it, take it along. Store
  visibility is **Public** for the first submission, not Unlisted (review is the same; going Public later could mean
  a second review). Details in `docs/store/screenshots/README.md`.
- 2026-12-08 (promo tile, Rachel: "not pretty, look at the examples"): the small promo tile is just the FitQ logo and name
  big on the screenshots' pink, with "Workouts at your own pace" under it, like the real tiles in the store (one logo
  or name, at most one line, no interface). Made by `scripts/demo/store-tile.mjs` (option a). `promo-tile.html` is the
  older design.
