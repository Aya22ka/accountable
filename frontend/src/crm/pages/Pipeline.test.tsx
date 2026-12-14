import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { META, mockApi, user } from "../../test-utils";
import { contactRow, deal, organizationRow, renderPage, switchableRead } from "./page-test-utils";
import { Pipeline } from "./Pipeline";

const DEALS = [
  deal({ id: 1, name: "Roof repair", stage: "negotiation", value: 9000, probability: 70, expected_revenue: 6300 }),
  deal({ id: 2, name: "Audit", stage: "new", value: 500, probability: 5, expected_revenue: 25 }),
  deal({ id: 3, name: "Fit-out", stage: "won", value: 40000, probability: 100, expected_revenue: 40000 }),
];

const FORM_READS = { "GET /meta": META, "GET /organizations": [organizationRow()], "GET /contacts": [contactRow()] };

function show(deals: unknown) {
  mockApi({ ...FORM_READS, "GET /deals": deals });
  return renderPage(<Pipeline />, { path: "/pipeline", at: "/pipeline" });
}

function figure(label: string) {
  return screen.getByText(label).nextElementSibling?.textContent;
}

describe("the pipeline", () => {
  it("shows the total value and expected revenue of open deals", async () => {
    show(DEALS);
    await screen.findByText("Roof repair");
    expect(screen.getByRole("heading", { level: 1, name: "Pipeline" })).toBeTruthy();
    expect(figure("Open pipeline")).toBe("$9,500");
    expect(figure("Expected revenue")).toBe("$6,325");
  });

  it("shows a column for every stage, in order", async () => {
    show(DEALS);
    await screen.findByText("Roof repair");
    const columns = screen.getAllByRole("region").map((column) => column.getAttribute("aria-label"));
    expect(columns).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
    expect(within(screen.getByRole("region", { name: "Won" })).getByText("Fit-out")).toBeTruthy();
  });

  it("invites the first deal when there are none, with totals of zero", async () => {
    show([]);
    expect(await screen.findByText("No deals yet. Add the first one.")).toBeTruthy();
    expect(figure("Open pipeline")).toBe("$0");
  });

  it("says so if the deals can't be read, shows no figures, and can try again", async () => {
    const deals = switchableRead(DEALS, true);
    show(deals.route);
    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByText("Open pipeline")).toBeNull();
    expect(screen.queryByText("No deals yet. Add the first one.")).toBeNull();

    deals.mend();
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Roof repair")).toBeTruthy();
    expect(screen.queryByText("Couldn't load this.")).toBeNull();
  });

  it("keeps the board if a later read fails", async () => {
    const deals = switchableRead(DEALS);
    const { client } = show(deals.route);
    await screen.findByText("Roof repair");

    deals.break();
    await act(() => client.refetchQueries({ queryKey: ["deals"] }));
    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(screen.getByText("Roof repair")).toBeTruthy();
    expect(figure("Open pipeline")).toBe("$9,500");
  });

  it("adds a deal at the stage of the column it was added from", async () => {
    show(DEALS);
    await screen.findByText("Roof repair");
    await user().click(screen.getByRole("button", { name: "Add deal to Proposal" }));

    const dialog = within(await screen.findByRole("dialog", { name: "Add deal" }));
    expect(((await dialog.findByLabelText("Stage")) as HTMLSelectElement).value).toBe("proposal");
    await user().click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
