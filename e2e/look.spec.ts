// Criterion 7: a screenshot of every screen for the check by eye against mockup C, the brand fonts in use, and
// nothing loaded from the internet (NFR-4). Screenshots go to test-results/screens/.
import { test, expect, type Page } from "./fixtures";

const SCREENS: { name: string; path: (ids: Ids) => string; ready: (page: Page) => Promise<void> }[] = [
  { name: "dashboard", path: () => "/", ready: (p) => expect(p.getByTestId("recent-entry").first()).toBeVisible() },
  { name: "pipeline", path: () => "/pipeline", ready: (p) => expect(p.getByTestId("deal-card").first()).toBeVisible() },
  { name: "deals", path: () => "/deals", ready: (p) => expect(p.getByRole("table", { name: "Deals" })).toBeVisible() },
  { name: "deal", path: (ids) => `/deals/${ids.deal}`, ready: (p) => expect(p.getByTestId("timeline-entry").first()).toBeVisible() },
  { name: "contacts", path: () => "/contacts", ready: (p) => expect(p.getByRole("table", { name: "Contacts" })).toBeVisible() },
  { name: "contact", path: (ids) => `/contacts/${ids.contact}`, ready: (p) => expect(p.getByTestId("timeline-entry").first()).toBeVisible() },
  { name: "organizations", path: () => "/organizations", ready: (p) => expect(p.getByRole("table", { name: "Organizations" })).toBeVisible() },
  { name: "organization", path: (ids) => `/organizations/${ids.organization}`, ready: (p) => expect(p.getByTestId("timeline-entry").first()).toBeVisible() },
  { name: "not-found", path: () => "/no-such-page", ready: (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible() },
];

interface Ids {
  deal: number;
  contact: number;
  organization: number;
}

test("every screen, in the brand fonts, with nothing from the internet", async ({ page, api }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["127.0.0.1", ""].includes(url.hostname) && !["data:", "blob:"].includes(url.protocol)) outside.push(request.url());
  });

  const deals = await api.get<{ id: number; stage: string; contact_id: number | null; organization_id: number | null }[]>("/api/deals");
  const deal = deals.find((d) => d.stage === "negotiation" && d.contact_id && d.organization_id)!;
  const ids: Ids = { deal: deal.id, contact: deal.contact_id!, organization: deal.organization_id! };

  for (const screen of SCREENS) {
    await page.goto(screen.path(ids));
    await screen.ready(page);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `test-results/screens/${screen.name}.png`, fullPage: true });
  }

  // The fonts are bundled, loaded, and used where the brand says.
  await page.goto("/");
  await expect(page.getByTestId("recent-entry").first()).toBeVisible();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const family = (selector: string) => getComputedStyle(document.querySelector(selector)!).fontFamily;
    return {
      sans: document.fonts.check('16px "Instrument Sans"'),
      serif: document.fonts.check('19px "Instrument Serif"'),
      mono: document.fonts.check('16px "JetBrains Mono"'),
      body: family("body"),
      title: family("h1"),
      eyebrow: family("header p"),
      figure: family("[data-testid=tile-value]"),
    };
  });
  expect(fonts.sans && fonts.serif && fonts.mono, "the three brand fonts are loaded").toBe(true);
  expect(fonts.body).toContain("Instrument Sans");
  expect(fonts.title).toContain("Instrument Sans");
  expect(fonts.eyebrow).toContain("Instrument Serif");
  expect(fonts.figure).toContain("JetBrains Mono");

  expect(outside, "requests outside 127.0.0.1").toEqual([]);
});

test("the pipeline board fits a 1280 px window without scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/pipeline");
  await expect(page.getByTestId("deal-card").first()).toBeVisible();
  const overflow = await page.evaluate(() => {
    const scroller = document.querySelector("[data-testid=board]")!.parentElement!;
    return { board: scroller.scrollWidth - scroller.clientWidth, page: document.documentElement.scrollWidth - window.innerWidth };
  });
  expect(overflow.board, "board scrolls sideways").toBeLessThanOrEqual(0);
  expect(overflow.page, "page scrolls sideways").toBeLessThanOrEqual(0);
  await page.screenshot({ path: "test-results/screens/pipeline-1280.png" });
});
