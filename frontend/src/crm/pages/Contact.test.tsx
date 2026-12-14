import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { META, mockApi, user } from "../../test-utils";
import type { ContactDetail } from "../queries";
import { Contact } from "./Contact";
import { contactDetail, emptyTimeline, renderPage } from "./page-test-utils";

const LISTS = {
  "GET /meta": META,
  "GET /organizations": [{ id: 1, name: "Harbor & Pine" }],
  "GET /contacts": [{ id: 11, name: "Sam Carter", organization_id: 1, organization_name: "Harbor & Pine" }],
};

function show(record: ContactDetail) {
  mockApi({ ...LISTS, ...emptyTimeline("contacts", 11), "GET /contacts/11": record });
  renderPage(<Contact />, { path: "/contacts/:id", at: "/contacts/11" });
  return screen.findByRole("heading", { level: 1, name: record.name });
}

function panel(name: string) {
  return within(screen.getByRole("region", { name }));
}

describe("a contact's page", () => {
  it("shows their status and details, linking to their organization", async () => {
    await show(contactDetail());
    expect(screen.getByText("Qualified")).toBeTruthy();
    const details = panel("Details");
    expect(details.getByRole("link", { name: "Harbor & Pine" }).getAttribute("href")).toBe("/organizations/1");
    expect(details.getByText("Buyer")).toBeTruthy();
    expect(details.getByRole("link", { name: "sam@harborpine.com" }).getAttribute("href")).toBe(
      "mailto:sam@harborpine.com",
    );
    expect(details.getByText("555-0100")).toBeTruthy();
  });

  it("shows None for each blank detail", async () => {
    await show(
      contactDetail({ organization_id: null, organization_name: null, job_title: null, email: null, phone: null }),
    );
    const details = panel("Details");
    expect(details.getAllByText("None")).toHaveLength(4);
    expect(details.queryByRole("link")).toBeNull();
  });

  it("lists the deals where they're the main contact, with their value and stage", async () => {
    await show(
      contactDetail({
        deals: [{ id: 5, name: "Annual support", stage: "negotiation", value: 36000, close_date: "2026-12-18" }],
      }),
    );
    const deals = panel("Deals");
    expect(deals.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(deals.getByText("$36,000")).toBeTruthy();
    expect(deals.getByText("Negotiation")).toBeTruthy();
  });

  it("says when they have no deals yet", async () => {
    await show(contactDetail());
    expect(panel("Deals").getByText("No deals yet.")).toBeTruthy();
  });

  it("shows their timeline", async () => {
    await show(contactDetail());
    expect(await screen.findByText("Nothing logged yet.")).toBeTruthy();
  });

  it("adds a deal with the contact and their organization filled in", async () => {
    await show(contactDetail());
    await user().click(panel("Deals").getByRole("button", { name: "Add deal" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Add deal" }));
    expect((await dialog.findByRole("combobox", { name: "Main contact" })).textContent).toContain("Sam Carter");
    expect(dialog.getByRole("combobox", { name: "Organization" }).textContent).toContain("Harbor & Pine");
  });

  it("adds a deal for a contact with no organization, with the contact filled in", async () => {
    await show(contactDetail({ organization_id: null, organization_name: null }));
    await user().click(panel("Deals").getByRole("button", { name: "Add deal" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Add deal" }));
    expect((await dialog.findByRole("combobox", { name: "Main contact" })).textContent).toContain("Sam Carter");
  });
});
