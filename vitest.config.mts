import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the "@/..." import alias from tsconfig.json.
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Each test file runs in its own process: the reminder tests chdir
    // into a temp folder so lib/db.ts opens a throwaway dev.db there.
    pool: "forks",
  },
});
