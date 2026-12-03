# edit
"My version" of a video: the logic only, with no screen changes yet. Not wired into `src/content/index.ts`; the
panel controls and the playback hookup come in a later PR.

A version is a list of steps in my play order. It starts as every move of the cut, once each. Each step has an id,
a move, removed or not, and a speed (any value from 0.5 to 1.5 in steps of 0.05; the range is in `content.ts`, see
"Speed" below). The "+" on a step makes a copy
of it, like duplicating a clip in a video editor.

**What changed (issue #6).** There is no repeat count (×1/×2/×3) any more. To do a move twice, press "+": a copy
appears right under it. The copy is a step of its own: drag it anywhere, give it its own speed, remove it, or delete
it. Every step now has a stable id (`s0`, `s1`, ...), so the list can key and drag rows even when two rows are the
same move. Old saved versions with a repeat count still load: ×3 becomes the move plus two copies right under it.

- `engine.ts` (pure, no chrome.* and no DOM): `createVersion` (the plain cut), `duplicateStep` (the "+"),
  `deleteCopy` (undo a "+"; a move from the cut can only be removed, never deleted), `removeMove` / `restoreMove`,
  `setSpeed`, `clampSpeed`, `moveStep` (drag to a new place), `stepIndex` (find a row by id), `resetToOriginal`,
  `reconcile` and `playOrder`. Steps are picked by their place in my order. Each change returns a new version. A bad
  place returns the version unchanged; a speed out of range is clamped; nothing throws.
- A copy remembers which move from the cut it came from (`copyOf`, the original step's id). That is used only so
  "reset to original" can take all copies out, and so a copy stays or goes with its move when the cut changes.
  Removing the original does not remove its copies, and the other way round.
- `playOrder(moves, version)` gives the segments to play one after another: one per step that is not removed, in
  my order, each with start, end, speed, the step's id, the move's index in the cutter's list, and `copyNumber` /
  `copies` ("2 of 3"): how many times this move plays in the whole order and which time this is, counting only
  steps that play. I kept these (instead of dropping the old `pass`/`passes`) because a list or the player may want
  to say "Squats, 2 of 3" even when the copies are not next to each other.
- `storage.ts`: `saveVersion`, `loadVersion(videoId, moves)`, `resetVersion(videoId, moves)`, and since 2026-12-03
  `loadSaved` / `removeSaved` (the saved preference as saved; see the panel README) and `loadNewVideoSpeed` /
  `saveNewVideoSpeed` (the options page's speed for new videos, `ownPace.newVideoSpeed`), in
  `chrome.storage.local` under `ownPace.version.<videoId>` (this computer only, uses the existing "storage"
  permission). Saved format is now 2.

**Rounds (issue #96, 2026-12-03).** A step has an optional `rounds` (1 to `maxRounds`, 10): how many times that one
row plays back to back, at its speed. `setRounds(version, index, n)` changes it (1 is stored as no field; out of range
or not whole leaves the version unchanged); `roundsOf(step)` reads it (missing or bad is 1). `playOrder` gives one
segment per round, each with `round` and `rounds` ("2 of 3") and the same `stepId`; `copyNumber` / `copies` count
rounds too. Copies stay what they were: a copy made before rounds (or with `duplicateStep`) is a row of its own, with
its own rounds. Saved data keeps format 2: a step without `rounds` (every save from before) plays exactly as before;
`loadVersion` reads `rounds` and drops a bad one. `sameVersion` and the class length (`versionSeconds` in classes)
count rounds. `encodeVersion` writes a row with N rounds as the move plus N - 1 copies right after it, so a share
code keeps its format and plays the same.

**Sharing by link (issue #12).** `share.ts` packs my version into a short code and puts it in a normal YouTube
link: `https://www.youtube.com/watch?v=<id>#unrush=<code>`. It sits after the `#`, which YouTube never sees, so a
friend without the extension just gets the video; a friend with it gets my edit. No server, no account.

- `encodeVersion(version)` gives the code, e.g. `2.2s-b4.b4-jl-4q.jl-rs`: a format number, then one part per step
  in my order. A move is its start and end (tenths of a second, base 36), a copy is `_` plus which move it copies,
  and a short flag (removed + 2 × the speed in hundredths, base 36, at most two characters) is added only when the
  step is removed or not at normal speed. Format 1 codes (from before the speed slider, when the flag held the
  speed's place among 0.75, 1, 1.25) are still read. Move names are left out to keep
  it short: the friend's own cut gives the names, and moves are matched by their times.
- `decodeVersion(code, currentMoves, videoId)` turns it back and checks it against the friend's current moves with
  the same rules as below (`reconcile`): matched moves keep the edit, moves the friend's cut lacks are dropped with
  their copies and reported, new ones are added and reported. Dropped steps have an empty name.
- `shareUrl(videoId, version)` builds the link; `readSharedVersion(location)` gives back `{ videoId, code }` from a
  link or `window.location`, or null when there is none.
- A version too long to share (over 200 steps or 1500 characters; `maxShareSteps`, `maxShareLength` in
  `content.ts`, with the fragment key `shareKey`) gives `{ ok: false, problem }` instead of a link. A bad, old,
  tampered or too-long code never throws: `decodeVersion` gives the plain cut, `fromShared: false` and a `problem`.
- Not wired in: the "Share" button and opening a shared link come with the widget wiring PR. **Unverified** in real
  Chrome and on a real YouTube page (does YouTube keep the fragment while it loads?).

**Speed (issue #37).** A speed is any value from `minSpeed` (0.5) to `maxSpeed` (1.5), rounded to `speedStep`
(0.05). `clampSpeed` does it everywhere (setSpeed, loading, share codes): out of range goes to the nearest end
(never back to 1), 0.83 becomes 0.85, and only a value that is not a number becomes 1. The saved format did not
change (it already stored a number), so old versions at 0.75, 1 or 1.25 load as they were. Playback takes any rate
(`video.playbackRate`, pitch kept) and the class length divides each part by its speed, so neither changed.

**When the cutter's move list has changed since saving.** A saved move is the same move as a current one when both
its start and end are within 0.5 s (`matchToleranceSeconds`). Matched moves keep my changes and my order and take
the cutter's new name and times; their copies stay too, in their own places. Saved moves that match nothing are
dropped together with their copies and returned in `dropped`, with the changes that were lost. New moves are added
with no changes, right after the nearest earlier move in time that was kept (and after that move's copies right
behind it), or first if there is none, and returned in `added`.

**Saved data that cannot be read** (wrong shape, an unknown format number, or storage failing) is ignored:
`loadVersion` returns the plain cut with `fromSaved: false` and a `problem` note. Single broken steps are skipped, a
speed out of range is clamped (one that is not a number falls back to 1), a missing or repeated id gets a new one, and a copy whose original is
missing becomes a move of its own. Format 1 (the repeat count) is read: a repeat of N gives N steps in a row, the
same speed and removed state, at most 3; a bad repeat reads as 1.

Covered by unit tests with `chrome.storage` faked. **Unverified:** real `chrome.storage.local` in Chrome; nothing
calls this feature yet.

Issues: #3, #6, #12, #37. Owner: Rachel.
