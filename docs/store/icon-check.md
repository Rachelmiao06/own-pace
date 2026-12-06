# Store images: icon check and promo tile

Checked 2026-12-03.

## 128×128 store icon: `public/icons/icon-128.png`

| Check | Result |
| --- | --- |
| Size and format | 128×128 PNG, RGBA with a transparent background. Passes. |
| All manifest sizes present | 16, 32, 48, 128 (`public/manifest.json` `icons`). Passes. |
| Store artwork area | The drawing spans x 6–122 and y 28–100 (116×72 px). Google asks for the artwork inside 96×96 with 16 px of clear space on each side, so it is 20 px too wide. **Does not follow the guideline** (not usually a rejection, but it looks crowded next to other icons). |
| Works on light and dark backgrounds | Dark ink outline around a teal track; readable on both. Passes. |
| No third-party branding | No YouTube logo or red play shape. Passes. |
| Matches the current look | **No.** It is the 2026-12-02 teal switch with a stick figure (`scripts/make-icons.mjs`). The look since 2026-12-03 is white, near-black and the pink-to-blue timeline (`src/shared/tokens.css`), and stick figures were removed from the product (`docs/DECISIONS.md`). |

Recommendation (a product PR, since `public/` is shared): redraw the icon set in the current look inside a 96×96
area, for example a near-black (`--op-text`) rounded square with a short pink-to-blue timeline bar and a
playhead dot, or a near-black switch with the gradient as its "on" track. Keep the 16 px version readable (one
bold shape, no figure). `scripts/make-icons.mjs` already draws the PNGs with no dependencies; it needs new
shapes and colours that match the tokens. Show Rachel two or three options as mockups first.

For the first Unlisted testers, the current icon is acceptable.

## 440×280 small promo tile: `promo-tile-440x280.png`

![Promo tile](promo-tile-440x280.png)

- 440×280 PNG, RGB, no transparency (the store wants a full tile).
- Only token colours, Geist and IBM Plex Mono (`promo-tile.html` links `src/shared/tokens.css` and
  `public/fonts/fonts.css`): the quiet grey surface, a white card, near-black text, the pale pink current row
  and the pink-to-blue timeline.
- Shows the product idea without YouTube's brand: a move list where one move is slowed to 0.75×, one is removed,
  and the timeline plays the rest.
- Text kept short ("FitQ", "Your own version of any follow-along video.", the home page's tagline) so it reads
  when the store shows the tile small.
- The move names are examples, not from a real video.
- It does not include the icon, because the current icon is the old look (above). When the icon is redrawn,
  the tile can show it next to the name.

### How the tile was made

Rendered from `promo-tile.html` with headless Chrome at 2× and scaled down for smooth edges:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=2 --window-size=440,280 --screenshot=tile2x.png "file://$PWD/docs/store/promo-tile.html"
```

```bash
python3 -c "from PIL import Image; Image.open('tile2x.png').convert('RGB').resize((440,280), Image.LANCZOS).save('docs/store/promo-tile-440x280.png', optimize=True)"
```

## Other image sizes the store asks for

| Image | Size | File |
| --- | --- | --- |
| Screenshots (1–5) | 1280×800 (or 640×400) | `docs/store/screenshots/1-split-into-moves.png` … `5-open-on-phone.png`, all 1280×800 RGB PNG, checked with `sips` |
| Marquee promo tile (optional) | 1400×560 | Not made; only used if Google features the item |
| Promo video (optional) | A YouTube link | `docs/demo/fitq-demo-30s.mp4 (recorded under the old name FitQ; re-record before using)` would need uploading to YouTube first |
