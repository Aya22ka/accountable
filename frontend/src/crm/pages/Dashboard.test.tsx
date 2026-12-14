import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mockApi, user } from "../../test-utils";
import type { Dashboard as Figures, FollowUp, TimelineEntry } from "../queries";
import { Dashboard } from "./Dashboard";
import { renderPage, switchableRead } from "./page-test-utils";

const WON_DEALS = "/deals?stage=won&sort=close_date&dir=desc";

const LABELS = ["Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"];

function months(revenue: number, deals: number): Figures["months"] {
  return LABELS.map((label, index) => ({ month: `m${index}`, label, revenue, deals }));
}

const OVERDUE: FollowUp = {
  id: 7,
  description: "Send revised quote",
  follow_up_date: "2026-10-12",
  overdue: true,
  about: { kind: "deal", id: 5, name: "Annual support" },
};
const DUE_TODAY: FollowUp = {
  id: 8,
  description: "Call about the renewal",
  follow_up_date: "2026-10-31",
  overdue: false,
  about: { kind: "contact", id: 11, name: "Sam Carter" },
};
const UPCOMING: FollowUp = {
  id: 9,
  description: "Check in after the install",
  follow_up_date: "2026-11-03",
  overdue: false,
  about: { kind: "contact", id: 12, name: "Mia Chen" },
};

const STAGE_CHANGE: TimelineEntry = {
  kind: "stage_change",
  id: 3,
  at: "2026-10-30T15:20:00Z",
  type: null,
  description: "Moved from Proposal to Negotiation",
  follow_up_date: null,
  follow_up_done: false,
  about: { kind: "deal", id: 5, name: "Annual support" },
};

function figures(extra: Partial<Figures> = {}): Figures {
  return {
    today: "2026-10-31",
    overdue_follow_ups: 6,
    late_deals: 5,
    revenue_this_month: 84500,
    revenue_last_month: 72000,
    deals_won_this_month: 6,
    deals_won_last_month: 4,
    open_pipeline: 1240000,
    open_deals: 37,
    expected_revenue: 369500,
    expected_share: 30,
    months: months(72000, 4),
    band: [
      { stage: "new", value: 310000, count: 11 },
      { stage: "qualified", value: 420000, count: 9 },
      { stage: "proposal", value: 290000, count: 9 },
      { stage: "negotiation", value: 220000, count: 8 },
    ],
    funnel: [
      { stage: "new", value: 2000000, carried: null },
      { stage: "qualified", value: 1500000, carried: 75 },
      { stage: "proposal", value: 1000000, carried: 67 },
      { stage: "negotiation", value: 700000, carried: 70 },
      { stage: "won", value: 500000, carried: 71 },
    ],
    follow_ups: { overdue: 1, upcoming: 2, items: [OVERDUE, DUE_TODAY, UPCOMING] },
    recent: [STAGE_CHANGE],
    ...extra,
  };
}

const NOTHING_YET = figures({
  overdue_follow_ups: 0,
  late_deals: 0,
  revenue_this_month: 0,
  revenue_last_month: 0,
  deals_won_this_month: 0,
  deals_won_last_month: 0,
  months: months(0, 0),
  funnel: figures().funnel.map((step) => ({ ...step, value: 0 })),
  follow_ups: { overdue: 0, upcoming: 0, items: [] },
  recent: [],
});

function show(read: unknown, writes: Record<string, unknown> = {}) {
  const calls = mockApi({ "GET /dashboard": read, ...writes });
  const view = renderPage(<Dashboard />, { path: "/", at: "/" });
  return { calls, ...view };
}

async function loaded(read: unknown = figures()) {
  const view = show(read);
  await screen.findByTestId("summary");
  return view;
}

function section(name: string) {
  return within(screen.getByRole("region", { name }));
}

describe("the dashboard's summary", () => {
  it("gives the overdue follow-ups and late deals", async () => {
    await loaded();
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    expect(screen.getByTestId("summary").textContent).toBe("6 follow-ups overdue and 5 deals running late.");
  });

  it("counts one of each in the singular", async () => {
    await loaded(figures({ overdue_follow_ups: 1, late_deals: 1 }));
    expect(screen.getByTestId("summary").textContent).toBe("1 follow-up overdue and 1 deal running late.");
  });

  it("says when nothing is overdue or late", async () => {
    await loaded(NOTHING_YET);
    expect(screen.getByTestId("summary").textContent).toBe("No follow-ups overdue and no deals running late.");
  });
});

