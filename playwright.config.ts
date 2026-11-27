import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against a production build (`next build && next start`) backed by
 * a throwaway PGlite database, so it needs no external services.
 * Set E2E_BASE_URL to run the same suite against any deployment instead.
 */
const PORT = 3100;
const externalBaseUrl = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: externalBaseUrl ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: `rm -rf .data/e2e && npx next build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}/login`,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
        env: {
          PGLITE_DATA_DIR: ".data/e2e",
          SESSION_SECRET: "e2e-only-secret-e2e-only-secret-123",
        },
      },
});
