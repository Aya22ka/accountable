import { test, expect } from "./fixtures";

// Criterion 1.
test("the app opens on the dashboard and every section has sample data", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname !== "127.0.0.1" && url.protocol !== "data:") outside.push(request.url());
  });

  await page.goto("/");
  await expect(page).toHaveTitle("Accountable");
  const sections = page.getByRole("navigation", { name: "Sections" });
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(page.getByTestId("tile-revenue-won").getByTestId("tile-value")).not.toHaveText("$0 USD");
  await expect(page.getByTestId("tile-open-pipeline").getByTestId("tile-value")).not.toHaveText("$0 USD");
  await expect(page.getByTestId("recent-entry")).toHaveCount(10);
  await expect(page.getByTestId("overdue").getByTestId("follow-up").first()).toBeVisible();
  await expect(page.getByTestId("coming-up").getByTestId("follow-up").first()).toBeVisible();

  await sections.getByRole("link", { name: "Pipeline" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
  for (const stage of ["new", "qualified", "proposal", "negotiation", "won", "lost"]) {
    await expect(page.getByTestId(`column-${stage}`).getByTestId("deal-card").first()).toBeVisible();
  }

  for (const [link, table] of [
    ["Deals", "Deals"],
    ["Contacts", "Contacts"],
    ["Organizations", "Organizations"],
  ]) {
    await sections.getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1, name: link })).toBeVisible();
    await expect(page.getByRole("table", { name: table }).locator("tbody tr").first()).toBeVisible();
    await expect(page.getByTestId("table-count")).toContainText(/^1–\d+ of \d+/);
  }

  const health = await page.request.get("/api/health");
  expect(await health.json()).toEqual({ status: "ok" });
  expect(outside, "requests outside 127.0.0.1").toEqual([]);
});
