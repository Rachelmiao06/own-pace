# Building FlowQ

## Run it from source

```bash
npm install
```

```bash
npm run build
```

1. Open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and pick the `dist` folder.
3. Open a workout video on YouTube and switch FlowQ on.

`npm run dev` rebuilds on save. After a rebuild, click ↻ on FlowQ in `chrome://extensions` and reload the YouTube tab.

## Before you say it works

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

Then try it in a real Chrome. Anything only tested headless is marked *unverified* in its PR.

## Repo map

| Folder | What lives there |
| --- | --- |
| `src/content/index.ts` | Entry point on YouTube. Assembles features; no feature logic. |
| `src/features/<name>/` | One folder per feature, each with a README: `panel` (the card), `moves` (the cut), `playback`, `edit`, `week`, `classes` (routines), `play` (phone links), `captions`, `mirror`, `music`, `log`. |
| `src/pages/` | Extension pages: `week` (My Week and Library), `home`, `popup`, and `play` (the phone page at fitq.app/play). |
| `src/shared/` | Types and design tokens (`tokens.css`: the only place for colours, fonts and radius). |
| `src/lib/` | One file per outside tool: Gemini, the cut server, QR codes. |
| `server/` | The FlowQ cut server on Vercel. See [server/README.md](server/README.md). |
| `public/` | `manifest.json`, icons, page HTML. |
| `docs/` | [SPEC.md](docs/SPEC.md), [DECISIONS.md](docs/DECISIONS.md), `store/` (Chrome Web Store), `demo/`, `evals/` and `qa/` (journey tests). |
| `scripts/evals/` | Headless walkers that replay user journeys and write traces. |

## How changes are made

- One feature = one folder = one branch = one pull request.
- Text, timings and settings live in the feature's `content.ts`, not inside logic.
- Colours, fonts and radius come only from `src/shared/tokens.css`.
- Keys never go into the extension (anyone can read its files). The Gemini key lives only in Vercel's settings.
- Ask for the fewest permissions; say why before adding one.
- Record any decision a later change might undo in `docs/DECISIONS.md`.

The full working rules are in [CLAUDE.md](CLAUDE.md).

## Release

The store zip and listing steps: [docs/store/checklist.md](docs/store/checklist.md).
