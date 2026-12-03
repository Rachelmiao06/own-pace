// Builds the extension into dist/. Load dist/ in chrome://extensions (Load unpacked).
import { build, context } from "esbuild";
import { cp, mkdir, readFile, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("public", "dist", { recursive: true });
// The options page links the same tokens the card uses (one source: src/shared/tokens.css).
await cp("src/shared/tokens.css", "dist/tokens.css");

// DM Sans, inlined into content.js as data URLs, so the manifest needs no web_accessible_resources.
// The files (and their licence, OFL.txt) live in public/fonts/ and are also copied into dist/fonts/.
// Until they are there, the module exports empty strings and the card falls back to the system font.
const FONT_FILES = { regular: "public/fonts/dm-sans-latin-400-normal.woff2", bold: "public/fonts/dm-sans-latin-700-normal.woff2" };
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

// content.js runs on YouTube pages; options.js runs on the options page (public/options.html).
const options = {
  entryPoints: { content: "src/content/index.ts", options: "src/options/options.ts" },
  bundle: true,
  format: "iife",
  target: "chrome120",
  outdir: "dist",
  loader: { ".css": "text" },
  logLevel: "info",
  plugins: [fontsPlugin],
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
