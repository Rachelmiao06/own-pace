// Guards the single source of design values: colours live only in src/shared/tokens.css, and every
// --op-* name used anywhere is one that tokens.css defines.
import { describe, expect, it } from "vitest";

// Node's file system, loaded without @types/node (this project has none): only what is used here.
interface Fs {
  readFileSync(path: string, encoding: "utf8"): string;
  readdirSync(path: string, options: { recursive: true }): string[];
  statSync(path: string): { isFile(): boolean };
}
const fsName = "node:fs";
const fs = (await import(/* @vite-ignore */ fsName)) as Fs;
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();

const TOKENS = "src/shared/tokens.css";
const THIS_FILE = "src/shared/tokens.test.ts";
/** Files that cannot hold a written colour: fonts and images. */
const BINARY = /\.(woff2?|png|jpe?g|webp|ico|mp3|ogg)$/i;

const sources = ["src", "public"]
  .flatMap((dir) => fs.readdirSync(`${root}/${dir}`, { recursive: true }).map((name) => `${dir}/${name}`))
  .filter((path) => !BINARY.test(path) && path !== THIS_FILE && fs.statSync(`${root}/${path}`).isFile());
const text = (path: string): string => fs.readFileSync(`${root}/${path}`, "utf8");

// Built from parts so this file never matches itself.
const HEX = new RegExp("#" + "[0-9a-fA-F]{3,8}\\b");
const FUNC = new RegExp("\\b(rgba?|hsla?)" + "\\(");

describe("design tokens", () => {
  it("reads the files it guards", () => {
    expect(sources).toContain(TOKENS);
    expect(sources).toContain("public/options.html");
    expect(sources).toContain("src/features/panel/panel-v2.css");
    expect(text(TOKENS)).toContain("--op-accent:");
  });

  it("has no hex, rgb() or hsl() colour outside tokens.css", () => {
    const offenders = sources
      .filter((path) => path !== TOKENS)
      .flatMap((path) =>
        text(path)
          .split("\n")
          .map((line, i) => ({ path, line: i + 1, text: line }))
          .filter(({ text }) => HEX.test(text) || FUNC.test(text)),
      )
      .map(({ path, line, text }) => `${path}:${line}: ${text.trim()}`);
    expect(offenders).toEqual([]);
  });

  it("uses only token names that tokens.css defines", () => {
    const defined = new Set([...text(TOKENS).matchAll(/(--op-[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = sources.flatMap((path) =>
      [...text(path).matchAll(/var\((--op-[\w-]+)/g)].map((m) => `${path}: ${m[1]}`),
    );
    expect(used.filter((entry) => !defined.has(entry.split(": ")[1]))).toEqual([]);
  });
});
