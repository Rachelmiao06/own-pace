# Submitting FlowQ to the Chrome Web Store: Rachel's checklist

Step by step, in order. Done so far: the developer account and its $5 fee (Rachel, by 2026-12-06), the cut server
setup. Not done: the upload. Every step that
registers, pays or publishes is Rachel's to do herself. Written 2026-12-03; updated 2026-12-05 (cut server,
hosted privacy policy, new icon and promo tile).

Other files in this folder:
- `listing.md`: the text for the store listing (name, descriptions, category, single purpose).
- `permissions.md`: what to paste for each permission.
- `privacy-policy.md`: the policy to host, plus the "Data usage" answers.
- `risks.md`: what in the product could cause a rejection or a complaint, with recommendations.
- `icon-check.md` and `promo-tile-440x280.png`: the images.

## Before you start

1. **Merge the cut-server PR first** so `main` has the server route, and build the zip from `main`.
2. **Turn on billing for the Gemini key** in Google AI Studio before many testers arrive (the free tier's daily
   limit may be lower than the server's cap; check it on the key's page). Cost is about $0.0066 per new 5-minute piece, capped by
   `FLOWQ_ALL_DAILY` (default 500 pieces, about $3.30 a day).
3. **Unlisted or Private for the first testers** (step 7). Recommended: Unlisted.
4. Skim `risks.md`; nothing in it blocks an Unlisted test any more.

## 1. Create a developer account (one time, $5)

1. Pick the Google account that will own FlowQ. It cannot be moved to another account later without Google's
   help, so use one you will keep (a separate account just for publishing is common).
2. Turn on 2-Step Verification for that account (Google requires it to publish).
3. Go to the Chrome Web Store Developer Dashboard: https://chrome.google.com/webstore/devconsole
4. Accept the developer agreement and pay the **one-time US$5 registration fee** (you pay; card in your own
   browser).
5. In **Account**: set the publisher (display) name testers will see, add and verify a contact email.
6. **Trader or non-trader** (EU rule): a hobby project with no money involved is normally "non-trader". If you
   ever charge or advertise a business, it becomes "trader" and your address and phone become public. Choose
   what is true for you.

## 2. Build the zip

In this repo, on an up-to-date `main`:

```bash
git switch main && git pull
```

```bash
npm ci && npm run typecheck && npm run lint && npm test && npm run build
```

Zip the **contents** of `dist/` (so `manifest.json` sits at the top of the zip, not inside a `dist` folder):

```bash
cd dist && zip -r -X ../flowq-0.1.0.zip . -x '.*' && cd ..
```

Check it:

```bash
unzip -l flowq-0.1.0.zip | head -20
```

