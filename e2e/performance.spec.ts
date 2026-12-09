// Criterion 9 (NFR-1), with 3,000 records of each kind: search, sort and paging in under 100 ms, the pipeline and the
// dashboard open in under a second, and a move on the board shows at once. Times are taken inside the page, from the
// action to the screen showing its result, so Playwright's own delays don't count.
import { formatMoneyShort } from "../frontend/src/lib/format";
import { test, expect, type Page } from "./fixtures";

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/api/test/reset?size=large");
  expect(reset.ok()).toBe(true);
});

/** Runs `act` inside the page and resolves with the milliseconds until `done` is true, checked every frame. */
async function timeInPage(page: Page, act: string, done: string): Promise<number> {
  return page.evaluate(
    ([act, done]) =>
      new Promise<number>((resolve, reject) => {
        const t0 = performance.now();
        new Function(act)();
        const check = () => {
          if (new Function(`return (${done})`)()) resolve(performance.now() - t0);
          else if (performance.now() - t0 > 10_000) reject(new Error(`not done: ${done}`));
          else requestAnimationFrame(check);
        };
        check();
      }),
    [act, done],
  );
}

const count = `document.querySelector("[data-testid=table-count]").textContent`;
const firstName = `document.querySelector("table tbody tr td").textContent`;

test("search, sort and paging the deals table each take under 100 ms", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByTestId("table-count")).toHaveText(/of 3,0\d\d$/);

  const all = await page.getByTestId("table-count").innerText();
  const search = await timeInPage(
    page,
    `const input = document.querySelector("input[type=search]");
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "deal 12");
     input.dispatchEvent(new Event("input", { bubbles: true }));`,
    `${count} !== ${JSON.stringify(all)}`,
  );
  await page.getByLabel("Search deals").fill("");
  await expect(page.getByTestId("table-count")).toHaveText(all);

  const before = await page.locator("table tbody tr td").first().innerText();
  const sort = await timeInPage(
    page,
    `[...document.querySelectorAll("thead button")].find((b) => b.textContent.startsWith("Value")).click();`,
    `${firstName} !== ${JSON.stringify(before)}`,
  );

  const page1 = await page.getByTestId("table-count").innerText();
  const paging = await timeInPage(
    page,
    `[...document.querySelectorAll("button")].find((b) => b.textContent === "Next").click();`,
    `${count} !== ${JSON.stringify(page1)}`,
  );

  test.info().annotations.push({ type: "timings", description: `search ${search.toFixed(0)} ms, sort ${sort.toFixed(0)} ms, paging ${paging.toFixed(0)} ms` });
  expect(search, "search").toBeLessThan(100);
  expect(sort, "sort").toBeLessThan(100);
  expect(paging, "paging").toBeLessThan(100);
});

test("the pipeline and the dashboard open in under a second, and a move shows at once", async ({ page }) => {
  await page.goto("/contacts");
  await expect(page.getByTestId("table-count")).toBeVisible();

  const pipeline = await timeInPage(
    page,
    `[...document.querySelectorAll("nav a")].find((a) => a.textContent === "Pipeline").click();`,
    `document.querySelectorAll("[data-testid=deal-card]").length > 0`,
  );

  const name = await page.getByTestId("column-new").getByTestId("deal-card").locator("h3").first().innerText();
  await page.getByRole("button", { name: `Move ${name}` }).click();
  await expect(page.getByRole("menuitem", { name: "Negotiation" })).toBeVisible();
  const move = await timeInPage(
    page,
    `[...document.querySelectorAll("[role=menuitem]")].find((i) => i.textContent === "Negotiation").click();`,
    `[...document.querySelectorAll("[data-testid=column-negotiation] [data-testid=deal-card] h3")].some((h) => h.textContent === ${JSON.stringify(name)})`,
  );

  const dashboard = await timeInPage(
    page,
    `[...document.querySelectorAll("nav a")].find((a) => a.textContent === "Dashboard").click();`,
    `document.querySelectorAll("[data-testid=tile-value]").length === 4 && document.querySelector("[data-testid=recent-entry]") !== null`,
  );

  test.info().annotations.push({ type: "timings", description: `pipeline ${pipeline.toFixed(0)} ms, move ${move.toFixed(0)} ms, dashboard ${dashboard.toFixed(0)} ms` });
  expect(pipeline, "pipeline opens").toBeLessThan(1000);
  // "Feels instant": the moved card is in its new column within a few frames, before the server replies.
  expect(move, "move shows").toBeLessThan(150);
  expect(dashboard, "dashboard opens").toBeLessThan(1000);
});

test("a long pipeline column shows its first 25 cards, then more on request, with totals for all", async ({ page, api }) => {
  const deals = (await api.get<{ deals: { stage: string; value: number }[] }>("/api/pipeline")).deals.filter((d) => d.stage === "new");
  expect(deals.length).toBeGreaterThan(75);
  await page.goto("/pipeline");
  const column = page.getByTestId("column-new");
  await expect(column.getByTestId("deal-card")).toHaveCount(25);
  await expect(column.getByTestId("column-count")).toContainText(String(deals.length));
  // Column headings show money short, with "USD" (spec 4.7).
  await expect(column.getByTestId("column-totals")).toContainText(`${formatMoneyShort(deals.reduce((s, d) => s + d.value, 0))} USD`);
  await column.getByRole("button", { name: `Show more (${deals.length - 25} more)` }).click();
  await expect(column.getByTestId("deal-card")).toHaveCount(75);
});
