// Criterion 6: the dashboard's figures, worked out here from the API's deal list, for every range.
import { test, expect, choose, type Page } from "./fixtures";

interface Deal {
  id: number;
  name: string;
  stage: string;
  value: number;
  expected_revenue: number;
  close_date: string;
  late: boolean;
  contact_id: number | null;
  contact_name: string | null;
}

const RANGES = [
  { value: "3m", button: "3 months", months: 3 },
  { value: "6m", button: "6 months", months: 6 },
  { value: "12m", button: "12 months", months: 12 },
  { value: "ytd", button: "Year to date", months: 0 },
] as const;
const OPEN = ["new", "qualified", "proposal", "negotiation"];
const usd = (n: number) => `$${n.toLocaleString("en-US")} USD`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The months a range covers, as "YYYY-MM", oldest first. */
function monthsOf(range: (typeof RANGES)[number], today: string): string[] {
  const [y, m] = today.split("-").map(Number);
  const count = range.value === "ytd" ? m : range.months;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

function figures(deals: Deal[], months: string[]) {
  const inRange = (d: Deal) => months.includes(d.close_date.slice(0, 7));
  const won = deals.filter((d) => d.stage === "won" && inRange(d));
  const lost = deals.filter((d) => d.stage === "lost" && inRange(d));
  const open = deals.filter((d) => OPEN.includes(d.stage));
  const byMonth = months.map((month) => ({
    month,
    revenue: won.filter((d) => d.close_date.startsWith(month)).reduce((s, d) => s + d.value, 0),
  }));
  return {
    revenueWon: won.reduce((s, d) => s + d.value, 0),
    dealsWon: won.length,
    dealsLost: lost.length,
    openValue: open.reduce((s, d) => s + d.value, 0),
    openExpected: open.reduce((s, d) => s + d.expected_revenue, 0),
    openCount: open.length,
    late: open.filter((d) => d.late).length,
    byMonth,
  };
}

const monthName = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
const tile = (page: Page, id: string) => page.getByTestId(`tile-${id}`);

test("for each range, the tiles and chart summaries match the deals", async ({ page, api }) => {
  const deals = await api.get<Deal[]>("/api/deals");
  const { today } = await api.get<{ today: string }>("/api/today");
  await page.goto("/");

  for (const range of RANGES) {
    await page.getByRole("group", { name: "Range" }).getByRole("button", { name: range.button }).click();
    await expect(page.getByTestId("dashboard")).toHaveAttribute("data-range", range.value);
    await expect(page.getByTestId("dashboard")).toHaveAttribute("aria-busy", "false");
    if (range.value !== "12m") await expect(page).toHaveURL(new RegExp(`range=${range.value}`));

    const months = monthsOf(range, today);
    const f = figures(deals, months);
    await expect(tile(page, "revenue-won").getByTestId("tile-value")).toHaveText(usd(f.revenueWon));
    await expect(tile(page, "deals-won").getByTestId("tile-value")).toHaveText(String(f.dealsWon));
    await expect(tile(page, "deals-won")).toContainText(`${f.dealsLost} lost`);
    await expect(tile(page, "open-pipeline").getByTestId("tile-value")).toHaveText(usd(f.openValue));
    await expect(tile(page, "open-pipeline")).toContainText(`${f.openCount} open deals · ${f.late} late`);
    await expect(tile(page, "expected-revenue").getByTestId("tile-value")).toHaveText(usd(f.openExpected));

    const peak = f.byMonth.reduce((best, m) => (m.revenue > best.revenue ? m : best), f.byMonth[0]);
    await expect(page.getByTestId("revenue-summary")).toContainText(
      `Revenue won from ${monthName(months[0])} to ${monthName(months.at(-1)!)}: ${usd(f.revenueWon)} in total.`,
    );
    if (f.revenueWon > 0) await expect(page.getByTestId("revenue-summary")).toContainText(`Highest month: ${monthName(peak.month)}, ${usd(peak.revenue)}.`);
    await expect(page.getByTestId("won-lost-summary")).toContainText(`${f.dealsWon} ${f.dealsWon === 1 ? "deal" : "deals"} won and ${f.dealsLost} lost.`);
    // Every month of the range is in the chart's table, empty ones as zero.
    await expect(page.getByRole("table", { name: "Revenue won by month" }).locator("tbody tr")).toHaveCount(months.length);
  }

  // The range survives a reload
  await page.reload();
  await expect(page.getByRole("button", { name: "Year to date" })).toHaveAttribute("aria-pressed", "true");
});

test("marking a deal Won raises revenue won and makes its main contact a customer", async ({ page, api }) => {
  const deals = await api.get<Deal[]>("/api/deals");
  const contacts = await api.get<{ id: number; status: string }[]>("/api/contacts");
  const notCustomer = new Set(contacts.filter((c) => c.status !== "customer").map((c) => c.id));
  const deal = deals.find((d) => d.stage === "negotiation" && d.contact_id && notCustomer.has(d.contact_id))!;
  expect(deal, "an open deal whose contact isn't a customer yet").toBeTruthy();

  await page.goto("/?range=3m");
  const before = Number((await tile(page, "revenue-won").getByTestId("tile-value").innerText()).replace(/[$, USD]/g, ""));

  await page.goto(`/deals/${deal.id}`);
  await choose(page, page, "Stage", "Won");
  await expect(page.getByTestId("toast-success")).toHaveText(/Moved to Won/);

  await page.goto("/?range=3m");
  await expect(tile(page, "revenue-won").getByTestId("tile-value")).toHaveText(usd(before + deal.value));
  await expect(page.getByTestId("recent-entry").filter({ hasText: `Became a customer (won ${deal.name})` })).toHaveCount(1);

  await page.goto(`/contacts/${deal.contact_id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.contact_name! })).toBeVisible();
  await expect(page.getByText("Customer", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("timeline-entry").filter({ hasText: `Became a customer (won ${deal.name})` })).toHaveCount(1);
  expect((await api.get(`/api/contacts/${deal.contact_id}`)).status).toBe("customer");
});
