# Privacy policy, with the code behind each claim

This file has three parts:

1. **The policy** to host publicly and link from the store (copy the part between the lines; fill the two
   `[brackets]`).
2. **Where each claim is checked in the code**, for Rachel and for anyone reviewing the policy later.
3. **The store's "Data usage" answers** for the "Privacy practices" tab.

Checked 2026-12-03 against `main` at 0ba2e81. If code that sends data changes, update this file in the same PR.

---

## Unrush privacy policy

*Last updated: [date you publish it]*

Unrush is a Chrome extension that cuts YouTube follow-along workout videos into moves and plays your own edited
version. This policy explains what happens to your information when you use it.

**The short version:** Unrush has no server and no account. Everything you make in Unrush stays in your browser.
We (the makers of Unrush) never receive any of your data. If you choose to add your own Google Gemini API key,
public information about the video you are watching is sent to Google so Gemini can find the moves.

### What Unrush stores, and where

Unrush saves these things in your browser's extension storage (`chrome.storage.local`), on your computer only:

- the moves Unrush found for each video you switched it on for, so the next visit is instant;
- your edited version of a video (which moves you removed, repeated or reordered, and their speeds);
- your My Week sessions and the days you placed them on, with the video titles, channel names, lengths and
  links needed to show them;
- your settings, such as "Wait for me", the chime and the speed for new videos;
- your own API key, only if you choose to add one on the settings page.

This storage is not synced to your Google account and is not sent to us. Your API key is shown only by its last
four characters on the settings page and is never written to logs.

### What leaves your browser

**Without an API key (the default):** Unrush sends nothing anywhere except requests to YouTube itself, made from
the YouTube page you have open, to read the video's chapters, captions, details and preview pictures, and (for My
Week) the videos in a playlist you add. These are the same kinds of requests YouTube's own page makes. Requests
for captions and chapters are sent without your YouTube cookies. Requests to read a playlist you add to My Week
are sent with your YouTube cookies, so your own private playlists can be read; they go to YouTube only.

**With your own Gemini API key (optional):** when Unrush cuts a video, it sends to Google's Gemini API:

- the video's public YouTube link, its title, its channel name and its length;
- only if Google cannot use the link: YouTube's small preview pictures of the video and the video's captions.

Nothing about you (no name, email, account, history or location) is sent. Your key is sent to Google with each
request, because Google needs it to accept the request and to charge your account. Unrush asks Google not to
keep the request as a stored conversation. What Google does with the request is governed by Google's terms for
the Gemini API under your key (see Google's Gemini API terms; Google says it may use what is sent with unpaid,
free-tier keys to improve its products). Videos whose chapters already name every move are not sent at all, and
each video is sent only once: the result is remembered in your browser.

**With your own Anthropic API key (optional, older option):** if you add an Anthropic key and no Gemini key,
Unrush sends the video's title, its length and its captions to Anthropic's API to find the moves. Your key is
sent with the request. What Anthropic does with it is governed by Anthropic's terms for its API.

**Add to Google Calendar (only when you click it):** My Week can open Google Calendar with an event filled in:
the session's name, the date and time you chose, and the titles and YouTube links of its videos. Nothing is
saved until you save the event in Google Calendar yourself.

### What we never do

- We never receive, collect, sell or share your data. Unrush has no server, no analytics and no tracking.
- Unrush does not read your browsing history, other websites, your YouTube account details or your
  watch history.
- Unrush does not show ads.

### Deleting your data

