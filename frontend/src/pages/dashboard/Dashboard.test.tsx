import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Dashboard, DashboardRange } from "../../api/types";
import { mockFetch, renderWithProviders } from "../../test/render";
import { DashboardPage } from "./DashboardPage";
import { niceTicks } from "./RevenueChart";
import { revenueSummary, wonLostSummary } from "./summaries";

function dashboard(range: DashboardRange = "12m"): Dashboard {
  return {
    range,
    today: "2026-12-09",
    start: "2026-10-01",
    end: "2026-12-31",
    months: [
      { month: "2026-10", revenue_won: 92_500, deals_won: 2, deals_lost: 1 },
      { month: "2026-11", revenue_won: 0, deals_won: 0, deals_lost: 0 },
      { month: "2026-12", revenue_won: 27_000, deals_won: 1, deals_lost: 2 },
    ],
    revenue_won: 119_500,
    deals_won: 3,
    deals_lost: 3,
    open_pipeline: { value: 780_000, expected_revenue: 343_050, count: 24, late: 5 },
    by_stage: [
      { stage: "new", value: 207_000, count: 7, expected_revenue: 20_700 },
      { stage: "qualified", value: 98_000, count: 6, expected_revenue: 25_925 },
      { stage: "proposal", value: 258_500, count: 6, expected_revenue: 134_050 },
      { stage: "negotiation", value: 216_500, count: 5, expected_revenue: 162_375 },
    ],
    funnel: [
      { stage: "new", value: 500_000, count: 10 },
      { stage: "qualified", value: 400_000, count: 8 },
      { stage: "proposal", value: 250_000, count: 5 },
      { stage: "negotiation", value: 100_000, count: 2 },
      { stage: "won", value: 50_000, count: 1 },
    ],
    follow_ups: {
      overdue: [
        {
          key: "activity-1", source: "activity", id: 1, kind: "call", text: "Confirm the pilot start date",
          occurred_at: "2026-11-28T10:00:00Z", follow_up_date: "2026-12-06", done: false, contact_id: 3, contact_name: "Rosa Costa",
          deal_id: 4, deal_name: "Bluewater expansion", from_stage: null, to_stage: null, editable: true, overdue: true,
        },
      ],
      coming_up: [],
    },
    recent: [
      {
        key: "event-9", source: "event", id: 9, kind: "stage_change", text: "Moved from New to Qualified",
        occurred_at: "2026-12-08T10:00:00Z", follow_up_date: null, done: false, contact_id: null, contact_name: null,
        deal_id: 4, deal_name: "Bluewater expansion", from_stage: "new", to_stage: "qualified", editable: false,
      },
    ],
  } as Dashboard;
}

function mockDashboard() {
  return mockFetch({
    "/api/dashboard": () => dashboard(),
    "/api/today": { today: "2026-12-09" },
  });
}

describe("DashboardPage", () => {
  it("shows the figures from the API in the tiles", async () => {
    mockDashboard();
    renderWithProviders(<DashboardPage />);
    const tile = async (id: string) => within(await screen.findByTestId(`tile-${id}`));
    expect((await tile("revenue-won")).getByTestId("tile-value")).toHaveTextContent("$119,500 USD");
    expect((await tile("revenue-won")).getByText("3 deals · last 12 months")).toBeInTheDocument();
    expect((await tile("deals-won")).getByTestId("tile-value")).toHaveTextContent("3");
    expect((await tile("deals-won")).getByText("50% win rate · 3 lost")).toBeInTheDocument();
    expect((await tile("open-pipeline")).getByTestId("tile-value")).toHaveTextContent("$780,000 USD");
    expect((await tile("open-pipeline")).getByText("24 open deals · 5 late")).toBeInTheDocument();
    expect((await tile("expected-revenue")).getByTestId("tile-value")).toHaveTextContent("$343,050 USD");
    expect(screen.getByText("Wednesday 9 December 2026")).toBeInTheDocument();
  });

  it("names every stage in the stage bar and the funnel", async () => {
    mockDashboard();
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByTestId("stage-bar-proposal")).toHaveTextContent("Proposal$259k · 6 deals · $134k expected");
    expect(screen.getByTestId("funnel-qualified")).toHaveTextContent("Qualified80% of New$400k");
    expect(screen.getByTestId("funnel-won")).toHaveTextContent("10% of New");
  });

  it("gives each chart a text summary, with empty months as zero", async () => {
    mockDashboard();
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByTestId("revenue-summary")).toHaveTextContent(
      "Revenue won from October 2026 to December 2026: $119,500 USD in total. Highest month: October 2026, $92,500 USD. December 2026 so far: $27,000 USD.",
    );
    expect(screen.getByTestId("won-lost-summary")).toHaveTextContent("3 deals won and 3 lost. December 2026: 1 won, 2 lost.");
    const table = screen.getByRole("table", { name: "Revenue won by month" });
    expect(within(table).getByRole("row", { name: /November 2026/ })).toHaveTextContent("$0 USD");
  });

  it("lists follow-ups and recent activity with links to their records", async () => {
    mockDashboard();
    renderWithProviders(<DashboardPage />);
    const overdue = await screen.findByTestId("overdue");
    expect(within(overdue).getByText("Confirm the pilot start date")).toBeInTheDocument();
    expect(within(overdue).getByText("3 days overdue")).toBeInTheDocument();
    expect(within(overdue).getByRole("checkbox", { name: 'Mark "Confirm the pilot start date" done' })).toBeInTheDocument();
    expect(within(screen.getByTestId("coming-up")).getByText("Nothing in the next 7 days.")).toBeInTheDocument();
    const recent = screen.getByTestId("recent-entry");
    expect(within(recent).getByRole("link", { name: "Bluewater expansion" })).toHaveAttribute("href", "/deals/4");
  });

  it("the range picker writes the range to the URL and asks for it", async () => {
    const { calls } = mockDashboard();
    renderWithProviders(<DashboardPage />);
    const picker = await screen.findByRole("group", { name: "Range" });
    expect(within(picker).getByRole("button", { name: "12 months" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(picker).getByRole("button", { name: "3 months" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/?range=3m");
    expect(within(picker).getByRole("button", { name: "3 months" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/dashboard?range=3m"));
    await userEvent.click(within(picker).getByRole("button", { name: "12 months" }));
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
  });

  it("reads the range from the URL", async () => {
    const { calls } = mockDashboard();
    renderWithProviders(<DashboardPage />, { route: "/?range=ytd" });
    expect(await screen.findByRole("button", { name: "Year to date" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/dashboard?range=ytd"));
  });
});

describe("chart helpers", () => {
  it("round axis steps", () => {
    expect(niceTicks(170_000)).toEqual([0, 50_000, 100_000, 150_000, 200_000]);
    expect(niceTicks(0)).toEqual([0, 1000]);
  });

  it("summaries say so when there is nothing", () => {
    const empty = [{ month: "2027-01", revenue_won: 0, deals_won: 0, deals_lost: 0 }];
    expect(revenueSummary(empty, "2027-01-02")).toBe("Revenue won from January 2027 to January 2027: $0 USD in total. January 2027 so far: $0 USD.");
    expect(wonLostSummary(empty)).toBe("From January 2027 to January 2027, 0 deals won and 0 lost. January 2027: none.");
  });
});
