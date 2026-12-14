import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi } from "../../test-utils";
import type { Deal as DealRecord } from "../queries";
import { Deal } from "./Deal";
import { deal, emptyTimeline, renderPage } from "./page-test-utils";

async function show(record: DealRecord) {
  mockApi({ ...emptyTimeline("deals", 5), "GET /deals/5": record });
  renderPage(<Deal />, { path: "/deals/:id", at: "/deals/5" });
  await screen.findByRole("heading", { level: 1, name: record.name });
  return within(screen.getByRole("region", { name: "Details" }));
}

function detail(details: ReturnType<typeof within>, label: string) {
  return details.getByText(label).nextElementSibling?.textContent;
}

describe("a deal's page", () => {
  it("shows the deal's stage and figures", async () => {
    const details = await show(deal({ close_date: "2999-12-18" }));
    expect(screen.getByText("Proposal")).toBeTruthy();
    expect(detail(details, "Value")).toBe("$36,000");
    expect(detail(details, "Probability")).toBe("40%");
    expect(detail(details, "Expected revenue")).toBe("$14,400");
    expect(detail(details, "Close date")).toBe("Dec 18, 2999");
  });

  it("links to the organization and main contact", async () => {
    const details = await show(deal());
    expect(details.getByRole("link", { name: "Harbor & Pine" }).getAttribute("href")).toBe("/organizations/1");
    expect(details.getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
  });

  it("shows None for a blank organization and main contact", async () => {
    const details = await show(
      deal({ organization_id: null, organization_name: null, main_contact_id: null, main_contact_name: null }),
    );
    expect(detail(details, "Organization")).toBe("None");
    expect(detail(details, "Main contact")).toBe("None");
  });

  it("marks an open deal past its close date as late", async () => {
    await show(deal({ close_date: "2020-01-02" }));
    expect(screen.getByText("Late")).toBeTruthy();
  });

  it("doesn't mark an open deal late before its close date", async () => {
    await show(deal({ close_date: "2999-01-02" }));
    expect(screen.queryByText("Late")).toBeNull();
  });

  it("leaves out expected revenue and the Late chip on a won deal", async () => {
    const details = await show(deal({ stage: "won", probability: 100, close_date: "2020-01-02" }));
    expect(screen.getByText("Won")).toBeTruthy();
    expect(details.queryByText("Expected revenue")).toBeNull();
    expect(screen.queryByText("Late")).toBeNull();
  });

  it("shows its timeline", async () => {
    await show(deal());
    expect(await screen.findByText("Nothing logged yet.")).toBeTruthy();
  });
});
