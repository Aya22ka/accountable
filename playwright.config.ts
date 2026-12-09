import { defineConfig } from "@playwright/test";

// Test ports, so the tests can run while the app is open on 8000 and 5173.
export const BACKEND_PORT = 8100;
export const FRONTEND_PORT = 5180;
export const RESTART_BACKEND_PORT = 8101;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    locale: "en-GB",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      // A fresh database in the system temp folder, deleted when the backend stops.
      command: `node scripts/e2e-db.mjs serve --port ${BACKEND_PORT}`,
      url: `http://127.0.0.1:${BACKEND_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: "npm run dev --workspace frontend -- --bypass-lock",
      url: `http://127.0.0.1:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ACCOUNTABLE_FRONTEND_PORT: String(FRONTEND_PORT),
        ACCOUNTABLE_BACKEND_PORT: String(BACKEND_PORT),
        ACCOUNTABLE_NO_OPEN: "1",
      },
    },
  ],
});
