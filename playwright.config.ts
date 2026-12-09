import os from "node:os";
import { defineConfig } from "@playwright/test";

// Test ports, so the tests can run while the app is open on 8000 and 5173.
export const FRONTEND_PORT = 5180;
export const RESTART_BACKEND_PORT = 8101;
/** Each worker has a backend and database of its own (e2e/global-setup.ts): worker 0 on 8110, worker 1 on 8111… */
export const workerBackendPort = (parallelIndex: number) => 8110 + parallelIndex;

// Every test resets its worker's data, so tests run side by side. ACCOUNTABLE_E2E_WORKERS=1 runs them one at a time.
const WORKERS = Number(process.env.ACCOUNTABLE_E2E_WORKERS) || Math.max(1, Math.min(6, Math.floor(os.cpus().length / 3)));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: WORKERS,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: "test-results",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    locale: "en-GB",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "app", testIgnore: /performance\.spec\.ts/ },
    {
      // The timing tests run last and on their own, one at a time, so other tests don't slow what they measure.
      // (If a test in "app" fails, Playwright skips these.)
      name: "timing",
      testMatch: /performance\.spec\.ts/,
      fullyParallel: false,
      dependencies: ["app"],
    },
  ],
});
