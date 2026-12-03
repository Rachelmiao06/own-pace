import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Other sessions' git worktrees live under .claude/worktrees/; their tests are not this branch's.
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
