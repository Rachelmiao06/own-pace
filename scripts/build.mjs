// Builds the extension into dist/. Load dist/ in chrome://extensions (Load unpacked).
import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("public", "dist", { recursive: true });

// content.js runs on YouTube pages; options.js runs on the options page (public/options.html);
// session.js runs on the "Build my session" page (public/session.html).
const options = {
  entryPoints: {
    content: "src/content/index.ts",
    options: "src/options/options.ts",
    session: "src/session-page/session.ts",
  },
  bundle: true,
  format: "iife",
  target: "chrome120",
  outdir: "dist",
  loader: { ".css": "text" },
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
