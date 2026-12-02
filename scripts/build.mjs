// Builds the extension into dist/. Load dist/ in chrome://extensions (Load unpacked).
import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("public", "dist", { recursive: true });

const options = {
  entryPoints: ["src/content/index.ts"],
  bundle: true,
  format: "iife",
  target: "chrome120",
  outfile: "dist/content.js",
  loader: { ".css": "text" },
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
