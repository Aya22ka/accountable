import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { META, mockApi, user } from "../../test-utils";
import type { OrganizationDetail } from "../queries";
import { Organization } from "./Organization";
import { emptyTimeline, organizationDetail, renderPage } from "./page-test-utils";

const LISTS = {
  "GET /meta": META,
  "GET /organizations": [{ id: 1, name: "Harbor & Pine" }],
  "GET /contacts": [{ id: 11, name: "Sam Carter", organization_id: 1, organization_name: "Harbor & Pine" }],
};

function show(record: OrganizationDetail) {
  mockApi({ ...LISTS, ...emptyTimeline("organizations", 1), "GET /organizations/1": record });
  renderPage(<Organization />, { path: "/organizations/:id", at: "/organizations/1" });
  return screen.findByRole("heading", { level: 1, name: record.name });
}

function panel(name: string) {
  return within(screen.getByRole("region", { name }));
}

async function addFrom(panelName: string, button: string) {
  await user().click(panel(panelName).getByRole("button", { name: button }));
  return within(await screen.findByRole("dialog", { name: button }));
}

describe("an organization's page", () => {
  it("shows its website without the scheme, its industry and its notes", async () => {
    await show(organizationDetail({ notes: "Prefers email.\nClosed in August." }));
    const details = panel("Details");
    const website = details.getByRole("link", { name: "harborpine.com" });
    expect(website.getAttribute("href")).toBe("https://harborpine.com");
    expect(website.getAttribute("target")).toBe("_blank");
    expect(details.getByText("Furniture")).toBeTruthy();
    expect(details.getByText(/Prefers email\./).textContent).toBe("Prefers email.\nClosed in August.");
  });

  it("shows None for a blank website and industry", async () => {
    await show(organizationDetail({ website: null, industry: null }));
    expect(panel("Details").getAllByText("None")).toHaveLength(2);
  });

  it("lists its contacts with their job titles and statuses", async () => {
    await show(
      organizationDetail({ contacts: [{ id: 11, name: "Sam Carter", job_title: "Buyer", status: "customer" }] }),
    );
    const contacts = panel("Contacts");
    expect(contacts.getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
    expect(contacts.getByText("Buyer")).toBeTruthy();
    expect(contacts.getByText("Customer")).toBeTruthy();
  });

  it("lists its deals with their values and stages", async () => {
    await show(
      organizationDetail({
        deals: [{ id: 5, name: "Annual support", stage: "won", value: 36000, close_date: "2026-12-18" }],
      }),
    );
    const deals = panel("Deals");
    expect(deals.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(deals.getByText("$36,000")).toBeTruthy();
    expect(deals.getByText("Won")).toBeTruthy();
  });

  it("says when it has no contacts or deals yet", async () => {
    await show(organizationDetail());
    expect(panel("Contacts").getByText("No contacts yet.")).toBeTruthy();
    expect(panel("Deals").getByText("No deals yet.")).toBeTruthy();
  });

  it("shows its combined timeline", async () => {
    await show(organizationDetail());
    expect(await screen.findByText("Nothing has happened here yet.")).toBeTruthy();
  });

  it("adds a contact with the organization filled in", async () => {
    await show(organizationDetail());
    const dialog = await addFrom("Contacts", "Add contact");
    expect((await dialog.findByRole("combobox", { name: "Organization" })).textContent).toContain("Harbor & Pine");
  });

  it("adds a deal with the organization filled in", async () => {
    await show(organizationDetail());
    const dialog = await addFrom("Deals", "Add deal");
    expect((await dialog.findByRole("combobox", { name: "Organization" })).textContent).toContain("Harbor & Pine");
  });
});
