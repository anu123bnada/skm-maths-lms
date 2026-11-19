import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.ts"],
    // Database tests boot an in-process Postgres (PGlite) and apply every migration.
    testTimeout: 60_000,
    // Each DB test file boots its own Postgres (PGlite, ~150 MB). Unbounded workers crashed
    // machines running several agents at once, so cap them.
    maxWorkers: 3,
    hookTimeout: 120_000,
  },
});
