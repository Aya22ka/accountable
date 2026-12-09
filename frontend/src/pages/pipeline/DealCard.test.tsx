import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Deal } from "../../api/types";
import type { Stage } from "../../lib/stages";
import { renderWithProviders } from "../../test/render";
import { DealCard } from "./DealCard";

function deal(stage: Stage, overrides: Partial<Deal> = {}): Deal {
  return {
    id: 1,
    name: "Acme renewal",
    organization_id: 2,
    organization_name: "Acme Corp",
    contact_id: null,
    contact_name: null,
    stage,
    value: 48_000,
    probability: 50,
    expected_revenue: 24_000,
    close_date: "2026-12-01",
    position: 0,
    furthest_stage: stage,
    late: false,
    last_activity_at: null,
    created_at: "",
    updated_at: "",
    ...overrides,
  };
}

const renderCard = (d: Deal, moves = {}) =>
  renderWithProviders(
    <ul>
      <DealCard deal={d} onMoveToStage={() => {}} {...moves} />
    </ul>,
  );

describe("DealCard", () => {
  it("shows the Late badge only on a late open deal", () => {
    renderCard(deal("proposal", { late: true }));
    expect(screen.getByText("Late")).toBeInTheDocument();
  });

  it("marks a late close date with the stylesheet's own classes, so it shows in Raspberry", () => {
    // The rule is `.late .mono` in Pipeline.module.css; the date once used the global "mono" class and never matched.
    renderCard(deal("proposal", { late: true }));
    const date = screen.getByText("1 Dec 2026", { exact: false });
    expect(date.className).toMatch(/mono/);
    expect(date.className).not.toBe("mono");
    expect(date.parentElement?.className).toMatch(/late/);
  });

  it("has no Late badge on a deal that isn't late", () => {
    renderCard(deal("proposal", { late: false, close_date: "2027-02-01" }));
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
  });

  it("never shows Late on a won or lost deal, even with a past close date", () => {
    renderCard(deal("won", { late: false, probability: 100 }));
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
  });

  it("shows the name, organization, value, probability and close date in an open column", () => {
    renderCard(deal("negotiation", { probability: 75 }));
    const card = screen.getByTestId("deal-card");
    expect(within(card).getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/1");
    expect(card).toHaveTextContent("Acme Corp");
    expect(card).toHaveTextContent("$48k");
    expect(card).toHaveTextContent("75%");
    expect(card).toHaveTextContent("1 Dec 2026");
  });

  it.each(["won", "lost"] as Stage[])("is compact in %s: no organization, meter or close date", (stage) => {
    renderCard(deal(stage, { probability: stage === "won" ? 100 : 0 }));
    const card = screen.getByTestId("deal-card");
    expect(card).toHaveTextContent("Acme renewal");
    expect(card).toHaveTextContent("$48k");
    expect(card).not.toHaveTextContent("Acme Corp");
    expect(card).not.toHaveTextContent("1 Dec 2026");
    expect(card.querySelector("[class*=meter]")).toBeNull();
  });

  it("the ⋯ menu lists the other stages, and Move up and Move down", async () => {
    const onMoveToStage = vi.fn();
    renderCard(deal("qualified"), { onMoveToStage, onMoveDown: () => {} });
    await userEvent.click(screen.getByRole("button", { name: "Move Acme renewal" }));
    const menu = await screen.findByRole("menu");
    const items = within(menu).getAllByRole("menuitem").map((item) => item.textContent);
    expect(items).toEqual(["New", "Proposal", "Negotiation", "Won", "Lost", "Move up", "Move down"]);
    expect(within(menu).getByRole("menuitem", { name: "Move up" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Won" }));
    expect(onMoveToStage).toHaveBeenCalledWith("won");
  });
});
