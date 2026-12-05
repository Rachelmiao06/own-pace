# FlowQ

Make any workout video yours.

The video waits for me, I do not chase the video.

A Chrome extension for YouTube follow-along yoga and workout videos. It splits a video into moves, pauses just
before each move ends, and waits until you say "next".

Status: version 1 is wired together. It has been tried on a real YouTube video by running the built script inside
the page, but NOT yet as a loaded extension in Chrome, and the AI move list has never been run with a real key.

## Try it
1. `npm install` then `npm run build`
2. Open `chrome://extensions`, switch on "Developer mode", click "Load unpacked", choose the `dist` folder.
3. Open a yoga video with captions, for example https://www.youtube.com/watch?v=vNyJuQuuMC8.
   A small "Start FlowQ" pill appears at the top right. Click it; the panel opens with the list of moves.
   ("Off" in the panel stops the pauses for this video.)
4. Let it play. The video pauses just before the first move ends and the panel shows "Holding".

After a rebuild, click the reload arrow on the extension's card and reload the YouTube tab.

## Keys
- **Space**: next, during a hold. While a move is playing Space is YouTube's own pause/play (to skip ahead, click Next or a move in the list).
- **A** or **Shift + Left arrow**: again (replay the current move from its start).
- Keys are left alone while you type in the search box or a comment.
- Clicking a move in the list jumps to it. "Hide" shrinks the panel to a small pill.

## Where the moves come from
The line under the panel's title says which one was used.
1. **AI**, only if you saved an Anthropic API key (see below) and the video has captions.
2. **Chapters**: the creator's, or the ones YouTube generates itself. Needs 3 or more.
3. **A rough guess** from phrases like "next" and "other side". Expect mistakes.

## Options page (optional AI key)
1. In `chrome://extensions`, find FlowQ, click "Details", then "Extension options".
2. Paste an Anthropic API key and click "Save key". Only its last four characters are shown afterwards.
3. Reload the YouTube tab.

The key stays on this computer (`chrome.storage.local`) and is sent only to Anthropic, together with the video's
title and captions. "Remove key" deletes it. Without a key the extension still works.

## Permissions
- `storage`: to keep the optional key. Nothing else is stored.
- Runs only on `https://www.youtube.com/*`.

## Commands
`npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (`npm run dev` rebuilds on save).

## Not verified yet
Loading as a real extension, the options page, the AI call, ads, the chime and voice, theater mode and
fullscreen (the panel is now moved inside the player in fullscreen; not tried in Chrome). FlowQ starts off on
every video: click the "Start FlowQ" pill. Each feature's README lists its own.
