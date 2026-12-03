# edit
"My version" of a video: the logic only, with no screen changes yet. Not wired into `src/content/index.ts`; the
panel controls and the playback hookup come in a later PR.

A version holds every move of the cut, in my play order, each with three changes: removed or not, a repeat count
(×1, ×2, ×3) and a speed (0.75, 1, 1.25). The options are in `content.ts`.

- `engine.ts` (pure, no chrome.* and no DOM): `createVersion` (the plain cut), `removeMove` / `restoreMove`,
  `setRepeat`, `setSpeed`, `moveStep` (reorder), `resetToOriginal`, `reconcile` and `playOrder`. Moves are picked by
  their place in my order. Each change returns a new version. A bad place or a value that is not an option returns
  the version unchanged; nothing throws.
- `playOrder(moves, version)` gives the segments to play one after another: start, end, speed, the move's index in
  the cutter's list, and "pass 2 of 3" for repeats. Removed moves do not appear; a move set to ×3 appears three times
  in a row.
- `storage.ts`: `saveVersion`, `loadVersion(videoId, moves)` and `resetVersion(videoId, moves)`, in
  `chrome.storage.local` under `ownPace.version.<videoId>` (this computer only, uses the existing "storage"
  permission).

**When the cutter's move list has changed since saving.** A saved move is the same move as a current one when both
its start and end are within 0.5 s (`matchToleranceSeconds`). Matched moves keep my changes and my order and take the
cutter's new name and times. Saved moves that match nothing are dropped and returned in `dropped`, with the changes
that were lost. New moves are added with no changes, right after the nearest earlier move in time that was kept (first
if there is none), and returned in `added`. Saved data that cannot be read (wrong shape, another format number, or
storage failing) is ignored: `loadVersion` returns the plain cut with `fromSaved: false` and a `problem` note.
Single broken steps are skipped, and a repeat or speed that is not an option falls back to ×1 or 1.

Covered by unit tests with `chrome.storage` faked. **Unverified:** real `chrome.storage.local` in Chrome; nothing
calls this feature yet.

Issue: #3. Owner: Rachel.
