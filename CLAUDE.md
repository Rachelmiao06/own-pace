# FitQ

Chrome extension (Manifest V3) for YouTube follow-along workout videos: splits a video into moves and pauses
after each one. Spec: `docs/SPEC.md`. Decisions: `docs/DECISIONS.md`.

## Stack
TypeScript, esbuild, one content script on youtube.com. No framework. One small backend: `server/`, a Vercel
function that has Gemini cut videos with Rachel's key (see `server/README.md`).

## Commands
- `npm run build`: builds into `dist/` (load `dist/` in chrome://extensions, "Load unpacked").
- `npm run dev`: rebuilds on save. After a rebuild, reload the extension and the YouTube tab.
- `npm run typecheck` and `npm run lint`: run both before saying something works.

## Folders
- `src/content/index.ts`: entry point, stays thin. It assembles features and holds no feature logic.
- `src/features/<name>/`: one folder per feature (captions, moves, panel, playback). A feature never edits
  another feature's folder; it imports from `src/shared/` instead.
- `src/shared/`: types and design tokens used by more than one feature. SHARED.
- `src/lib/`: one file per outside tool (for example `ai.ts` when AI is added). SHARED.
- `public/`: `manifest.json` and icons, copied into `dist/` as they are. SHARED.
- `server/`: the FitQ cut server (Vercel project `flowq-server`, deployed from `server/` with `vercel deploy --prod`). Its key lives only in
  Vercel's settings. SHARED.
- Text, timings and settings live in the feature's `content.ts`, not inside logic.
- Colours, fonts and radius only from `src/shared/tokens.css`. No typed-in colours.

Shared files: `src/content/index.ts`, `src/shared/*`, `src/lib/*`, `server/*`, `public/manifest.json`, `package.json`,
`CLAUDE.md`, `.github/*`. Say so before touching one.

## Standing rules
- Check which branch you are on before editing. Never build features directly on main.
- One feature = one folder in `src/features/` = one branch = one PR.
- After every meaningful change that works, commit with a descriptive message.
- When a task is done: pull main into the branch, push, open a PR from the template with screenshots and
  `Closes #n`. Never merge without Rachel's yes.
- Never commit `.env` or any key. Keys go in `.env.local`; names go in `.env.example`. A key must never be
  bundled into the extension, because anyone can read an extension's files.
- Never publish to the Chrome Web Store or register anything without Rachel's explicit go-ahead.
- Ask for the fewest permissions in `manifest.json`; say why before adding one.
- Label anything not tested in real Chrome as unverified.
- Record any decision a later session might undo in `docs/DECISIONS.md`.
- Test only in headless, muted Chrome. Never open a visible window or a tab in Rachel's own Chrome. When she says she will test (我要测试), stop after the build and give her the steps.
