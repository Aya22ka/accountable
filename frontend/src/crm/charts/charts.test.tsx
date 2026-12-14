import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Dashboard } from "../queries";
import { DealsWonChart } from "./DealsWonChart";
import { useSize } from "./geometry";
import { PipelineBand } from "./PipelineBand";
import { RevenueChart } from "./RevenueChart";
import { SalesFunnel } from "./SalesFunnel";

const LABELS = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
const REVENUE = [12000, 18000, 9000, 24000, 30000, 15000, 21000, 27000, 33000, 19000, 41000, 8000];
const DEALS = [2, 3, 1, 4, 5, 2, 3, 4, 6, 3, 7, 1];

function months(revenue = REVENUE, deals = DEALS): Dashboard["months"] {
  return LABELS.map((label, index) => ({
    month: `2026-${String(index + 1).padStart(2, "0")}`,
    label,
    revenue: revenue[index],
    deals: deals[index],
  }));
}

/** jsdom never lays anything out, so each chart is told it has this much room. */
let room = { width: 800, height: 300 };

class SizedResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe() {
    this.callback([{ contentRect: room } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  room = { width: 800, height: 300 };
  vi.stubGlobal("ResizeObserver", SizedResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function chart() {
  return screen.getByRole("img");
}

/** Recharts follows the mouse over the chart, measuring from its top left corner. */
function hover(x: number, y: number) {
  fireEvent.mouseMove(chart().querySelector(".recharts-wrapper")!, { clientX: x, clientY: y });
}

function tooltip() {
  const tip = chart().querySelector(".recharts-tooltip-wrapper");
  return tip?.textContent ?? "";
}

/** Recharts answers the mouse on the next animation frame. */
async function tooltipReads(text: string) {
  await waitFor(() => expect(tooltip()).toBe(text));
}

describe("the revenue chart", () => {
  // The months are spread between the margins: 36px in from the left and 64px in from the right.
  const monthX = (index: number) => 36 + (index * (800 - 36 - 64)) / 11;

  it("describes itself for anyone who can't see it", () => {
    render(<RevenueChart months={months()} />);
    expect(chart().getAttribute("aria-label")).toBe(
      "Revenue won per month for the last 12 months, ending at $8,000 so far this month",
    );
  });

  it("has a table of the figures behind it", () => {
    render(<RevenueChart months={months()} />);
    const table = screen.getByRole("table", { name: "Revenue and deals won per month" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(13);
    expect(rows[1].textContent).toBe("Dec$12,0002");
    expect(rows[12].textContent).toBe("Nov$8,0001");
  });

  it("labels every month and the money axis", () => {
    render(<RevenueChart months={months()} />);
    for (const label of LABELS) expect(within(chart()).getByText(label)).toBeTruthy();
    expect(within(chart()).getByText("$50k")).toBeTruthy();
    expect(within(chart()).getByText("$25k")).toBeTruthy();
  });

  it("marks the current month with a dot", () => {
    render(<RevenueChart months={months()} />);
    expect(chart().querySelectorAll("circle")).toHaveLength(1);
  });

  it("shows a month's revenue on hover", async () => {
    render(<RevenueChart months={months()} />);
    hover(monthX(6), 150);
    await tooltipReads("$21,000Jun");
  });

  it("says the current month is only so far", async () => {
    render(<RevenueChart months={months()} />);
    hover(monthX(11), 150);
    await tooltipReads("$8,000Nov so far");
  });

  it("shows nothing on hover past the last month", async () => {
    render(<RevenueChart months={months()} />);
    hover(monthX(10), 150);
    await tooltipReads("$41,000Oct");
    hover(798, 150);
    await tooltipReads("");
  });

  it("fits a top in the millions", () => {
    render(<RevenueChart months={months(REVENUE.map((value) => value * 60))} />);
    expect(within(chart()).getByText("$2.5M")).toBeTruthy();
  });

  it.each([
    [1000, "$1k"],
    [1900, "$2k"],
    [2400, "$2.5k"],
    [4000, "$5k"],
    [6000, "$10k"],
  ])("rounds a top of %i up to %s", (highest, top) => {
    render(<RevenueChart months={months(REVENUE.map((_value, index) => (index === 3 ? highest : 100)))} />);
    expect(within(chart()).getByText(top)).toBeTruthy();
  });

  it("waits for room before drawing", () => {
    room = { width: 0, height: 0 };
    render(<RevenueChart months={months()} />);
    expect(chart().querySelector("svg")).toBeNull();
    expect(screen.getByRole("table")).toBeTruthy();
  });
});

describe("the deals won chart", () => {
  // The bars share the width after the 26px axis and the 6px margin.
  const barX = (index: number) => 26 + ((index + 0.5) * (800 - 26 - 6)) / 12;

  it("describes itself for anyone who can't see it", () => {
    render(<DealsWonChart months={months()} />);
    expect(chart().getAttribute("aria-label")).toBe(
      "Deals won per month for the last 12 months, with 1 so far this month",
    );
  });

  it("draws a bar for each month and says the last is only so far", () => {
    render(<DealsWonChart months={months()} />);
    expect(chart().querySelectorAll(".recharts-bar-rectangle")).toHaveLength(12);
    expect(within(chart()).getByText("so far")).toBeTruthy();
  });

  it("labels every other month, ending with this one", () => {
    render(<DealsWonChart months={months()} />);
    expect(within(chart()).getByText("Nov")).toBeTruthy();
    expect(within(chart()).getByText("Sep")).toBeTruthy();
    expect(within(chart()).queryByText("Oct")).toBeNull();
  });

  it("counts in whole numbers up to the tallest bar", () => {
    render(<DealsWonChart months={months()} />);
    for (const tick of ["3", "6", "9"]) expect(within(chart()).getByText(tick)).toBeTruthy();
  });

  it("shows a month's deals on hover", async () => {
    render(<DealsWonChart months={months()} />);
    hover(barX(4), 150);
    await tooltipReads("5 dealsApr");
  });

  it("says the current month is only so far", async () => {
    render(<DealsWonChart months={months()} />);
    hover(barX(11), 150);
    await tooltipReads("1 dealNov so far");
  });

  it("waits for room before drawing", () => {
    room = { width: 0, height: 0 };
    render(<DealsWonChart months={months()} />);
    expect(chart().querySelector("svg")).toBeNull();
  });
});

const FUNNEL: Dashboard["funnel"] = [
  { stage: "new", value: 1920500, carried: null },
  { stage: "qualified", value: 1573500, carried: 82 },
  { stage: "proposal", value: 1100500, carried: 70 },
  { stage: "negotiation", value: 754500, carried: 69 },
  { stage: "won", value: 494500, carried: 66 },
];

describe("the sales funnel", () => {
  it("describes itself for anyone who can't see it", () => {
    render(<SalesFunnel stages={FUNNEL} />);
    expect(chart().getAttribute("aria-label")).toBe(
      "Sales funnel, value reaching each stage: New $1,920,500, Qualified $1,573,500, Proposal $1,100,500, " +
        "Negotiation $754,500, Won $494,500",
    );
  });

  it("names each stage with its value", () => {
    render(<SalesFunnel stages={FUNNEL} />);
    for (const text of ["New", "Qualified", "Proposal", "Negotiation", "Won", "$1,920,500", "$494,500"]) {
      expect(within(chart()).getByText(text)).toBeTruthy();
    }
  });

  it("shows the share carried forward between stages", () => {
    render(<SalesFunnel stages={FUNNEL} />);
    for (const share of ["82%", "70%", "69%", "66%"]) expect(within(chart()).getByText(share)).toBeTruthy();
  });

  it("narrows from top to bottom", () => {
    render(<SalesFunnel stages={FUNNEL} />);
    const widths = [...chart().querySelectorAll("path")].map((path) => {
      const [left, right] = [...(path.getAttribute("d") ?? "").matchAll(/M(\S+) \S+ L(\S+)/g)][0].slice(1);
      return Number(right) - Number(left);
    });
    expect(widths).toHaveLength(5);
    widths.slice(1).forEach((width, index) => expect(width).toBeLessThan(widths[index]));
  });

  it("shows a stage's value on hover", async () => {
    render(<SalesFunnel stages={FUNNEL} />);
    fireEvent.mouseEnter(within(chart()).getByText("Proposal"));
    await tooltipReads("$1,100,500reached Proposal");
  });

  it("waits for room beside it for the values", () => {
    room = { width: 190, height: 300 };
    render(<SalesFunnel stages={FUNNEL} />);
    expect(chart().querySelector("svg")).toBeNull();
  });
});

describe("the pipeline band", () => {
  const BAND: Dashboard["band"] = [
    { stage: "new", value: 120000, count: 4 },
    { stage: "qualified", value: 80000, count: 1 },
    { stage: "proposal", value: 0, count: 0 },
    { stage: "negotiation", value: 200000, count: 3 },
  ];

  function showBand(stages: Dashboard["band"]) {
    render(
      <MemoryRouter>
        <PipelineBand stages={stages} />
      </MemoryRouter>,
    );
    return screen.getByRole("link", { name: "Open the pipeline" });
  }

  it("links to the pipeline", () => {
    expect(showBand(BAND).getAttribute("href")).toBe("/pipeline");
  });

  it("shows each open stage's name, value and deal count", () => {
    const band = within(showBand(BAND));
    for (const text of ["New", "$120,000", "4 deals", "Qualified", "1 deal", "Proposal", "$0", "0 deals"]) {
      expect(band.getByText(text)).toBeTruthy();
    }
  });

  it("sizes each stage by its value", () => {
    showBand(BAND);
    expect(screen.getByTestId("band-negotiation").style.flex).toMatch(/^200000 1 0/);
    expect(screen.getByTestId("band-proposal").style.flex).toMatch(/^0 1 0/);
  });

  it("shares the room equally when nothing is open", () => {
    showBand(BAND.map((stage) => ({ ...stage, value: 0, count: 0 })));
    expect(screen.getByTestId("band-new").style.flex).toMatch(/^1 1 0/);
  });
});

describe("a chart's size", () => {
  it("is nothing until the chart has an element to measure", () => {
    const { result } = renderHook(() => useSize());
    expect(result.current.size).toEqual({ width: 0, height: 0 });
  });
});
