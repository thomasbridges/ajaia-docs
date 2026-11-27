import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: {
      // Each integration test file gets its own in-memory Postgres (PGlite).
      PGLITE_DATA_DIR: "memory://",
      SESSION_SECRET: "test-secret-test-secret-test-secret",
    },
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
