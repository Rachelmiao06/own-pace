# Ready after ads, 2026-12-03 (issue 114)

**In one line:** with the fix, **9 of 9 reopens of a saved preference stayed at Ready** on 3 videos (3 of them after a
pre-roll ad, 6 with none); the video was paused and nothing played until Start. The same walk on main's build skipped Ready on **both** reopens that had an ad (and kept it on the 4 without),
so the walk does catch R1.

## How it was tested
- **Code:** branch `claude/ready-after-ads` (main at b62ccbc plus this PR), built `dist/` loaded in Chrome for
  Testing, `--headless=new`, `--mute-audio`, and each `<video>` muted by the script every 0.4 s: nothing reached the
  speakers.
- **Profile:** a fresh one per video, signed out (so YouTube serves ads), no Gemini key (0 paid cuts).
- **Steps per video:** open the watch page, switch Unrush on, wait for "Ready · the video waits for Start", press
  "Save as preference", close the tab. Then 3 reopens, each a new tab on the same profile (as in the card regression),
  watched every 0.4 s until at least 10 s had passed and 12 s after the last ad ended. Skippable ads were skipped with
  a real mouse click on YouTube's Skip button. Nothing on the card was touched during a reopen.
- The switch and Save were pressed with the buttons' own `click()`: in this headless window the card sat under the
  video for pointer hit-testing, so a mouse click at its position reached the video. Not seen in a normal window
  before; not part of what was measured here.

## Results with the fix
| Video | Reopen | Ads | End state |
|---|---|---|---|
| `OMu6OKF5Z1k` Yoga With Adriene, Morning Fresh | 1 | 1 (skipped at 5 s) | Ready, paused, "Welcome" |
| | 2 | 0 | Ready, paused |
| | 3 | 0 | Ready, paused |
| `L_xrDAtykMI` Tom Merrick | 1 | 1 (skipped at 20 s) | Ready, paused, "Introduction…" |
| | 2 | 0 | Ready, paused |
| | 3 | 0 | Ready, paused |
| `a376zRhSXXI` Xuan Lan | 1 | 1 (skipped at 26 s) | Ready, paused, "Bienvenida" |
| | 2 | 0 | Ready, paused |
| | 3 | 0 | Ready, paused |

On every reopen YouTube started the video by itself (one sample shows it playing at 0.5 to 0.9 s) and the card paused
it within about half a second; after an ad the video was already paused when the ad ended.

## Baseline: the same walk on main (b62ccbc), 2 videos
| Video | Reopen 1 | Reopen 2 | Reopen 3 |
|---|---|---|---|
| `L_xrDAtykMI` | 1 ad (skipped at 21 s) → **playing, no Start** | 0 ads → Ready | 0 ads → Ready |
| `a376zRhSXXI` | 1 ad (skipped at 11 s) → **playing, no Start** | 0 ads → Ready | 0 ads → Ready |

With one ad, main failed too: YouTube's play came right as the ad ended, before main's ad check (every 250 ms) had
seen the end, so it counted as more than 2 s after Ready. The fix notes the time while the ad still shows, so that play
is paused; this is the unit test "YouTube's play right as the ad ends, before the ad check has noticed".

## What the tests cover that the live run did not
YouTube served only single pre-rolls this time, so the two-pre-roll case the card regression traced on Adriene (R1)
was not seen live. It is covered by unit tests with fake ad sequences in
`src/features/playback/segment-player.test.ts` ("Ready and ads"): 0, 1, 2 and 3 pre-rolls, a play during the second
ad, YouTube's play landing before the ad check notices the end, the video set going with no play event, a mid-roll
after a scrub while Ready, the user's own play after the ads, Start during an ad, and a My Week start (not Ready)
through two pre-rolls. 8 of these fail on main and pass with the fix.

## Not covered
- Rachel's own signed-in Chrome (with Premium or fewer ads the case is rarer, not different); sound (all muted).
- Unskippable two-ad pods: whatever YouTube served.

## Screenshots
- `shots-ready-after-ads/fix-reopen-after-ad.jpg`: with the fix, Tom Merrick right after a skipped pre-roll: Ready,
  "Using your preference", Start, video paused.
- `shots-ready-after-ads/main-reopen-after-ad.jpg`: main, same moment: the preference is already playing ("0:28 left").
