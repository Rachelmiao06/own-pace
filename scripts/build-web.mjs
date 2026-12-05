// Builds the phone play page into dist-web/play/, a folder that can be hosted on its own as a plain static site.
// Separate from the extension's build (scripts/build.mjs into dist/), which it does not touch.
//   node scripts/build-web.mjs            build once
//   node scripts/build-web.mjs --watch    rebuild on save
//   node scripts/build-web.mjs --serve    build, then serve dist-web/ on this computer's Wi-Fi address (port 8787),
//                                         so a phone on the same network can open it. Only for trying it out.
import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join, normalize } from "node:path";

const watch = process.argv.includes("--watch");
const serve = process.argv.includes("--serve");
const OUT = "dist-web/play";
const PORT = 8787;

await rm("dist-web", { recursive: true, force: true });
await mkdir(`${OUT}/fonts`, { recursive: true });
await cp("src/pages/play/index.html", `${OUT}/index.html`);
await cp("src/shared/tokens.css", `${OUT}/tokens.css`);
for (const file of [
  "fonts.css",
  "geist-latin-400-normal.woff2",
  "geist-latin-600-normal.woff2",
  "geist-latin-700-normal.woff2",
  "ibm-plex-mono-latin-500-normal.woff2",
  "OFL-Geist.txt",
  "OFL-IBM-Plex-Mono.txt",
]) {
  await cp(`public/fonts/${file}`, `${OUT}/fonts/${file}`);
}
// The rest of the site from web/: the redirect pages (/ and the /t/ test link), the calendar feed function (api/),
// its package.json, vercel.json (the /feed/<id>.ics address) and .vercelignore. dist-web/ is the folder to deploy.
await cp("web", "dist-web", { recursive: true, filter: (src) => !src.endsWith(".test.js") });
await cp("public/icons/icon-32.png", `${OUT}/icon-32.png`);
await cp("public/icons/icon-128.png", `${OUT}/icon-128.png`);

const options = {
  entryPoints: { play: "src/pages/play/play.ts" },
  bundle: true,
  format: "iife",
  // Phones: Safari on iOS 15 and later, Chrome on Android.
  target: ["safari15", "chrome100"],
  outdir: OUT,
  minify: !watch,
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}

if (serve) {
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".txt": "text/plain; charset=utf-8" };
  createServer((req, res) => {
    let path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
    if (path.endsWith("/")) path += "index.html";
    const file = join("dist-web", path);
    try {
      if (!statSync(file).isFile()) throw new Error();
    } catch {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    createReadStream(file).pipe(res);
  }).listen(PORT, "0.0.0.0", () => {
    const addresses = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal);
    for (const a of addresses) console.log(`Play page: http://${a.address}:${PORT}/play/`);
  });
}
