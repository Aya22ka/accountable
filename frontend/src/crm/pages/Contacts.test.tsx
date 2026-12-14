import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, user } from "../../test-utils";
import { Contacts } from "./Contacts";
import { SERVER_ERROR, address, contactRow, renderPage, rowNames, tableRows } from "./page-test-utils";

const ANNA = contactRow({
  id: 1,
  name: "Anna Bell",
  organization_id: 2,
  organization_name: "Zinc Mills",
  job_title: "Owner",
  email: "zz@zinc.example.com",
  phone: "555-0199",
  status: "customer",
  last_activity: "2026-10-30",
});
const BEN = contactRow({
  id: 2,
  name: "Ben Cole",
  organization_id: 1,
  organization_name: "Apex",
  job_title: "Buyer",
  email: "aa@apex.example.com",
  phone: "555-0100",
  status: "lead",
  last_activity: "2026-01-02",
});
const CARA = contactRow({ id: 3, name: "Cara Diaz", status: "qualified" });

function show(rows: unknown, at = "/contacts") {
  mockApi({ "GET /contacts": rows });
  renderPage(<Contacts />, { path: "/contacts", at });
}

function filter(name: RegExp) {
  return within(screen.getByRole("group", { name: "Filter by status" })).getByRole("button", { name });
}

function pressed(name: RegExp) {
  return filter(name).getAttribute("aria-pressed");
}

describe("the contacts table", () => {
  it("shows each contact's details and status", async () => {
    show([ANNA]);
    await screen.findByRole("table");
    expect(tableRows()[0]).toEqual([
      "Anna Bell",
      "Zinc Mills",
      "Owner",
      "zz@zinc.example.com",
      "555-0199",
      "Customer",
      "Oct 30, 2026",
      "",
    ]);
  });

  it("shows None for a contact with no organization, and leaves a blank last activity empty", async () => {
    show([contactRow({ organization_id: null, organization_name: null })]);
    await screen.findByRole("table");
    const [cells] = tableRows();
    expect(cells[1]).toBe("None");
    expect(cells[6]).toBe("");
  });

  it("sorts by status in the order a contact moves through, not alphabetically", async () => {
    show([ANNA, BEN, CARA]);
    await screen.findByRole("table");
    await user().click(screen.getByRole("button", { name: "Status" }));
    expect(rowNames()).toEqual(["Ben Cole", "Cara Diaz", "Anna Bell"]);
  });

  it.each(["Organization", "Job title", "Email", "Phone", "Last activity"])("sorts by %s", async (heading) => {
    show([ANNA, BEN]);
    await screen.findByRole("table");
    await user().click(screen.getByRole("button", { name: heading }));
    expect(rowNames()).toEqual(["Ben Cole", "Anna Bell"]);
  });

  it("counts the contacts with each status", async () => {
    show([ANNA, BEN, CARA, contactRow({ id: 4, name: "Dan Eads", status: "lead" })]);
    await screen.findByRole("table");
    expect(filter(/^All/).textContent).toBe("All4");
    expect(filter(/^Lead/).textContent).toBe("Lead2");
    expect(filter(/^Qualified/).textContent).toBe("Qualified1");
    expect(filter(/^Customer/).textContent).toBe("Customer1");
    expect(pressed(/^All/)).toBe("true");
  });

  it("shows only the contacts with the chosen status, and keeps it in the address", async () => {
    show([ANNA, BEN, CARA]);
    await screen.findByRole("table");
    await user().click(filter(/^Lead/));

    expect(rowNames()).toEqual(["Ben Cole"]);
    expect(pressed(/^Lead/)).toBe("true");
    expect(pressed(/^All/)).toBe("false");
    expect(address()).toBe("/contacts?status=lead");

    await user().click(filter(/^All/));
    expect(rowNames()).toEqual(["Anna Bell", "Ben Cole", "Cara Diaz"]);
    expect(address()).toBe("/contacts");
  });

  it("opens with the status filter from the address", async () => {
    show([ANNA, BEN, CARA], "/contacts?status=customer");
    await screen.findByRole("table");
    expect(rowNames()).toEqual(["Anna Bell"]);
    expect(pressed(/^Customer/)).toBe("true");
  });

  it("ignores a status in the address that isn't one", async () => {
    show([ANNA, BEN], "/contacts?status=friend");
    await screen.findByRole("table");
    expect(rowNames()).toEqual(["Anna Bell", "Ben Cole"]);
    expect(pressed(/^All/)).toBe("true");
  });

  it("works together with search", async () => {
    show([ANNA, BEN, contactRow({ id: 4, name: "Bea Lowe", status: "lead" })], "/contacts?status=lead");
    await screen.findByRole("table");
    await user().type(screen.getByRole("searchbox", { name: "Search contacts" }), "bea");
    expect(rowNames()).toEqual(["Bea Lowe"]);
  });

  it("says when no contact has the chosen status, and clears the filter", async () => {
    show([BEN], "/contacts?status=customer");
    expect(await screen.findByText("No contacts match.")).toBeTruthy();
    expect(screen.queryByText("No contacts yet. Add the first one.")).toBeNull();

    await user().click(screen.getByRole("button", { name: "Clear search" }));
    expect(rowNames()).toEqual(["Ben Cole"]);
    expect(address()).toBe("/contacts");
  });

  it("leaves the counts out while the contacts can't be read", async () => {
    show(() => SERVER_ERROR);
    await screen.findByText("Couldn't load this.");
    expect(filter(/^All/).textContent).toBe("All");
  });
});
