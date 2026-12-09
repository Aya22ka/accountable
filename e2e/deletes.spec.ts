import { test, expect, type Page } from "./fixtures";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function openDelete(page: Page, path: string, name: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const question = page.getByRole("alertdialog", { name: `Delete ${name}?` });
  await expect(question).toBeVisible();
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  return question;
}

test("deleting an organization keeps its contacts and deals; Cancel changes nothing", async ({ page, api }) => {
  const list = await api.get<{ id: number; name: string; contact_count: number; open_deal_count: number }[]>("/api/organizations");
  const chosen = list.find((o) => o.contact_count > 0 && o.open_deal_count > 0)!;
  const org = await api.get(`/api/organizations/${chosen.id}`);

  let question = await openDelete(page, `/organizations/${org.id}`, org.name);
  await expect(question.getByTestId("delete-consequences")).toHaveText(
    `Its ${plural(org.contacts.length, "contact")} and ${plural(org.deals.length, "deal")} will be kept and will no longer belong to an organization.`,
  );
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toBeHidden();
  expect((await api.get(`/api/organizations/${org.id}`)).contacts).toHaveLength(org.contacts.length);

  question = await openDelete(page, `/organizations/${org.id}`, org.name);
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/organizations");
  await expect(page.getByTestId("toast-success")).toHaveText(/Organization deleted/);
  expect((await page.request.get(`/api/organizations/${org.id}`)).status()).toBe(404);
  for (const contact of org.contacts) {
    expect(await api.get(`/api/contacts/${contact.id}`)).toMatchObject({ organization_id: null });
  }
  for (const deal of org.deals) {
    expect(await api.get(`/api/deals/${deal.id}`)).toMatchObject({ organization_id: null });
  }
});

test("deleting a contact keeps their deals, keeps activities on a deal, and removes the rest", async ({ page, api }) => {
  const contacts = await api.get<{ id: number; status: string }[]>("/api/contacts");
  let contact: any;
  let impact: any;
  for (const c of contacts.filter((c) => c.status === "customer")) {
    impact = await api.get(`/api/contacts/${c.id}/delete-impact`);
    if (impact.deals_kept && impact.activities_deleted && impact.activities_kept) {
      contact = await api.get(`/api/contacts/${c.id}`);
      break;
    }
  }
  expect(contact, "a contact with deals and both kinds of activity").toBeTruthy();
  const timeline = await api.get(`/api/contacts/${contact.id}/timeline?offset=0`);
  const onDeal = timeline.entries.find((e: any) => e.source === "activity" && e.deal_id);

  const question = await openDelete(page, `/contacts/${contact.id}`, contact.name);
  const consequences = question.getByTestId("delete-consequences");
  await expect(consequences).toContainText(`Their ${plural(impact.deals_kept, "deal")} will be kept and will no longer have a main contact.`);
  await expect(consequences).toContainText(`${plural(impact.activities_deleted, "activity", "activities")} logged only on them will be deleted.`);
  await expect(consequences).toContainText(`${plural(impact.activities_kept, "activity", "activities")} also linked to a deal will stay on the deal.`);
  await expect(consequences).toContainText(`"Became a customer"`);
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/contacts");

  expect((await page.request.get(`/api/contacts/${contact.id}`)).status()).toBe(404);
  for (const deal of contact.deals) {
    expect(await api.get(`/api/deals/${deal.id}`)).toMatchObject({ contact_id: null });
  }
  expect((await page.request.get(`/api/activities/${onDeal.id}`)).ok()).toBe(true);
  const dealTimeline = await api.get(`/api/deals/${onDeal.deal_id}/timeline?offset=0`);
  expect(dealTimeline.entries.map((e: any) => e.key)).toContain(onDeal.key);
});

test("deleting a deal removes its stage changes and deal-only activities, keeping the rest on the contact", async ({ page, api }) => {
  const deals = await api.get<{ id: number; stage: string; contact_id: number | null }[]>("/api/deals");
  let deal: any;
  let impact: any;
  for (const d of deals.filter((d) => d.stage === "won" && d.contact_id)) {
    impact = await api.get(`/api/deals/${d.id}/delete-impact`);
    if (impact.stage_entries_deleted && impact.activities_kept) {
      deal = await api.get(`/api/deals/${d.id}`);
      break;
    }
  }
  expect(deal, "a won deal with stage changes and shared activities").toBeTruthy();
  const timeline = await api.get(`/api/deals/${deal.id}/timeline?offset=0`);
  const shared = timeline.entries.find((e: any) => e.source === "activity" && e.contact_id);

  const question = await openDelete(page, `/deals/${deal.id}`, deal.name);
  await expect(question.getByTestId("delete-consequences")).toContainText(plural(impact.stage_entries_deleted, "stage change"));
  await expect(question.getByTestId("delete-consequences")).toContainText(
    `${plural(impact.activities_kept, "activity", "activities")} also linked to a contact will stay on the contact.`,
  );
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/deals");

  expect((await page.request.get(`/api/deals/${deal.id}`)).status()).toBe(404);
  const contactTimeline = await api.get(`/api/contacts/${deal.contact_id}/timeline?offset=0`);
  const keys = contactTimeline.entries.map((e: any) => e.key);
  expect(keys).toContain(shared.key);
  expect(contactTimeline.entries.some((e: any) => e.kind === "stage_change" && e.deal_id === deal.id)).toBe(false);
});

test("Cancel on a table's delete question changes nothing", async ({ page, api }) => {
  const before = await api.get<any[]>("/api/deals");
  await page.goto("/deals");
  await page.getByRole("button", { name: `Delete ${before[0].name}` }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  expect(await api.get<any[]>("/api/deals")).toHaveLength(before.length);
});