- **Everything at once:** remove the extension (chrome://extensions → Unrush → Remove). Chrome deletes all of
  Unrush's storage with it.
- **Your API key:** open Unrush's settings page and click "Remove key".
- **A saved version of a video:** on the Unrush card, open "⋯" and choose "Remove saved preference".
- **My Week:** delete a session or remove a video on the My Week page.

Data already sent to Google or Anthropic with your own key is held under that company's terms; Unrush cannot
delete it there.

### Children

Unrush is not directed at children under 13 and collects no personal information from anyone.

### Changes

If this policy changes, the new version will be posted at this address with a new date. If Unrush ever starts
sending new kinds of data, it will say so in the extension before doing it.

### Contact

Questions: [contact email]

---

## Where each claim is checked in the code

| Claim | Code |
| --- | --- |
| No server, nothing sent to us | Every network call in `src/` goes to youtube.com, i.ytimg.com, generativelanguage.googleapis.com or api.anthropic.com (`grep -rn "fetch(" src`): `src/features/captions/index.ts`, `src/features/captions/timedtext.ts`, `src/features/moves/storyboard.ts`, `src/features/week/reader.ts`, `src/lib/gemini.ts`, `src/lib/ai.ts`. There is no other endpoint and no analytics library (`package.json` has dev dependencies only). |
| Stored in `chrome.storage.local`, not synced | All storage calls are `chrome.storage.local` (`grep -rn "chrome.storage" src`); none use `storage.sync`. List of what is stored: `permissions.md`. |
| Key shown by last four characters only | `src/options/content.ts`, `describeKey` |
| Key never logged | `src/lib/gemini.ts` (`askGemini`: "Status only. The response body and the request are never logged"); `src/lib/ai.ts` header comment. The opt-in debug traces print numbers only (`src/features/moves/moves.ts` `trace`, `src/features/captions/index.ts`, `src/features/playback/jump-meter.ts`). |
| Captions and chapters requested without cookies | `src/features/captions/index.ts` (`credentials: "omit"`), `src/features/captions/timedtext.ts` (`credentials: "omit"`) |
| Playlists read with cookies, to youtube.com only | `src/features/week/reader.ts` (`pageFetcher`, `credentials: "include"`); URLs in `src/features/week/content.ts` are all `https://www.youtube.com/…` |
| Gemini gets link, title, channel, length | `src/features/moves/gemini-cut.ts` (header comment; `run` → `fromVideo`: `geminiText.header(title, author, clock(duration))` plus the `https://www.youtube.com/watch?v=<id>` link) |
| Fallback: preview pictures and captions | `src/features/moves/gemini-cut.ts` `fromFrames`; pictures from `src/features/moves/storyboard.ts` (YouTube's storyboard sheets) |
| Key sent to Google with each request | `src/lib/gemini.ts` `buildGeminiRequest` (`x-goog-api-key` header) |
| Asks Google not to store the conversation | `src/lib/gemini.ts` `buildGeminiRequest` (`store: false`) |
| Videos with fine chapters not sent | `src/features/moves/moves.ts` `fineChapters` |
| Each video sent once, result remembered | `src/features/moves/cache.ts`; `src/features/moves/moves.ts` (a cached AI cut by the current method is final) |
| Anthropic gets title, length, captions | `src/features/moves/ai-moves.ts` `buildPrompt` (title, minutes, numbered caption lines; `videoId: ""` is not sent); called from `src/features/moves/moves.ts` `askAi` only when no Gemini key is saved |
| Gemini key preferred over Anthropic | `src/features/moves/moves.ts` (`gemini(...)` is tried first; the Anthropic path runs only if it returns nothing) and the options page text |
| Google Calendar link only on click, with session name, time, titles, links | `src/features/week/calendar.ts` |
| No history, other sites, account details | Manifest has only `storage` and one content-script match, `https://www.youtube.com/*` (`public/manifest.json`); no `history`, `tabs`, `cookies` or host permissions. |
| No ads | No ad code anywhere in `src/`. |
| Uninstall deletes everything | Chrome removes `chrome.storage.local` when an extension is removed (Chrome's documented behaviour). |
| "Remove key" | `public/options.html` (`gemini-remove`, `remove`), `src/options/options.ts` |
| "Remove saved preference" | `docs/DECISIONS.md` 2026-12-03 (save as preference); `src/features/edit/storage.ts` removes the entry |
| Delete session / remove video in My Week | `src/pages/home/my-week-content.ts` (`deleteSession`, `remove`) |

One claim is not in our code: the policy says Google "may use what is sent with unpaid, free-tier keys to
improve its products". That paraphrases Google's Gemini API terms as known on 2026-12-03 (not re-read online
for this PR); Rachel should re-read Google's current terms before publishing. The policy points users to Google
rather than promising anything on Google's behalf.

---

## The store's "Data usage" answers

The "Privacy practices" tab asks which kinds of user data the extension collects or uses. Google counts data as
"collected" when it is transmitted off the device, including to a third party, even at the user's request. Local
storage alone is not collection. Answers, chosen to be on the safe side (saying more than strictly needed is
fine; saying less is what gets extensions taken down):

| Category | Tick? | Why |
| --- | --- | --- |
| Personally identifiable information | No | Nothing about the person is read or sent. |
| Health information | No | Workout video edits are not health data; nothing about the person's body or health is recorded. (If the hidden practice log, `featureFlags.practiceLog`, is ever turned on, re-check: it still stays local, but re-read this row.) |
| Financial and payment information | No | |
| Authentication information | **Yes** | The user's own Gemini (or Anthropic) API key is stored locally and sent to the company that issued it with each request. It is a credential, so declare it. |
| Personal communications | No | |
| Location | No | |
| Web history | No | Unrush does not read the list of pages visited. The YouTube link of the video being cut is "website content", below. |
| User activity | No | No clicks, keystrokes or scrolling are recorded or sent. (Hidden practice log: same note as Health.) |
| Website content | **Yes** | With the user's key: the video's link, title, channel name, length, and in the fallback its preview pictures and captions, are sent to Google (or the title and captions to Anthropic). |

Then tick all three certifications (all true for Unrush):

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases.
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes.

Why the first one is true even though data goes to Google: sending it to the service the user chose, with the
user's own key, to provide the feature the user asked for, is an approved use ("to provide or improve the
single purpose"). Unrush transfers nothing for any other reason.

Privacy policy URL: the public address where the policy above is hosted (see `checklist.md`, step 3).
