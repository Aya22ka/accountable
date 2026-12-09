import { test, expect, dialog, rows, columnTexts } from "./fixtures";

const byName = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });

test("add, search, sort, edit and delete an organization, each change surviving a reload", async ({ page, api }) => {
  await page.goto("/organizations");

  // Add
  await page.getByRole("button", { name: "Add organization" }).click();
  const form = dialog(page);
  await form.getByLabel(/^Name/).fill("Zephyr Robotics");
  await form.getByLabel("Website").fill("https://zephyr-robotics.example");
  await form.getByLabel(/^Industry/).fill("Robotics");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("toast-success")).toHaveText(/Organization saved/);
  await expect(form).toBeHidden();

  // Search, ignoring case; the search survives a reload
  await page.getByLabel("Search organizations").fill("zephyr");
  await expect(rows(page, "Organizations")).toHaveCount(1);
  await expect(page.getByTestId("table-count")).toHaveText("1–1 of 1");
  await page.reload();
  await expect(page.getByLabel("Search organizations")).toHaveValue("zephyr");
  await expect(rows(page, "Organizations").first()).toContainText("Zephyr Robotics");
  await expect(rows(page, "Organizations").first()).toContainText("Robotics");

  // Edit
  await page.getByRole("button", { name: "Edit Zephyr Robotics" }).click();
  await form.getByLabel(/^Industry/).fill("Automation");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(rows(page, "Organizations").first()).toContainText("Automation");

  // Delete
  await page.getByRole("button", { name: "Delete Zephyr Robotics" }).click();
  await expect(page.getByRole("alertdialog", { name: "Delete Zephyr Robotics?" })).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("toast-success")).toHaveText(/Organization deleted/);
  await expect(page.getByText('No organizations match "zephyr"')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No organizations match "zephyr"')).toBeVisible();
  const all = await api.get<{ name: string }[]>("/api/organizations");
  expect(all.map((o) => o.name)).not.toContain("Zephyr Robotics");
});

test("sorting by name and by last activity", async ({ page, api }) => {
  const all = await api.get<{ name: string; last_activity_at: string | null }[]>("/api/organizations");
  await page.goto("/organizations");

  const names = await columnTexts(page, "Organizations", 0);
  expect(names).toEqual([...names].sort(byName));

  await page.getByRole("button", { name: /^Name/ }).click();
  await expect(page.getByRole("columnheader", { name: /^Name/ })).toHaveAttribute("aria-sort", "descending");
  const reversed = await columnTexts(page, "Organizations", 0);
  expect(reversed).toEqual([...reversed].sort(byName).reverse());

  await page.getByRole("button", { name: /^Last activity/ }).click();
  await expect(page).toHaveURL(/sort=-last_activity/);
  await expect(page.getByRole("columnheader", { name: /^Last activity/ })).toHaveAttribute("aria-sort", "descending");
  const latest = [...all].filter((o) => o.last_activity_at).sort((a, b) => b.last_activity_at!.localeCompare(a.last_activity_at!));
  expect((await columnTexts(page, "Organizations", 0)).slice(0, 3)).toEqual(latest.slice(0, 3).map((o) => o.name));

  // The sort survives a reload
  await page.reload();
  expect((await columnTexts(page, "Organizations", 0))[0]).toBe(latest[0].name);
});

test("the organization page links its contacts and deals, with one timeline and its open follow-ups", async ({ page, api }) => {
  const list = await api.get<{ id: number; contact_count: number; open_deal_count: number }[]>("/api/organizations");
  const chosen = list.find((o) => o.contact_count > 1 && o.open_deal_count > 0)!;
  const org = await api.get(`/api/organizations/${chosen.id}`);
  const timeline = await api.get(`/api/organizations/${chosen.id}/timeline`);

  await page.goto("/organizations");
  await page.getByLabel("Search organizations").fill(org.name);
  await rows(page, "Organizations").first().getByRole("link", { name: org.name }).click();
  await expect(page).toHaveURL(`/organizations/${org.id}`);
  await expect(page.getByRole("heading", { level: 1, name: org.name })).toBeVisible();

  for (const contact of org.contacts) {
    await expect(page.getByRole("link", { name: contact.name, exact: true }).first()).toHaveAttribute("href", `/contacts/${contact.id}`);
  }
  for (const deal of org.deals) {
    await expect(page.getByRole("link", { name: deal.name, exact: true }).first()).toHaveAttribute("href", `/deals/${deal.id}`);
  }

  // One timeline across the organization's contacts and deals
  await expect(page.getByText(`${timeline.total} entries, newest first`)).toBeVisible();
  const shown = Math.min(timeline.total, 25);
  await expect(page.getByTestId("timeline-entry")).toHaveCount(shown);
  const firstTexts = timeline.entries.slice(0, 3).map((e: { text: string }) => e.text);
  for (const [i, text] of firstTexts.entries()) {
    await expect(page.getByTestId("timeline-entry").nth(i)).toContainText(text);
  }
  if (timeline.total > 25) {
    await page.getByRole("button", { name: /^Show more/ }).click();
    await expect(page.getByTestId("timeline-entry")).toHaveCount(Math.min(timeline.total, 50));
  }

  // Open follow-ups
  const followUps = page.locator("#open-follow-ups").getByTestId("follow-up");
  await expect(followUps).toHaveCount(org.open_follow_ups.length);

  // A contact link leads to the contact
  await page.getByRole("link", { name: org.contacts[0].name, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: org.contacts[0].name })).toBeVisible();
  await expect(page.getByRole("link", { name: org.name }).first()).toHaveAttribute("href", `/organizations/${org.id}`);
});
