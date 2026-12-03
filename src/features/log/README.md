# log

The practice log: each time you practise along with a video, one entry saying what, when, how long and how far you
got. Logic and storage only; nothing on YouTube calls it yet (the wiring session adds the call from the card).

## Use
```ts
import { recordPractice, readPractice, clearPractice } from "../features/log";

await recordPractice({
  videoId: "vNyJuQuuMC8",
  title: "Morning yoga flow",
  author: "Some creator",   // "" if YouTube gave none
  startedAt: Date.now(),    // ms since 1970, when the practice started
  minutes: 18,
  movesDone: 9,
  movesTotal: 12,
});
const log = await readPractice(); // newest first
await clearPractice();
```

## How it works
- One key in `chrome.storage.local`: `ownPace.practice`, holding `{ format: 1, entries: [...] }`. This computer
  only, no network, and it uses the extension's existing `storage` permission.
- Entries are kept newest first (by `startedAt`) and capped at `maxEntries` (200, in `content.ts`); the oldest go
  first.
- `recordPractice` tidies the entry (moves made whole, moves done never above the total, a missing author becomes
  "") and returns the log as saved. It throws if the entry is unusable (empty video id, no title, a negative or
  missing count) or storage fails. If reading the old log fails it throws before writing, so a hiccup never wipes
  the log.
- `readPractice` never throws: broken entries are skipped, a log of another format or shape reads as empty, and a
  storage failure reads as empty.
- Calls run one after another inside a page, so two practices recorded at the same moment do not overwrite each
  other. (Two different pages writing at the very same moment could still race; unlikely for a practice log.)

Covered by unit tests with `chrome.storage` faked (`storage.test.ts`). **Unverified:** real `chrome.storage.local`
in Chrome.

Issue: #16. Owner: Rachel.
