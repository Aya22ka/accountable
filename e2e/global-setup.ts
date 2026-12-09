// Starts the servers for the end-to-end tests: one backend per Playwright worker, each on a fresh database file, and
// one Vite dev server that sends each worker's /api requests to that worker's backend. Returns the teardown.
import type { FullConfig } from "@playwright/test";
import { FRONTEND_PORT, workerBackendPort } from "../playwright.config";
// @ts-expect-error plain JavaScript module
import { clearOldFiles, freshDbFile, removeDbFiles, startBackend, startFrontend, stopBackend, stopFrontend } from "../scripts/e2e-db.mjs";

export default async function globalSetup(config: FullConfig) {
  clearOldFiles();
  const ports = Array.from({ length: config.workers }, (_, i) => workerBackendPort(i));
  const backends = await Promise.all(ports.map((port) => startBackend({ port, dbFile: freshDbFile(`worker-${port}`) })));
  const frontend = await startFrontend({ port: FRONTEND_PORT, backendPorts: ports });
  // Load the app once, so Vite has prepared it before the first test opens a page.
  await fetch(`http://127.0.0.1:${FRONTEND_PORT}/src/main.tsx`);

  return async () => {
    await stopFrontend(frontend);
    await Promise.all(backends.map((backend: { dbFile: string }) => stopBackend(backend)));
    // Windows may still hold the files for a moment; clearOldFiles removes any left at the next run.
    for (const backend of backends) removeDbFiles(backend.dbFile);
  };
}
