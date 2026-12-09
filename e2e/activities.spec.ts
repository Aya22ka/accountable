// Criterion 5.
import { test, expect, dialog, choose, type Page } from "./fixtures";

async function logActivity(page: Page, type: "Note" | "Call" | "Email", description: string, followUp?: string) {
  await page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "Log activity" }).click();
  const form = dialog(page);
  await choose(form, page, /^Type/, type);
  await form.getByLabel(/^Description/).fill(description);
  if (followUp) await form.getByLabel(/^Follow-up date/).fill(followUp);
  await form.getByRole("button", { name: "Log activity" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByTestId("toast-success").last()).toHaveText(/Activity logged/);
}

const entries = (page: Page) => page.getByTestId("timeline-entry");

test("log a note, a call and an email on a contact; they appear newest first", async ({ page, api }) => {
  const contacts = await api.get<{ id: number; name: string }[]>("/api/contacts");
  const contact = contacts[0];
  await page.goto(`/contacts/${contact.id}`);
  await logActivity(page, "Note", "Prefers mornings");
  await logActivity(page, "Call", "Called about the renewal");
  await logActivity(page, "Email", "Sent the contract");
  await expect(entries(page).nth(0)).toContainText("Sent the contract");
  await expect(entries(page).nth(1)).toContainText("Called about the renewal");
  await expect(entries(page).nth(2)).toContainText("Prefers mornings");
  await page.reload();
  await expect(entries(page).nth(0)).toContainText("Sent the contract");
  const timeline = await api.get(`/api/contacts/${contact.id}/timeline?offset=0`);
  expect(timeline.entries.slice(0, 3).map((e: any) => e.kind)).toEqual(["email", "call", "note"]);
});

test("an activity on a deal shows on the main contact's timeline, and a stage change adds its entry", async ({ page, api }) => {
  const deals = await api.get<{ id: number; stage: string; contact_id: number | null; contact_name: string }[]>("/api/deals");
  const deal = deals.find((d) => d.stage === "new" && d.contact_id)!;
  await page.goto(`/deals/${deal.id}`);
  await logActivity(page, "Call", "Discovery call with the team");
  await logActivity(page, "Note", "Budget confirmed");
  await logActivity(page, "Email", "Sent the deck");
  await expect(entries(page).nth(0)).toContainText("Sent the deck");

  await choose(page, page, "Stage", "Qualified");
  await expect(entries(page).nth(0)).toContainText("Moved from New to Qualified");
  await expect(entries(page).nth(1)).toContainText("Sent the deck");

  await page.getByRole("link", { name: deal.contact_name }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: deal.contact_name })).toBeVisible();
  await expect(page.getByTestId("timeline-entry").filter({ hasText: "Discovery call with the team" })).toHaveCount(1);
});

test("a follow-up shows in the record's open follow-ups until it's marked done", async ({ page, api }) => {
  const today = (await api.get<{ today: string }>("/api/today")).today;
  const inTwoDays = new Date(`${today}T12:00:00Z`);
  inTwoDays.setUTCDate(inTwoDays.getUTCDate() + 2);
  const due = inTwoDays.toISOString().slice(0, 10);

  const contacts = await api.get<{ id: number }[]>("/api/contacts");
  const contact = await api.get(`/api/contacts/${contacts[1].id}`);
  await page.goto(`/contacts/${contact.id}`);
  const open = page.locator("#open-follow-ups").getByTestId("follow-up");
  await expect(open).toHaveCount(contact.open_follow_ups.length);

  await logActivity(page, "Call", "Chase the signed order form", due);
  const row = open.filter({ hasText: "Chase the signed order form" });
  await expect(row).toBeVisible();
  await expect(row).toContainText(inTwoDays.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));

  await row.getByRole("checkbox", { name: 'Mark "Chase the signed order form" done' }).click();
  await expect(page.getByTestId("toast-success").last()).toHaveText(/Follow-up done/);
  await expect(row).toHaveCount(0);
  const saved = await api.get(`/api/contacts/${contact.id}`);
  expect(saved.open_follow_ups.map((f: any) => f.text)).not.toContain("Chase the signed order form");
});

test("editing and deleting an activity; automatic entries can't be edited", async ({ page, api }) => {
  const deals = await api.get<{ id: number; stage: string }[]>("/api/deals");
  const deal = deals.find((d) => d.stage === "proposal")!;
  await page.goto(`/deals/${deal.id}`);
  await logActivity(page, "Note", "Draft note");

  await page.getByRole("button", { name: 'Actions for "Draft note"' }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await dialog(page).getByLabel(/^Description/).fill("Final note");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(entries(page).nth(0)).toContainText("Final note");

  // Automatic entries have no Edit or Delete
  await expect(entries(page).filter({ hasText: "Moved from" }).first().getByRole("button")).toHaveCount(0);

  await page.getByRole("button", { name: 'Actions for "Final note"' }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(entries(page).filter({ hasText: "Final note" })).toHaveCount(0);
});

test("follow-ups show on the dashboard as coming up or overdue until marked done", async ({ page, api }) => {
  const today = (await api.get<{ today: string }>("/api/today")).today;
  const shift = (days: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const contacts = await api.get<{ id: number; name: string }[]>("/api/contacts");
  const deals = await api.get<{ id: number; name: string; stage: string }[]>("/api/deals");
  const deal = deals.find((d) => d.stage === "proposal")!;

  await page.goto(`/contacts/${contacts[2].id}`);
  await logActivity(page, "Call", "Ring back about the quote", shift(3));
  await logActivity(page, "Note", "Plan the annual review", shift(10));
  await page.goto(`/deals/${deal.id}`);
  await logActivity(page, "Email", "Send the overdue proposal", shift(-2));

  await page.goto("/");
  const comingUp = page.getByTestId("coming-up").getByTestId("follow-up").filter({ hasText: "Ring back about the quote" });
  const overdue = page.getByTestId("overdue").getByTestId("follow-up").filter({ hasText: "Send the overdue proposal" });
  await expect(comingUp).toBeVisible();
  await expect(comingUp.getByRole("link", { name: contacts[2].name })).toBeVisible();
  await expect(overdue).toBeVisible();
  await expect(overdue).toContainText("2 days overdue");
  await expect(overdue.getByRole("link", { name: deal.name })).toBeVisible();
  // Later than 7 days ahead isn't shown yet
  await expect(page.getByTestId("follow-up").filter({ hasText: "Plan the annual review" })).toHaveCount(0);

  await overdue.getByRole("checkbox").click();
  await expect(page.getByTestId("toast-success").last()).toHaveText(/Follow-up done/);
  await expect(overdue).toHaveCount(0);
  await comingUp.getByRole("checkbox").click();
  await expect(comingUp).toHaveCount(0);

  // Still on the record's timeline, marked done
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByTestId("timeline-entry").filter({ hasText: "Send the overdue proposal" })).toContainText("done");
});
