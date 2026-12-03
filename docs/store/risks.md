# What could cause a rejection or a complaint

Found while preparing the store listing, 2026-12-03, on `main` at 0ba2e81. No product code was changed for this
list; each item is a recommendation for its own PR, if Rachel wants it. Ordered by how much it matters for the
first Unlisted release.

**R** = could cause a store rejection. **C** = could cause user complaints or bad reviews.

## 1. The best cut needs a personal Gemini key most people will not have (C)

Without a key, moves come from the creator's chapters or a cut from the captions. A video with no chapters and
no talking (music-only HIIT, many dance videos) gets "couldn't read" and plays as usual. Store users will not
have a Gemini key, and getting one means a Google AI Studio account and a possible charge. Typical complaint:
"Doesn't work on my video" or "Wants an API key".

Recommendations:
- Keep the listing honest about it (it is: "Works without any account or key. Optional: … your own Google
  Gemini API key"). Add one line of which videos work best: "Works best with videos that have chapters or a
  teacher who talks you through the moves."
- For testers, tell them in the invite which videos to try, or give them a short guide to making a Gemini key.
- Later, product: a first-run screen that shows a good sample video; or a hosted cut so users need no key (that
  would mean a server, a key we pay for, and a bigger privacy policy: a separate decision).

## 2. The store icon is from the old look, and slightly too big (R, small)

`public/icons/icon-128.png` is the teal switch with a stick figure from the 2026-12-02 look. Since then the look
is white and near-black with the pink-to-blue timeline (`src/shared/tokens.css`), and stick figures were removed
everywhere (`docs/DECISIONS.md`, 2026-12-03 "No stick figures anywhere"). The drawing also fills 116 of 128
pixels wide, where the store asks for 96×96 artwork with 16 px of clear space around it. Not a usual rejection
reason, but the icon is the first thing testers see, and it will look cut off or crowded in the store.

Recommendation: redraw the icon set in the current look, within 96×96 (`scripts/make-icons.mjs` already draws
them; it needs new shapes and colours). Details in `icon-check.md`.

## 3. A second AI company on the settings page: the older Anthropic key (R, small; C)

The options page still has "Anthropic key (older, captions only)" (`public/options.html`, `src/lib/ai.ts`).
With an Anthropic key and no Gemini key, the video's title, length and captions go to Anthropic. It is disclosed
in the privacy policy, so it is not a rejection by itself, but it doubles what the policy and the data answers
must cover, and two key boxes confuse users ("which one do I need?").

Recommendation: before going Public, hide or remove the Anthropic section and its code path (a product PR), then
delete the Anthropic paragraph and table rows from `privacy-policy.md`. For an Unlisted test it can stay, since it
is disclosed.

## 4. YouTube's name and look (R if done wrong)

Currently fine: the name is "Unrush", the icon and tile have no YouTube logo, the description says "on YouTube".
Keep it that way:
- Never put "YouTube" in the name or in the first words of the summary as if it were the product.
- No red play button, YouTube red (#FF0000) or YouTube's logo in the icon, tile or screenshots' focus.
- Keep the line "not affiliated with, endorsed by or sponsored by YouTube or Google".
- The screenshots show YouTube's page and a creator's video (CC BY, credited in `docs/demo/README.md`). That is
  normal for an extension that runs on YouTube.

## 5. It depends on YouTube's internal page data (C)

Captions, chapters, video details and playlists are read from YouTube's own internal endpoints
(`youtubei/v1/player`, `browse`, timed text; `src/features/captions/`, `src/features/week/youtube-page.ts`).
YouTube changes these without notice, and when it does, cutting or importing stops working until Unrush is
updated. YouTube's terms also discourage automated access; the requests here are the same ones its page makes,
made from the user's own open page, so store reviewers rarely object, but it is a risk to know about.

Recommendation: nothing before release. After release, test on a few videos after any complaint first, and keep
`docs/qa/` checks handy for a quick fix release.

## 6. "Version" means two things (C, small)

The product calls an edited video "my version" in places (home page "My versions", the `ownPace.version.<id>`
store) and a "saved preference" in others (the card's "Save as preference", "Using your preference",
`docs/DECISIONS.md` 2026-12-03). The manifest's `version` (0.1.0) is a third meaning, shown in the store. Users
may not know a "version" and a "preference" are the same thing.

Recommendations:
- Pick one word in the interface (the newer "preference" or the older "my version") and use it on the card, the
  home page and in the listing. The listing currently says "your own version" (matching the manifest summary and
  the home page tagline).
- The extension `version` 0.1.0 is fine for a first test; every upload must raise it.

## 7. The name "Unrush" has not been checked (R later, not now)

`docs/DECISIONS.md` (2026-12-02) calls it a placeholder, not trademark-checked. Another product with the same
name in fitness or software could ask Google to take the listing down.

Recommendation: before Public, a quick search of the Chrome Web Store, app stores and a trademark database for
"Unrush".

## 8. Leftover debug and test code (fine as it is)

- Three opt-in console traces, each off unless the user sets a key in the YouTube page's `localStorage`:
  `unrush.debug` (`src/features/moves/moves.ts`, `src/features/captions/index.ts`) and `unrush:debugJumps`
  (`src/features/playback/jump-meter.ts`). They print counts and timings only, never names, captions or keys.
- One test switch: `localStorage["unrush.gemini"] = "frames"` forces the Gemini fallback.
- Hidden features shipped but off (`src/shared/flags.ts`): music, share, classes, practice log, hold longer. Their
  code is in the zip; they make no network calls (music is synthesised with Web Audio).

None of this breaks a store rule. Recommendation: leave them; if a feature flag is turned on later, re-check
`listing.md` (description) and `privacy-policy.md` (the practice log would add stored activity, still local).

## 9. My Week can open a YouTube tab in the background (C, small)

When importing on the My Week page with no YouTube tab open, Unrush opens youtube.com in a background tab, reads
through it and closes it (`src/pages/home/my-week.ts`, `askYouTube`). A user who notices a tab flash open may be
surprised. Recommendation: a small note near the import box ("Unrush opens YouTube in the background to read
it"), in a product PR.

## 10. No "erase everything" button (C, small)

Data is deleted by removing the extension, or item by item (key, saved preference, sessions). That is enough for
the store. Recommendation, later: a "Delete all Unrush data" button on the settings page.

## 11. Gemini's YouTube-link reading is a preview feature on Google's side (C)

`src/lib/gemini.ts` notes that giving Gemini a YouTube link is a preview feature. If Google changes or ends it,
the fallback (preview pictures and captions) is used, which is less accurate. Also `GEMINI_MODEL` will need
updating when Google retires the model. Recommendation: nothing now; watch for complaints from key users.