describe("the dashboard's figures", () => {
  it("gives revenue won this month and last, linking to the won deals", async () => {
    await loaded();
    const revenue = section("Revenue won");
    const link = revenue.getByRole("link", { name: /Revenue won in October/ });
    expect(link.getAttribute("href")).toBe(WON_DEALS);
    expect(within(link).getByText("$84,500")).toBeTruthy();
    expect(within(link).getByText("September $72,000")).toBeTruthy();
  });

  it("gives deals won this month and last, linking to the won deals", async () => {
    await loaded();
    const won = section("Deals won");
    expect(won.getByRole("link", { name: "Deals won in October" }).getAttribute("href")).toBe(WON_DEALS);
    expect(won.getByTestId("deals-this-month").textContent).toBe("6");
    expect(won.getByTestId("deals-last-month").textContent).toBe("September 4");
  });

  it("gives the open pipeline and expected revenue, linking to the pipeline", async () => {
    await loaded();
    const strip = section("Open pipeline");
    const pipeline = strip.getByRole("link", { name: /^Open pipeline/ });
    expect(pipeline.getAttribute("href")).toBe("/pipeline");
    expect(pipeline.textContent).toBe("Open pipeline$1,240,00037 open deals");
    const expected = strip.getByRole("link", { name: /^Expected revenue/ });
    expect(expected.getAttribute("href")).toBe("/pipeline");
    expect(expected.textContent).toBe("Expected revenue$369,50030% of open pipeline");
  });

  it("names the months from the dashboard's own date", async () => {
    await loaded(figures({ today: "2026-01-15" }));
    expect(section("Revenue won").getByText("December $72,000")).toBeTruthy();
    expect(section("Deals won").getByRole("link", { name: "Deals won in January" })).toBeTruthy();
  });

  it("shows designed empty states before anything has been won or added", async () => {
    await loaded(NOTHING_YET);
    expect(section("Revenue won").getByText("Revenue will show here once you've won a deal.")).toBeTruthy();
    expect(section("Revenue won").getByText("$0")).toBeTruthy();
    expect(section("Deals won").getByText("Wins will show here month by month.")).toBeTruthy();
    expect(section("Sales funnel").getByText("Deals will show here once you've added some.")).toBeTruthy();
    expect(section("Follow-ups").getByText("No follow-ups due.")).toBeTruthy();
    expect(section("Recent activity").getByText("Nothing has happened yet.")).toBeTruthy();
  });

  it("leaves out the empty states once there's something to chart", async () => {
    await loaded();
    expect(screen.queryByText("Revenue will show here once you've won a deal.")).toBeNull();
    expect(screen.queryByText("Wins will show here month by month.")).toBeNull();
    expect(screen.queryByText("Deals will show here once you've added some.")).toBeNull();
  });
});

describe("the dashboard's follow-ups", () => {
  it("counts the overdue and upcoming ones", async () => {
    await loaded();
    expect(section("Follow-ups").getByTestId("follow-up-counts").textContent).toBe("1 overdue, 2 upcoming");
  });

  it("shows each one with its link, date and any Overdue chip", async () => {
    await loaded();
    const [overdue, dueToday, upcoming] = screen.getAllByTestId("follow-up").map((item) => within(item));

    expect(overdue.getByText("Send revised quote")).toBeTruthy();
    expect(overdue.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(overdue.getByText("Overdue")).toBeTruthy();
    expect(overdue.getByText("Oct 12")).toBeTruthy();

    expect(dueToday.getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe("/contacts/11");
    expect(dueToday.getByText("Today")).toBeTruthy();
    expect(dueToday.queryByText("Overdue")).toBeNull();

    expect(upcoming.getByText("Nov 3")).toBeTruthy();
  });

  it("marks one done when it's ticked, and drops it from the list", async () => {
    let ticked = false;
    const remaining = { overdue: 0, upcoming: 2, items: [DUE_TODAY, UPCOMING] };
    const { calls } = show(() => ({ body: figures(ticked ? { follow_ups: remaining } : {}) }), {
      "PATCH /activities/7": () => {
        ticked = true;
        return { body: { id: 7 } };
      },
    });
    await screen.findByTestId("summary");

    await user().click(screen.getByRole("checkbox", { name: "Mark Send revised quote done" }));

    await waitFor(() => expect(screen.queryByText("Send revised quote")).toBeNull());
    expect(calls.find((call) => call.method === "PATCH")).toEqual({
      method: "PATCH",
      path: "/activities/7",
      body: { follow_up_done: true },
    });
    await waitFor(() => expect(screen.getByTestId("follow-up-counts").textContent).toBe("0 overdue, 2 upcoming"));
  });
});

describe("the dashboard's recent activity", () => {
  it("shows each entry with when it happened and a link to its record", async () => {
    await loaded();
    const [entry] = screen.getAllByTestId("recent-entry").map((item) => within(item));
    expect(entry.getByText("Moved from Proposal to Negotiation")).toBeTruthy();
    expect(entry.getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
    expect(entry.getByText(/Oct 30, \d+:20 [AP]M/)).toBeTruthy();
  });
});

describe("the dashboard when its figures can't be read", () => {
  it("says so without showing any figures, and can try again", async () => {
    const read = switchableRead(figures(), true);
    show(read.route);
    expect(await screen.findByText("Couldn't load this.")).toBeTruthy();
    expect(screen.queryByTestId("summary")).toBeNull();
    expect(screen.queryByRole("region", { name: "Revenue won" })).toBeNull();

    read.mend();
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("summary")).toBeTruthy();
    expect(screen.queryByText("Couldn't load this.")).toBeNull();
  });

  it("keeps the figures showing if a later read fails", async () => {
    const read = switchableRead(figures());
    const { client } = await loaded(read.route);

    read.break();
    await act(() => client.refetchQueries({ queryKey: ["dashboard"] }));
    expect(await screen.findByText("Couldn't refresh this, so it may be out of date.")).toBeTruthy();
    expect(screen.getByTestId("summary").textContent).toBe("6 follow-ups overdue and 5 deals running late.");
  });
});
