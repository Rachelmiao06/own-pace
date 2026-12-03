// Reads keys from .env.local (this checkout first, then the main checkout when run from a worktree) or the
// shell. Keys are never printed, logged or written anywhere.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ROOT } from "./youtube.mjs";

function folders() {
  const here = join(ROOT, "../../..");
  const out = [here];
  try {
    // In a worktree, the shared .git folder sits inside the main checkout.
    const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: here }).toString().trim();
    out.push(dirname(common));
  } catch { /* not a git checkout: only this folder */ }
  return out;
}

export function key(...names) {
  for (const name of names) if (process.env[name]) return process.env[name];
  for (const folder of folders()) {
    let text;
    try { text = readFileSync(join(folder, ".env.local"), "utf8"); } catch { continue; }
    for (const name of names) {
      const match = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*["']?([^"'\\s#]+)`, "m").exec(text);
      if (match) return match[1];
    }
  }
  return null;
}
