# classes
A class is several videos played one after another, with a rest between them (build step 3 in
`docs/BLUEPRINT.md`). This folder is the logic and storage only: nothing calls it yet. A later PR adds the "Add to
class" button on the card and the Classes section of the home page, and wires the run into `src/content/index.ts`.

**What a class is.** A name, a list of videos in play order, and a rest between videos (30 s for a new class; 0 means
straight on; `defaultRestSeconds` in `content.ts`). Each video is its YouTube id plus a title, creator and length for
display. A class does not copy anyone's edit: when a video plays, it plays as my saved version of that video (the edit
feature looks it up by video id), or as the plain video when there is none. The same video may be in a class twice.

- `links.ts`: `parseVideoInput` takes a bare id or a pasted link (`youtube.com/watch?v=…`, `youtu.be/…`, `/shorts/`,
  `/embed/`, `/live/`, with or without `https://`, with extras like `&t=` or `&list=`). Anything else gets a plain
  reason: not a YouTube link, a playlist link, or a YouTube link with no video. `classWatchUrl` builds the address
  that opens a class video and `readClassFragment` reads the class back from it.
- `model.ts` (pure): `createClass`, `renameClass`, `setRest`, `addVideo`, `removeVideo`, `moveVideo` (drag to a new
  place), `updateVideoInfo` (fill in a title or length once known). Each change returns a new class; a bad place
  returns the class unchanged. A name is trimmed and an empty one becomes "My class".
- `store.ts`: the same changes, saved. All classes sit in `chrome.storage.local` under one key, `ownPace.classes`
  (this computer only, the existing "storage" permission). `listClasses` (most recently changed first),
  `loadClass`, `saveNewClass`, `saveRename`, `saveRest`, `saveAddVideo`, `saveRemoveVideo`, `saveMoveVideo`,
  `saveVideoInfo`, `deleteClass`. A refused link or a class that is gone gives `{ ok: false, problem }` and saves
  nothing. Saved classes that cannot be read are skipped; small problems (a bad rest, a broken item) are repaired.
- `run.ts`: playing a class. A run is `{ classId, index }`. `startRun`, `currentItem`, `nextItem`, `previousItem`,
  `isLastItem`. When one video's version ends, `upNext` gives the next run, its address, the rest and the line
  "Next video in 0:30: Hips" (`nextVideoLine` redraws it as the rest counts down; a video with no title yet shows its
  id). The card then opens `url`.
- `length.ts`: how long a class takes. A video with a saved version counts as that version: removed parts left out,
  copies counted again, each part at its speed. Without a saved version, the whole video length. With neither, 0, and
  `incomplete` says the total is too low. Rests count between videos, not after the last.

**Keeping the class across videos.** The next video opens at
`https://www.youtube.com/watch?v=<id>#unrush-class=<class id>&i=<place>`. The part after `#` never reaches YouTube.
On the new page `resumeRun` reads it back. In case YouTube drops the fragment while it navigates, the playing class is
also saved (`saveRun` / `loadRun` / `clearRun`, key `ownPace.classRun`) and used as a second try. Either way it
resumes only when the class still exists and the video open is the one at that place, so wandering off to another
video quietly leaves the class.

**Choices I made (smallest reasonable ones).**
- One rest for the whole class, not one per video.
- The length estimate gets versions through a function the caller passes in (`estimateClassLength(cls, getVersion)`),
  because the edit feature's `loadVersion` needs the video's current moves, and this feature must not read another
  feature's storage. `classLength(cls, versions)` is the pure version.
- A class holds at most 50 videos; a name at most 80 characters (`content.ts`).
- `src/shared/types.ts` already has `Session` / `SessionItem` from the paused v2 session work. I kept this feature's
  types inside its folder (the fence for this PR); merging the two is a later decision.

Covered by unit tests with `chrome.storage` faked. **Unverified:** real `chrome.storage.local` in Chrome; whether
YouTube keeps the `#unrush-class=` fragment when it opens a watch page; nothing calls this feature yet.

Issue: #22. Owner: Rachel.
