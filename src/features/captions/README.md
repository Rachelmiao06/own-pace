# captions
Reads the video that is open on YouTube: its id, title, length, caption lines with start times, and chapters. It asks YouTube's own "transcript panel" service, using only the video id in the address bar, so it keeps working when you click from one video to the next. Nothing is opened or changed on the page.
Chapters: the creator's own if there are any; otherwise the ones YouTube generates itself (most yoga videos only have those). Switch that off with `useAutoChapters` in `content.ts`.
Checked on 2026-12-02 on three real yoga videos, signed out, by running the built code inside the page.
Checked again on 2026-12-02 through the assembled content script (injected into the page, signed out): 12 chapters read for vNyJuQuuMC8 and fresh data after clicking to another video and back.
Known limit: "the video has no captions" and "the captions could not be read" look the same (an empty list); the panel then says no captions or chapters could be read.
Unverified: running as the real loaded extension, signed-in accounts, videos whose captions are not English, and the day YouTube changes this service (captions then come back empty; there is no second way in).
`fixtures/sample-captions.json` has real times and chapters from one video, but its caption text is a shortened rewrite, not the creator's exact words.
