import { test, expect, dialog, rows, columnTexts, choose, pick } from "./fixtures";

test("add, search, sort, edit and delete a deal, each change surviving a reload", async ({ page, api }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const form = dialog(page);
  await form.getByLabel(/^Name/).fill("Zephyr warehouse robots");
  await pick(form, page, "Organization", "Kestrel Labs");
  await choose(form, page, /^Stage/, "Proposal");
  await expect(form.getByLabel(/^Probability of close/)).toHaveValue("50");
  await form.getByLabel(/^Value in USD/).fill("250,000");
  await form.getByLabel(/^Close date/).fill("2027-02-15");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();

  await page.getByLabel("Search deals").fill("zephyr");
  await expect(rows(page, "Deals")).toHaveCount(1);
  await page.reload();
  const row = rows(page, "Deals").first();
  await expect(row).toContainText("Zephyr warehouse robots");
  await expect(row).toContainText("Kestrel Labs");
  await expect(row).toContainText("Proposal");
  await expect(row).toContainText("$250,000");
  await expect(row).toContainText("50%");
  await expect(row).toContainText("$125,000");
  await expect(row).toContainText("15 Feb 2027");

  // Changing the stage sets its usual probability
  await page.getByRole("button", { name: "Edit Zephyr warehouse robots" }).click();
  await choose(form, page, /^Stage/, "Negotiation");
  await expect(form.getByLabel(/^Probability of close/)).toHaveValue("75");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(rows(page, "Deals").first()).toContainText("Negotiation");
  await expect(rows(page, "Deals").first()).toContainText("75%");

  // Search finds deals by stage name too
  await page.getByLabel("Search deals").fill("negotiation");
  await expect(rows(page, "Deals").filter({ hasText: "Zephyr warehouse robots" })).toHaveCount(1);

  await page.getByRole("button", { name: "Delete Zephyr warehouse robots" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows(page, "Deals").filter({ hasText: "Zephyr warehouse robots" })).toHaveCount(0);
  await page.reload();
  await expect(rows(page, "Deals").filter({ hasText: "Zephyr warehouse robots" })).toHaveCount(0);
  const all = await api.get<{ name: string }[]>("/api/deals");
  expect(all.map((d) => d.name)).not.toContain("Zephyr warehouse robots");
});

test("sorting by value, and late deals show the badge", async ({ page, api }) => {
  const all = await api.get<{ name: string; value: number; late: boolean }[]>("/api/deals");
  await page.goto("/deals");
  await page.getByRole("button", { name: /^Value/ }).click();
  await expect(page.getByRole("columnheader", { name: /^Value/ })).toHaveAttribute("aria-sort", "descending");
  const values = (await columnTexts(page, "Deals", 4)).map((v) => Number(v.replace(/[$,]/g, "")));
  expect(values[0]).toBe(Math.max(...all.map((d) => d.value)));
  expect(values).toEqual([...values].sort((a, b) => b - a));

  const late = all.filter((d) => d.late);
  expect(late.length).toBeGreaterThan(0);
  await page.getByLabel("Search deals").fill(late[0].name);
  await expect(rows(page, "Deals").first().getByText("Late", { exact: true })).toBeVisible();
  const onTime = all.find((d) => !d.late)!;
  await page.getByLabel("Search deals").fill(onTime.name);
  await expect(rows(page, "Deals").filter({ hasText: onTime.name }).getByText("Late", { exact: true })).toHaveCount(0);
});

test("the deal page: stage selector, expected revenue and links", async ({ page, api }) => {
  const all = await api.get<{ id: number; stage: string; contact_id: number | null; organization_id: number | null }[]>("/api/deals");
  const chosen = all.find((d) => d.stage === "qualified" && d.contact_id && d.organization_id)!;
  const deal = await api.get(`/api/deals/${chosen.id}`);
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();
  await expect(page.getByRole("link", { name: deal.organization_name }).first()).toHaveAttribute("href", `/organizations/${deal.organization_id}`);
  await expect(page.getByRole("link", { name: deal.contact_name }).first()).toHaveAttribute("href", `/contacts/${deal.contact_id}`);

  await choose(page, page, "Stage", "Proposal");
  await expect(page.getByTestId("toast-success")).toHaveText(/Moved to Proposal/);
  const expected = Math.floor((deal.value * 50 + 50) / 100);
  await expect(page.getByText("50%", { exact: true })).toBeVisible();
  await expect(page.getByText(`$${expected.toLocaleString("en-US")} USD`).first()).toBeVisible();
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Moved from Qualified to Proposal");

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Stage" })).toHaveText(/Proposal/);
  const saved = await api.get(`/api/deals/${deal.id}`);
  expect(saved).toMatchObject({ stage: "proposal", probability: 50 });
});
