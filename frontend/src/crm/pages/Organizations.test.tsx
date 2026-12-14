import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, user } from "../../test-utils";
import type { OrganizationRow } from "../queries";
import { Organizations } from "./Organizations";
import { address, organizationRow, renderPage, rowNames, tableRows } from "./page-test-utils";

const ALPHA = organizationRow({
  id: 1,
  name: "Alpha Works",
  industry: "Zinc",
  website: "https://zeta.example.com",
  contact_count: 5,
  open_deal_count: 4,
  open_value: 52000,
  last_activity: "2026-10-30",
});
const BETA = organizationRow({
  id: 2,
  name: "Beta Goods",
  industry: "Apparel",
  website: "http://alpha.example.com",
  contact_count: 1,
  open_deal_count: 1,
  open_value: 900,
  last_activity: "2026-01-02",
});

async function show(rows: OrganizationRow[]) {
  mockApi({ "GET /organizations": rows });
  renderPage(<Organizations />, { path: "/organizations", at: "/organizations" });
  await screen.findByRole("table");
}

describe("the organizations table", () => {
  it("shows each organization's details and figures", async () => {
    await show([ALPHA]);
    expect(tableRows()[0]).toEqual([
      "Alpha Works",
      "Zinc",
      "zeta.example.com",
      "5",
      "4",
      "$52,000",
      "Oct 30, 2026",
      "",
    ]);
  });

  it("leaves a blank website and last activity empty", async () => {
    await show([organizationRow()]);
    const [cells] = tableRows();
    expect(cells[2]).toBe("");
    expect(cells[6]).toBe("");
  });

  it("opens the website in a new tab without opening the record", async () => {
    await show([ALPHA]);
    const website = screen.getByRole("link", { name: "zeta.example.com" });
    expect(website.getAttribute("href")).toBe("https://zeta.example.com");
    expect(website.getAttribute("target")).toBe("_blank");
    await user().click(website);
    expect(address()).toBe("/organizations");
  });

  it("sorts by name by default", async () => {
    await show([BETA, ALPHA]);
    expect(rowNames()).toEqual(["Alpha Works", "Beta Goods"]);
  });

  it.each(["Industry", "Website", "Contacts", "Open deals", "Open value", "Last activity"])(
    "sorts by %s",
    async (heading) => {
      await show([ALPHA, BETA]);
      await user().click(screen.getByRole("button", { name: heading }));
      expect(rowNames()).toEqual(["Beta Goods", "Alpha Works"]);
      await user().click(screen.getByRole("button", { name: heading }));
      expect(rowNames()).toEqual(["Alpha Works", "Beta Goods"]);
    },
  );

  it("finds an organization by its industry", async () => {
    await show([ALPHA, BETA]);
    await user().type(screen.getByRole("searchbox", { name: "Search organizations" }), "apparel");
    expect(rowNames()).toEqual(["Beta Goods"]);
  });
});
