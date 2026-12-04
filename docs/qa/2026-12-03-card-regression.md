# Card regression pass, 2026-12-03 (issue #111)

**In one line:** every card flow worked on all six videos (cut → Ready → Start → + copy → − skip → Restore → reorder
while playing → Restart from first move → Save as preference → reopen → Use original this time → Skip intro and
talk). One real bug outside this change's files: **after YouTube's pre-roll ads, a saved preference plays at once
instead of waiting at Ready** (5 of 6 reopens; the one with no ad waited correctly). One bug inside the fence was
found and fixed: the Japanese video still got English names, because the fix for that never fired in the page.

## How it was tested
- **Code:** branch `claude/card-caption-small-bugs` (main at e4f0319 plus this PR), built `dist/` loaded in Chrome for
  Testing, `--headless=new`, `--mute-audio`, and each `<video>` muted by the script: nothing reached the speakers.
- **Profile:** a fresh one per video, signed out, no Gemini key (0 paid cuts).
- **Input:** real mouse clicks and drags through CDP (`Input.dispatchMouseEvent`); YouTube's own Skip button for
  skippable ads. "Reopen" = a new tab on the same profile (a reload in the same tab twice gave YouTube's own
  "Something went wrong", see R3).
- **Screenshots:** `docs/qa/shots-card-regression/` (`<video>-<step>.jpg`, `l15-*`).

## The videos
| # | Video | Why | Cut on the card |
|---|---|---|---|
| v1 | `a376zRhSXXI` Xuan Lan, Spanish yoga | not English | 22 parts, Spanish names (Bienvenida, Gato-vaca, Torsión) |
| v2 | `3TtGXFdqihU` B-Flow, Japanese, English creator captions | not English (issue 111 point 3) | 6 parts, Japanese names, with the first own-language rule (now 11 parts in English, see R4) |
| v3 | `OMu6OKF5Z1k` Yoga With Adriene, Morning Fresh | talk intro | 41 parts, "Welcome" tagged Intro, "Closing" Outro |
| v4 | `Z46Q04AfAWQ` Pilates, junk chapters | junk chapters (#108) | 4 rough chapters: intro / warm up / main workout (19:11) / cool down |
| v5 | `L_xrDAtykMI` Tom Merrick | saved preference | 19 creator chapters |
| v6 | `iUs9RVc7A2M` Yoga with Kassandra, 1 hour | long | 83 parts in 3 s |

## The flows
| Step | Result (all six unless said) | Shots |
|---|---|---|
| Unrush on → Ready | Cut and at Ready in about 3 s, video paused, "Ready · the video waits for Start" | `v*-1-ready` |
| Start | Plays from the first move, "Up next: …" | |
| + on row 2 | A "Copy" row right below, notice "<name> copied · Undo", "Unsaved changes" | `v*-2-copy-and-skip` |
| − on row 4 | Row struck with Restore, "Move 1 of n−1"; Restore puts it back | `v*-2-copy-and-skip` |
| Reorder while playing (row 5 dragged above row 1) | "Move reordered · Undo · Restart from first move"; the playing move goes on, "Move 2 of n" | `v*-3-reorder-playing` |
| Restart from first move | Jumps to the moved row, "Move 1 of n", "Up next" is the old first move | |
| Save as preference | "Saved for this video" | |
| Reopen | Unrush on by itself, "Using your preference", the saved order and copy. **At Ready only on v6** (R1) | `v*-5-using-preference` |
| Use original this time | "Original this time · Use my preference", the plain cut (copy gone), playing where the video is | `v*-6-original-this-time` |
| ⋯ → Skip intro and talk | Intro/Talk/Outro rows struck with Restore at once (v1 2, v2 2, v3 1, v4 1, v5 1, v6 2) | `v*-7-skip-talk` |

### L15 (issue 111 point 1), on `L_xrDAtykMI`
| Step | Result | Shot |
|---|---|---|
| Fresh video | "Schedule" and "Save to Library" | |
| Schedule → Sat | "Scheduled for Sat, Dec 5"; the two buttons give way to a quiet "In My Week · Sat, Dec 5" | `l15-1-just-scheduled` |
| Reopen | "In My Week · Sat, Dec 5", no Schedule or Save | `l15-2-reopened-in-my-week` |
| Another video (`vNyJuQuuMC8`), Save to Library | "Schedule" stays, "Save to Library" gives way to "In Library" | `l15-3-saved-in-library` |
| Click "In My Week · Sat, Dec 5" | My Week opens at `week.html#my-week&date=2026-12-05` | `l15-5-link-opens-my-week.png` |
| Start the one-video workout (its `#unrush-class=…&i=0` address) | Plays from its first move; **no workout line repeating the video title** | `l15-4-one-video-workout` |

## Bugs
| ID | Where | What | Status |
|---|---|---|---|
| R1 | `src/features/playback/segment-player.ts` (outside this PR's fence) | **After pre-roll ads, Ready is skipped.** Reopening a video with a saved preference: 5 of 6 reopens had ads and began playing with no Start; the one without an ad (v6) waited at Ready. Traced on v3: two 15 s ads, then "Using your preference" already playing. Likely cause: while Ready, a `play` during the *second* ad (more than `readyHoldMs` after the first ad ended) is taken as the user's own play and begins the version mid-ad. Probably affects any video started at Ready with two pre-rolls, not only preferences | **Fixed in issue 114**: plays during an ad are ignored at Ready and every ad's end holds again; re-run in `docs/qa/2026-12-03-ready-after-ads.md` |
| R2 | `src/features/captions/` | The Japanese video still got English names after the first fix: the web player request made from the content script is answered "unplayable" with no caption tracks, so the panel never learned the spoken language | **Fixed here**: the track list comes from the Android player request (the one the backup route already used), started at once and shared by both routes |
| R3 | YouTube in the test browser | Reloading the same tab twice right after a saved preference seeked at the end of an ad: YouTube's player spun, then "Something went wrong" (also seen as E27 in the 2026-12-03 test run). A new tab never showed it | Not ours as far as seen; may be tied to R1's seek during the ad change-over. Watch in real Chrome |
| R4 | `src/features/captions/` | B-Flow in Japanese gave 6 parts where its English captions gave 11; measured on 5 videos, the creator's English captions win every time | **Changed after research** (`docs/experiments/caption-language.md`): written English first, else the video's own language. So B-Flow is back to English names and 11 parts; the Japanese screenshots `v2-*` show the earlier own-language rule |

## Not covered
- The no-moves line was seen live once, on Master Leung `DyWJdV-Hz88` ("This video's captions don't name the
  moves…", `nomoves-captions-no-moves.jpg`); the other cases are unit tested.
- Small, seen there: with no moves, the card header shows the cover but no creator name (pre-existing).
- Rachel's own signed-in Chrome; sound (nobody listened; all muted).
- Ads were whatever YouTube served; R1 depends on them.
