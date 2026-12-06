# Privacy policy: where it lives, the code behind each claim, and the store's "Data usage" answers

**The policy is hosted at https://flowq-server.vercel.app/privacy** (source: `server/public/privacy.html`, deployed
with the cut server). Paste that address in the dashboard: Privacy practices → Privacy policy URL. Contact in the
policy is the store's Support tab, so no personal email is published.

Rewritten 2026-12-05 for the cut server (`docs/DECISIONS.md`, 2026-12-05 cut server). If code that sends data
changes, update the page and this file in the same PR, then `cd server && vercel deploy --prod`.

## Where each claim is checked in the code

| Claim | Code |
| --- | --- |
| No account, never asks who you are | No sign-in anywhere in `src/`; the only id is the random install number below. |
| Stored in `chrome.storage.local`, not synced | Every storage call is `chrome.storage.local` (`grep -rn "chrome.storage" src`); none use `storage.sync`. What is stored: `permissions.md`. |
| Random install number, used only for the daily limit | `src/lib/flowq-server.ts` (`installId`, `crypto.randomUUID()`, key `ownPace.installId`); sent as `x-flowq-install` by `src/lib/gemini.ts` `buildGeminiRequest`; counted in `server/core.ts` `handle` (`fitq:cap:install:…`). |
| To YouTube: chapters, captions, details, preview pictures, playlists | `src/features/captions/index.ts`, `src/features/captions/timedtext.ts` (`credentials: "omit"`), `src/features/moves/storyboard.ts`, `src/features/week/reader.ts` (`credentials: "include"`, youtube.com only). |
| To FlowQ's server: link, title, channel, length, instructions | `src/features/moves/gemini-cut.ts` `run` → `fromVideo` (`geminiText.header(title, author, clock(duration))` plus the watch link), sent by `src/lib/gemini.ts` to `FLOWQ_SERVER_URL` when no key is saved. |
| Server uses the address only for a daily count, hashed, gone within two days | `server/core.ts` `handle`: `fitq:cap:ip:${await shortHash(clientIp(req))}:${day}`, expiry `ttl` = 2 days. The address is not stored anywhere else and not logged by FlowQ's code. |
| Vercel request logs | Vercel's own platform logging; not FlowQ code. |
| Server sends to Gemini with FlowQ's key; Google never gets the install number or address | `server/core.ts` `checkBody` rebuilds the body from the checked fields only; `handle` sends only `content-type` and `x-goog-api-key` to Google. |
| Answers kept per video piece, shared, 180 days | `server/core.ts` `cacheKey` (model, prompt hash, video id, piece; no user data) and `defaultSettings.keepSeconds`. |
| Videos with fine chapters not sent | `src/features/moves/moves.ts` `fineChapters`. |
| Own Gemini key goes straight to Google, never to FlowQ's server | `src/lib/gemini.ts` `buildGeminiRequest` (`apiKey` set → Google's URL with `x-goog-api-key`; no key → FlowQ's server with no key header). |
| With own key: preview pictures and captions if Google refuses the link | `src/features/moves/gemini-cut.ts` `fromFrames` (only when `args.apiKey` is set). |
| Anthropic not used by this version | `src/features/moves/moves.ts` `gemini`: returns true whenever `deps.serverUrl` is set, so the Anthropic route (`askAi`) never runs while `FLOWQ_SERVER_URL` is not empty. |
| Google Calendar link only on click | `src/features/week/calendar.ts`. |
| No analytics, tracking or ads | No such code in `src/` or `server/`; `package.json` has dev dependencies only. |
| No history, other sites, account details | `public/manifest.json`: `storage`, `activeTab`, one content-script match `https://www.youtube.com/*`; no `history`, `tabs`, `cookies` or host permissions. |
| Uninstall deletes everything local | Chrome removes `chrome.storage.local` with the extension (documented behaviour). |
| "Remove key", "Remove saved preference", My Week delete | `src/options/options.ts`; `src/features/edit/storage.ts`; `src/pages/home/my-week-content.ts`. |

Not checked in our code: what Google does with requests under the Gemini API terms. The page points to Google's
terms rather than promising anything for Google. If Rachel's key is on the free tier, Google's terms allow it to
use what is sent to improve its products; that is only public video information and FlowQ's instructions.

## The store's "Data usage" answers

Google counts data as "collected" when it leaves the device, including to the developer's own server. Local
storage alone is not collection. Chosen to be on the safe side (saying more is fine; saying less gets extensions
taken down):

| Category | Tick? | Why |
| --- | --- | --- |
| Personally identifiable information | No | No name, email, address or ID is read or sent. The install number is random and linked to nobody. |
| Health information | No | Workout edits are not health data; nothing about the person's body is recorded. |
| Financial and payment information | No | |
| Authentication information | **Yes** | Only if the user adds their own Gemini key: it is stored locally and sent to Google with each request. |
| Personal communications | No | |
| Location | **Yes** | The store lists IP address under Location. FlowQ's server uses the address, hashed, to count a daily limit and drops it within two days. |
| Web history | No | FlowQ does not read the list of pages visited. |
| User activity | No | No clicks, keystrokes or scrolling are recorded or sent. |
| Website content | **Yes** | The video's link, title, channel name and length go to FlowQ's server and on to Google (with an own key: to Google directly, plus preview pictures and captions in the fallback). |

Tick all three certifications (all true): no selling or transferring outside approved uses; no use unrelated to
the single purpose; no creditworthiness or lending use. Sending video information to FlowQ's server and Google to
find the moves is the single purpose itself.
