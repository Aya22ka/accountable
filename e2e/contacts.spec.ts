import { test, expect, dialog, rows, columnTexts, choose, pick } from "./fixtures";

test("add, search, edit and delete a contact, each change surviving a reload", async ({ page, api }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  const form = dialog(page);
  await form.getByLabel(/^Name/).fill("Imogen Vance");
  await form.getByLabel("Email").fill("imogen@kestrel-labs.example");
  await form.getByLabel("Job title").fill("Head of Ops");
  await pick(form, page, "Organization", "Kestrel Labs");
  await expect(form.getByLabel(/^Status/)).toHaveText(/Lead/);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();

  await page.getByLabel("Search contacts").fill("IMOGEN");
  await expect(rows(page, "Contacts")).toHaveCount(1);
  await page.reload();
  const row = rows(page, "Contacts").first();
  await expect(row).toContainText("Imogen Vance");
  await expect(row).toContainText("Kestrel Labs");
  await expect(row).toContainText("Lead");

  // Search covers the organization column too
  await page.getByLabel("Search contacts").fill("kestrel labs");
  await expect(rows(page, "Contacts").filter({ hasText: "Imogen Vance" })).toHaveCount(1);

  await page.getByRole("button", { name: "Edit Imogen Vance" }).click();
  await choose(form, page, /^Status/, "Qualified");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(rows(page, "Contacts").filter({ hasText: "Imogen Vance" })).toContainText("Qualified");

  await page.getByRole("button", { name: "Delete Imogen Vance" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows(page, "Contacts").filter({ hasText: "Imogen Vance" })).toHaveCount(0);
  await page.reload();
  await expect(rows(page, "Contacts").filter({ hasText: "Imogen Vance" })).toHaveCount(0);
  const all = await api.get<{ name: string }[]>("/api/contacts");
  expect(all.map((c) => c.name)).not.toContain("Imogen Vance");
});

test("the status filter works and survives a reload", async ({ page, api }) => {
  const all = await api.get<{ status: string }[]>("/api/contacts");
  const customers = all.filter((c) => c.status === "customer").length;
  await page.goto("/contacts");
  await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Customers" }).click();
  await expect(page).toHaveURL(/status=customer/);
  await expect(page.getByTestId("table-count")).toHaveText(`1–${customers} of ${customers}`);
  expect(new Set(await columnTexts(page, "Contacts", 5))).toEqual(new Set(["Customer"]));

  await page.reload();
  await expect(page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Customers" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("table-count")).toHaveText(`1–${customers} of ${customers}`);

  await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByTestId("table-count")).toHaveText(`1–${Math.min(all.length, 50)} of ${all.length}`);
});

test("last activity appears, sorts newest first, and contacts without any go last", async ({ page, api }) => {
  const all = await api.get<{ name: string; last_activity_at: string | null }[]>("/api/contacts");
  const withActivity = all.filter((c) => c.last_activity_at).sort((a, b) => b.last_activity_at!.localeCompare(a.last_activity_at!));
  await page.goto("/contacts");
  await page.getByRole("button", { name: /^Last activity/ }).click();
  await expect(page.getByRole("columnheader", { name: /^Last activity/ })).toHaveAttribute("aria-sort", "descending");
  expect((await columnTexts(page, "Contacts", 0)).slice(0, 3)).toEqual(withActivity.slice(0, 3).map((c) => c.name));
  // Contacts without a last activity go last, in both directions
  const missing = all.length - withActivity.length;
  for (const direction of ["descending", "ascending"]) {
    if (direction === "ascending") await page.getByRole("button", { name: /^Last activity/ }).click();
    await expect(page.getByRole("columnheader", { name: /^Last activity/ })).toHaveAttribute("aria-sort", direction);
    const dates = await columnTexts(page, "Contacts", 6);
    expect(dates.slice(dates.length - missing).every((d) => d === "–")).toBe(true);
    expect(dates.slice(0, dates.length - missing).every((d) => d !== "–")).toBe(true);
  }
});

test("the contact page links their organization and deals", async ({ page, api }) => {
  const all = await api.get<{ id: number; organization_id: number | null }[]>("/api/contacts");
  let contact: any;
  for (const c of all.filter((c) => c.organization_id)) {
    contact = await api.get(`/api/contacts/${c.id}`);
    if (contact.deals.length > 0) break;
  }
  await page.goto(`/contacts/${contact.id}`);
  await expect(page.getByRole("heading", { level: 1, name: contact.name })).toBeVisible();
  await expect(page.getByRole("link", { name: contact.organization_name }).first()).toHaveAttribute("href", `/organizations/${contact.organization_id}`);
  for (const deal of contact.deals) {
    await expect(page.getByRole("link", { name: deal.name, exact: true }).first()).toHaveAttribute("href", `/deals/${deal.id}`);
  }
  await expect(page.locator("#open-follow-ups").getByTestId("follow-up")).toHaveCount(contact.open_follow_ups.length);
});
