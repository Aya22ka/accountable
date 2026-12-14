import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, user } from "../../test-utils";
import type { Deal } from "../queries";
import { address, deal, renderPage, rowNames, tableRows } from "./page-test-utils";
import { Deals } from "./Deals";

const ROOF = deal({
  id: 1,
  name: "Roof repair",
  organization_name: "Zinc Mills",
  main_contact_name: "Zoe Hart",
  stage: "negotiation",
  value: 9000,
  probability: 70,
  expected_revenue: 6300,
  close_date: "2999-03-01",
});
const AUDIT = deal({
  id: 2,
  name: "Audit",
  organization_name: "Apex",
  main_contact_name: "Ben Cole",
  stage: "new",
  value: 500,
  probability: 5,
  expected_revenue: 25,
  close_date: "2999-01-01",
});
const WON = deal({ id: 3, name: "Fit-out", stage: "won", probability: 100, close_date: "2026-01-05" });
const LOST = deal({ id: 4, name: "Kiosk", stage: "lost", probability: 0, close_date: "2026-02-05" });

async function show(rows: Deal[], at = "/deals") {
  mockApi({ "GET /deals": rows });
  renderPage(<Deals />, { path: "/deals", at });
  await screen.findByRole("table");
}

describe("the deals table", () => {
  it("shows each deal's details and figures", async () => {
    await show([ROOF]);
    expect(tableRows()[0]).toEqual([
      "Roof repair",
      "Zinc Mills",
      "Zoe Hart",
      "Negotiation",
      "$9,000",
      "70%",
      "$6,300",
      "Mar 1, 2999",
      "",
    ]);
  });

  it("shows None for a blank organization and main contact", async () => {
    await show([
      deal({ organization_id: null, organization_name: null, main_contact_id: null, main_contact_name: null }),
    ]);
    const [cells] = tableRows();
    expect(cells[1]).toBe("None");
    expect(cells[2]).toBe("None");
  });

  it("leaves expected revenue blank for won and lost deals", async () => {
    await show([WON, LOST]);
    expect(tableRows().map((cells) => cells[6])).toEqual(["", ""]);
  });

  it("marks an open deal past its close date as late", async () => {
    await show([deal({ close_date: "2020-01-02" }), WON]);
    expect(tableRows().map((cells) => cells[7])).toEqual(["LateJan 2, 2020", "Jan 5, 2026"]);
  });

  it("sorts by close date, earliest first, by default", async () => {
    await show([ROOF, AUDIT, WON]);
    expect(rowNames()).toEqual(["Fit-out", "Audit", "Roof repair"]);
  });

  it("sorts by stage in pipeline order, not alphabetically", async () => {
    await show([LOST, ROOF, WON, AUDIT]);
    await user().click(screen.getByRole("button", { name: "Stage" }));
    expect(rowNames()).toEqual(["Audit", "Roof repair", "Fit-out", "Kiosk"]);
  });

  it("sorts won and lost deals last by expected revenue, either way", async () => {
    await show([WON, ROOF, AUDIT]);
    await user().click(screen.getByRole("button", { name: "Expected revenue" }));
    expect(rowNames()).toEqual(["Audit", "Roof repair", "Fit-out"]);
    await user().click(screen.getByRole("button", { name: "Expected revenue" }));
    expect(rowNames()).toEqual(["Roof repair", "Audit", "Fit-out"]);
  });

  it.each(["Name", "Organization", "Main contact", "Value", "Probability"])(
    "sorts by %s, ascending then descending",
    async (heading) => {
      await show([ROOF, AUDIT]);
      await user().click(screen.getByRole("button", { name: heading }));
      expect(rowNames()).toEqual(["Audit", "Roof repair"]);
      await user().click(screen.getByRole("button", { name: heading }));
      expect(rowNames()).toEqual(["Roof repair", "Audit"]);
    },
  );

  it("finds a deal by its stage name", async () => {
    await show([ROOF, AUDIT]);
    await user().type(screen.getByRole("searchbox", { name: "Search deals" }), "negotiation");
    expect(rowNames()).toEqual(["Roof repair"]);
  });
});

describe("the deals table opened from the dashboard's won figures", () => {
  it("shows only won deals, and says so", async () => {
    await show([ROOF, WON, LOST], "/deals?stage=won");
    expect(rowNames()).toEqual(["Fit-out"]);
    expect(screen.getByRole("button", { name: "Show every stage" }).textContent).toBe("Won deals only");
  });

  it("goes back to every stage when the filter is cleared", async () => {
    await show([ROOF, WON, LOST], "/deals?stage=won&sort=close_date&dir=desc");
    await user().click(screen.getByRole("button", { name: "Show every stage" }));

    expect(rowNames()).toEqual(["Roof repair", "Kiosk", "Fit-out"]);
    expect(address()).toBe("/deals?sort=close_date&dir=desc");
    expect(screen.queryByRole("button", { name: "Show every stage" })).toBeNull();
  });

  it("ignores a stage in the address that isn't one", async () => {
    await show([ROOF, WON], "/deals?stage=closed");
    expect(rowNames()).toEqual(["Fit-out", "Roof repair"]);
    expect(screen.queryByRole("button", { name: "Show every stage" })).toBeNull();
  });

  it("says when there are no won deals, and offers to show them all", async () => {
    mockApi({ "GET /deals": [ROOF] });
    renderPage(<Deals />, { path: "/deals", at: "/deals?stage=won" });
    expect(await screen.findByText("No deals match.")).toBeTruthy();

    await user().click(screen.getByRole("button", { name: "Clear search" }));
    expect(rowNames()).toEqual(["Roof repair"]);
    expect(address()).toBe("/deals");
  });
});
