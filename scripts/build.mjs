// Builds the extension into dist/. Load dist/ in chrome://extensions (Load unpacked).
import { build, context } from "esbuild";
import { cp, mkdir, readFile, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("public", "dist", { recursive: true });
// The options and home pages link the same tokens the card uses (one source: src/shared/tokens.css).
await cp("src/shared/tokens.css", "dist/tokens.css");

// Geist and IBM Plex Mono, inlined into content.js as data URLs, so the manifest needs no web_accessible_resources
// and YouTube's page makes no font request. The files (and their licences) live in public/fonts/ and are also
// copied into dist/fonts/ for the extension's own pages. A missing file gives "", and the card falls back to the
// system font.
const FONT_FILES = {
  regular: "public/fonts/geist-latin-400-normal.woff2",
  semi: "public/fonts/geist-latin-600-normal.woff2",
  bold: "public/fonts/geist-latin-700-normal.woff2",
  mono: "public/fonts/ibm-plex-mono-latin-500-normal.woff2",
};
const fontsPlugin = {
  name: "unrush-fonts",
  setup(b) {
    b.onResolve({ filter: /^unrush:fonts$/ }, () => ({ path: "unrush:fonts", namespace: "unrush-fonts" }));
    b.onLoad({ filter: /.*/, namespace: "unrush-fonts" }, async () => {
      const urls = {};
      for (const [weight, file] of Object.entries(FONT_FILES)) {
        const bytes = await readFile(file).catch(() => null);
        urls[weight] = bytes ? `data:font/woff2;base64,${bytes.toString("base64")}` : "";
      }
      return { contents: `export default ${JSON.stringify(urls)};`, loader: "js", watchFiles: Object.values(FONT_FILES) };
    });
  },
};

// content.js runs on YouTube pages; options.js runs on the options page (public/options.html); home.js runs on the
// home page (public/home.html); week.js runs in My Week, the weekly planner (public/week.html); popup.js runs in the toolbar icon's popup (public/popup.html);
// background.js is the service worker that opens My Week from the card and the popup.
const options = {
  entryPoints: {
    content: "src/content/index.ts",
    options: "src/options/options.ts",
    home: "src/pages/home/home.ts",
    popup: "src/pages/popup/popup.ts",
    week: "src/pages/week/week.ts",
    background: "src/background/background.ts",
  },
  bundle: true,
  format: "iife",
  target: "chrome120",
  outdir: "dist",
  // Images imported from code (the loading animation) are inlined as data URLs, like the fonts: no web_accessible_resources.
  loader: { ".css": "text", ".webp": "dataurl" },
  logLevel: "info",
  plugins: [fontsPlugin],
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
