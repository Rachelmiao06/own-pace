# edit
"My version" of a video: the logic only, with no screen changes yet. Not wired into `src/content/index.ts`; the
panel controls and the playback hookup come in a later PR.

A version is a list of steps in my play order. It starts as every move of the cut, once each. Each step has an id,
a move, removed or not, and a speed (0.75, 1, 1.25; the options are in `content.ts`). The "+" on a step makes a copy
of it, like duplicating a clip in a video editor.

**What changed (issue #6).** There is no repeat count (×1/×2/×3) any more. To do a move twice, press "+": a copy
appears right under it. The copy is a step of its own: drag it anywhere, give it its own speed, remove it, or delete
it. Every step now has a stable id (`s0`, `s1`, ...), so the list can key and drag rows even when two rows are the
same move. Old saved versions with a repeat count still load: ×3 becomes the move plus two copies right under it.

- `engine.ts` (pure, no chrome.* and no DOM): `createVersion` (the plain cut), `duplicateStep` (the "+"),
  `deleteCopy` (undo a "+"; a move from the cut can only be removed, never deleted), `removeMove` / `restoreMove`,
  `setSpeed`, `moveStep` (drag to a new place), `stepIndex` (find a row by id), `resetToOriginal`, `reconcile` and
  `playOrder`. Steps are picked by their place in my order. Each change returns a new version. A bad place or a
  value that is not an option returns the version unchanged; nothing throws.
- A copy remembers which move from the cut it came from (`copyOf`, the original step's id). That is used only so
  "reset to original" can take all copies out, and so a copy stays or goes with its move when the cut changes.
  Removing the original does not remove its copies, and the other way round.
- `playOrder(moves, version)` gives the segments to play one after another: one per step that is not removed, in
  my order, each with start, end, speed, the step's id, the move's index in the cutter's list, and `copyNumber` /
  `copies` ("2 of 3"): how many times this move plays in the whole order and which time this is, counting only
  steps that play. I kept these (instead of dropping the old `pass`/`passes`) because a list or the player may want
  to say "Squats, 2 of 3" even when the copies are not next to each other.
- `storage.ts`: `saveVersion`, `loadVersion(videoId, moves)` and `resetVersion(videoId, moves)`, in
  `chrome.storage.local` under `ownPace.version.<videoId>` (this computer only, uses the existing "storage"
  permission). Saved format is now 2.

**When the cutter's move list has changed since saving.** A saved move is the same move as a current one when both
its start and end are within 0.5 s (`matchToleranceSeconds`). Matched moves keep my changes and my order and take
the cutter's new name and times; their copies stay too, in their own places. Saved moves that match nothing are
dropped together with their copies and returned in `dropped`, with the changes that were lost. New moves are added
with no changes, right after the nearest earlier move in time that was kept (and after that move's copies right
behind it), or first if there is none, and returned in `added`.

**Saved data that cannot be read** (wrong shape, an unknown format number, or storage failing) is ignored:
`loadVersion` returns the plain cut with `fromSaved: false` and a `problem` note. Single broken steps are skipped, a
speed that is not an option falls back to 1, a missing or repeated id gets a new one, and a copy whose original is
missing becomes a move of its own. Format 1 (the repeat count) is read: a repeat of N gives N steps in a row, the
same speed and removed state, at most 3; a bad repeat reads as 1.

Covered by unit tests with `chrome.storage` faked. **Unverified:** real `chrome.storage.local` in Chrome; nothing
calls this feature yet.

Issues: #3, #6. Owner: Rachel.
