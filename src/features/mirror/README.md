# Mirror

Flips YouTube's video picture left-right, so the teacher's left is on the follower's left. Only the
picture flips: YouTube's controls, captions and our card stay as they are.

## How it works
While on, one `<style id="own-pace-mirror">` in the page head holds `#movie_player video { transform:
scaleX(-1) !important; }`. A page rule, not an inline style on the `<video>`, because YouTube swaps its
`<video>` element, rewrites the video's inline style on resize, and keeps the same page when moving to
another video. The rule applies to whatever `<video>` is in the player now, also in fullscreen and in the
mini player. While off, the `<style>` is removed and nothing of ours is in the page.

The choice is one global setting in `chrome.storage.local` (`ownPace.mirror`, a boolean), off by default.

## Use
```ts
import { applySavedMirror, setAndSaveMirror, isMirrored } from "../features/mirror";

await applySavedMirror();      // once, when the content script starts
await setAndSaveMirror(true);  // from the card's switch
isMirrored();                  // to show the switch's state
```
`setMirror(on)` changes the page without saving; `loadMirror()` / `saveMirror(on)` only touch storage.

Not wired into `src/content/index.ts` yet and there is no button: a later wiring PR adds the switch to the card.

## Settings
`content.ts`: default (off), storage key, the `<style>` id and the video selector.

## Known limits
- Ads play in the same `<video>`, so they are flipped too while the mirror is on (their text reads backwards).
- If YouTube ever renamed `#movie_player`, the selector in `content.ts` is the one place to change.
