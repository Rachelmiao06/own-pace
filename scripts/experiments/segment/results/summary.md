## Per video

Cells: parts found (truth has N) · precision / recall at ±10 s. Two runs are shown as run 1 | run 2.

| Video | Truth | frames-gemini-3.1-flash-lite | keywords-main | keywords-pr41 | video-fps0.2-gemini-3.1-flash-lite |
|---|---|---|---|---|---|
| Lbq2yEoI0pc talky yoga, chapters | 8 parts (chapters) | not run | 21 · 10% / 29% | 10 · 44% / 57% | not run |
| hY_JKb4tQmM talky yoga, chapters | 8 parts (chapters) | not run | 19 · 0% / 0% | 16 · 7% / 14% | not run |
| L_xrDAtykMI talky stretch, chapters | 19 parts (chapters) | not run | 13 · 83% / 56% | 11 · 60% / 33% | not run |
| OMu6OKF5Z1k talky yoga, no chapters | hand-checked sample | not run | 36 parts | 25 parts | not run |
| vqD4rgKDMDc no speech, names on screen, chapters | 17 parts (chapters) | not run | failed | failed | not run |
| -26AWTqKD0c music only, names on screen | 22 parts (hand) | not run | 20 · 100% / 90% | 12 · 27% / 14% | not run |
| r3MuTVcPElU no text, little speech | hand-checked sample | not run | failed | failed | not run |
| ZKG3fSS3688 HIIT, no speech, chapters | 31 parts (chapters) | 61 · 97% / 100% | failed | failed | 61 · 94% / 97% |

## Per method (videos with ground truth only for precision and recall)

| Method | Precision | Recall | Failed calls | Same cuts in both runs | Seconds per video | Cost per video |
|---|---|---|---|---|---|---|
| frames-gemini-3.1-flash-lite | 97% | 100% | 0 of 1 | one run | 10 | $0.0095 |
| keywords-main | 45% | 31% | 3 of 8 | one run | under 1 | $0 |
| keywords-pr41 | 31% | 14% | 3 of 8 | one run | under 1 | $0 |
| video-fps0.2-gemini-3.1-flash-lite | 94% | 97% | 0 of 1 | one run | 12 | $0.0121 |