You should see `manifest.json`, `content.js`, `background.js`, `options.html`, `popup.html`, `home.html`,
`icons/`, `fonts/`. No `.map` files, no `.env`, no keys (the build never bundles a key: FlowQ's key lives only on
the server, and a user's own key is typed into the settings page). Keep the zip out of git (it is a build output).

Each later upload needs a **higher `version`** in `public/manifest.json` (0.1.0 → 0.1.1 → …). The store refuses
the same number twice.

Before uploading, load the same `dist/` in your own Chrome (chrome://extensions → Developer mode → Load unpacked)
and try one video, so the build you upload is one you have seen working.

## 3. Privacy policy (done)

Already hosted: **https://flowq-server.vercel.app/privacy** (served by the cut server from
`server/public/privacy.html`). Paste it in **Privacy practices → Privacy policy URL**. Contact in the policy is the
store's Support tab, so no personal email is published.

## 4. Create the item and upload

1. Dashboard → **Add new item** → upload `flowq-0.1.0.zip`.
2. If it complains about the manifest, fix it in a PR (it should not: the manifest is MV3 with valid icons).

## 5. Store listing tab

Copy from `listing.md`:

- Description: the detailed description.
- Category: Lifestyle → Well-being. Language: English (United States).
- **Store icon 128×128**: `public/icons/icon-128.png` (the heart-play icon).
- **Screenshots** (1280×800, at least 1, up to 5), already made by the demo session:
  - `docs/demo/store-shot-1-cutting.png`
  - `docs/demo/store-shot-2-ready.png`
  - `docs/demo/store-shot-3-drag.png`
  - `docs/demo/store-shot-4-edited.png`
  - `docs/demo/store-shot-5-first.png`
  - These five show the card on YouTube only, none of My Week. Another session is changing the YouTube card
    and turning My Week into a full-width planner (2026-12-03). After that lands, check the card shots still
    match, and consider swapping in one 1280×800 shot of the new My Week planner (the store allows 5,
    so it would replace the weakest).
- **Small promo tile 440×280**: `docs/store/promo-tile-440x280.png`.
- Marquee promo tile 1400×560: optional, only used if Google features the item. Skip.
- Promo video: optional, must be a YouTube address. Upload `docs/demo/fitq-demo-30s.mp4 (recorded under the old name FitQ; re-record before using)` to YouTube as
  Unlisted if you want it; otherwise skip.

## 6. Privacy practices tab

Copy from `listing.md` and `permissions.md` and `privacy-policy.md`:

- Single purpose description.
- Justification for `storage`, `activeTab` and host access `https://www.youtube.com/*`.
- Remote code: **No**.
- Data usage: tick **Authentication information**, **Location** and **Website content**, nothing else; tick the
  three certifications (reasons in `privacy-policy.md`).
- Privacy policy URL: https://flowq-server.vercel.app/privacy

## 7. Distribution: visibility

| Choice | Who can install | When |
| --- | --- | --- |
| **Unlisted (recommended for the first testers)** | Anyone with the store link. Not in search or categories. | Send the link to testers. Same review as Public. Switching to Public later may go through review again (the docs say every submission is reviewed the same way and don't promise a fast path; a few days, sometimes weeks). |
| Private | Only Google accounts you list as testers (by email, or a Google Group). | Stricter, but every tester must use the listed Google account in Chrome. |
| Public | Everyone; shows in search. | After testers are happy, the icon is final and the name is checked. |

Also in Distribution: regions = all; price = free (the store no longer sells extensions anyway).

Optional: on the final submit screen, untick "Publish automatically after review" if you want to press Publish
yourself once it is approved.

## 8. Submit for review

Press **Submit for review**. Expected wait: often a day or two, sometimes up to a few weeks; Google says most
items are reviewed within a few days. Narrow permissions like FlowQ's (only `storage` and one site) usually go
faster than extensions that ask for all sites. You get an email either way. If rejected, the email names the
policy; fix it in a PR, bump the version, upload again.

## 9. After approval

- Copy the store link and send it to testers.
- To update: bump `version` in `public/manifest.json`, build, zip, Package → Upload new package, submit again.
- Each update is reviewed again.

## Common rejection reasons for this kind of extension, and how FlowQ avoids them

| Reason | What reviewers look for | FlowQ |
| --- | --- | --- |
| **Using YouTube's brand** (trademark / impersonation) | "YouTube" in the name, a YouTube-like logo (red play button) in the icon or tile, a listing that looks official. | Name is "FlowQ" with no "YouTube". Icon and promo tile have no YouTube logo or red play shape. The description uses "YouTube" only to say where it works ("on YouTube"), which is allowed, and ends with "not affiliated with YouTube or Google". Screenshots show the YouTube page because that is where it runs, which is normal; YouTube's logo is small in the corner, not the focus. |
| **Unclear or multiple purposes** | A description that lists unrelated features, or a single-purpose statement that does not match what the code does. | One purpose: practising follow-along workout videos at your own pace. My Week is described as planning those same videos. Hidden features (music, sharing, classes) are off and not advertised. |
| **Asking for more permission than needed** | Host access to all sites, `tabs`, `history`, `webRequest` etc. without a clear need. | Only `storage`, `activeTab` and `https://www.youtube.com/*`. No host permissions at all. |
| **Privacy policy missing or not matching** | Data sent off the device (here FlowQ's server and Google) not disclosed, or "Data usage" boxes that contradict the code. | Policy names every destination and every field sent, with code references; the boxes declare the optional API key, the IP address and website content. |
| **Remote code** | Scripts loaded from a server, `eval`. | None; all code is in the zip. FlowQ's server returns only JSON data (a list of moves). |
| **Misleading description or screenshots** | Promises the product does not keep. | Description does not promise every video works; past the daily limit only the quick cut is made (`risks.md` item 1). |
| **Keyword stuffing** | Long lists of search words in the description. | None. |
| **Broken on review** | Reviewer installs and nothing visible happens. | The popup explains what to do on any page ("Open a follow-along video on YouTube to start"). Consider adding to the description which kind of video works best (one with chapters or a talking teacher). |
