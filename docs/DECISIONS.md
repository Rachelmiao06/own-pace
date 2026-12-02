# Decisions
One line per decision: date, what, why.

- 2026-12-02: Chrome extension, not a hosted web page. YouTube's official API only returns captions for videos you own, and unofficial fetchers are reported to get blocked on cloud servers (from web search, unverified); an extension reads the page the user already has open.
- 2026-12-02: Plain TypeScript + esbuild, no Next.js, Tailwind or shadcn/ui. The product is one content script on youtube.com, not a website; fewer parts means fewer things to break.
- 2026-12-02: The panel lives in a shadow root with its own tokens (`src/shared/tokens.css`), so YouTube's styles and ours cannot affect each other.
- 2026-12-02: No Vercel. An extension has no site to deploy; "shipping" is loading `dist/` in Chrome, later the Chrome Web Store (only with Rachel's go-ahead).
