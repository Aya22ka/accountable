// Criterion 2: changes survive a backend restart. Runs against a backend of its own on port 8101.
import { test, expect, dialog } from "./fixtures";
import { RESTART_BACKEND_PORT } from "../playwright.config";
// @ts-expect-error plain JavaScript module
import { freshDbFile, startBackend, stopBackend, removeDbFiles } from "../scripts/e2e-db.mjs";

const backendUrl = `http://127.0.0.1:${RESTART_BACKEND_PORT}`;

test("a new record survives a restart, and a reset brings the sample data back", async ({ page }) => {
  test.setTimeout(120_000);
  const dbFile = freshDbFile("restart");
  let backend = await startBackend({ port: RESTART_BACKEND_PORT, dbFile });
  try {
    // The app talks to the restart backend instead of the shared one.
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: backendUrl + url.pathname + url.search });
      await route.fulfill({ response });
    });

    await page.goto("/organizations");
    await page.getByRole("button", { name: "Add organization" }).click();
    await dialog(page).getByLabel(/^Name/).fill("Survives Restart Ltd");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page)).toBeHidden();

    await stopBackend(backend);
    backend = await startBackend({ port: RESTART_BACKEND_PORT, dbFile });

    await page.reload();
    await page.getByLabel("Search organizations").fill("survives restart");
    await expect(page.getByRole("link", { name: "Survives Restart Ltd" })).toBeVisible();

    // The reset endpoint runs the same code as `npm run seed`.
    const reset = await page.request.post(`${backendUrl}/api/test/reset`);
    expect(reset.ok()).toBe(true);
    await page.reload();
    await expect(page.getByText('No organizations match "survives restart"')).toBeVisible();
    const organizations = await (await page.request.get(`${backendUrl}/api/organizations`)).json();
    expect(organizations).toHaveLength(15);
  } finally {
    await stopBackend(backend);
    removeDbFiles(dbFile);
  }
});
