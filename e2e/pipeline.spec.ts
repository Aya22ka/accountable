// Criterion 4: the pipeline, with the mouse and with only the keyboard.
import { test, expect, dialog, type Page } from "./fixtures";
import type { Api } from "./fixtures";
import type { Locator, Route } from "@playwright/test";

type Stage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";
interface Deal {
  id: number;
  name: string;
  stage: Stage;
  value: number;
  probability: number;
  expected_revenue: number;
  late: boolean;
}

const expected = (value: number, probability: number) => Math.floor((value * probability + 50) / 100);
const column = (page: Page, stage: Stage) => page.getByTestId(`column-${stage}`);
const cards = (page: Page, stage: Stage) => column(page, stage).getByTestId("deal-card");
const card = (page: Page, name: string) => page.getByTestId("deal-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
const namesOnScreen = (page: Page, stage: Stage) => cards(page, stage).locator("h3").allTextContents();

async function board(api: Api): Promise<Deal[]> {
  return (await api.get<{ deals: Deal[] }>("/api/pipeline")).deals;
}
async function namesFromApi(api: Api, stage: Stage) {
  return (await board(api)).filter((d) => d.stage === stage).map((d) => d.name);
}

/** The screen and the API agree on a column's order, and it's the order expected. */
async function expectOrder(page: Page, api: Api, stage: Stage, names: string[]) {
  await expect.poll(() => namesOnScreen(page, stage)).toEqual(names);
  await expect.poll(() => namesFromApi(api, stage)).toEqual(names);
}

/**
 * Drags with the mouse in small steps, holding the card by its middle. Dropped onto a card ("onto"), it takes that
 * card's place, in its own column or another; dropped into the empty part of a column ("into"), it goes to the bottom.
 */
async function drag(page: Page, source: Locator, target: Locator, where: "onto" | "into") {
  // As a person would, bring both into view first; grabbing a card half hidden below its column scrolls the column
  // mid-drag and the drop lands in the wrong place.
  await target.scrollIntoViewIfNeeded();
  await source.scrollIntoViewIfNeeded();
  // The last drop's card must have finished settling: a press while it is still animating doesn't start a drag.
  const lifted = page.locator('[data-testid="deal-card"][class*="_lifted_"]');
  await expect(lifted).toHaveCount(0);
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 10, { steps: 5 });
  await expect(lifted, "the drag started").toHaveCount(1, { timeout: 3000 });
  const y = where === "onto" ? to.y + to.height / 2 : to.y + to.height - 30;
  // Across columns, go to the target's height first, then straight across, so the first card the dragged card
  // meets in the target column is the target. (Entering from above would slide it past the cards on the way.)
  await page.mouse.move(from.x + from.width / 2, y, { steps: 15 });
  await page.mouse.move(to.x + to.width / 2, y, { steps: 25 });
  await page.waitForTimeout(150);
  await page.mouse.move(to.x + to.width / 2, y + 1, { steps: 2 });
  await page.mouse.up();
}

/** Holds move requests until released, so the test can see the board before the server replies. */
async function holdMoves(page: Page) {
  const held: Route[] = [];
  let holding = true;
  let seen = 0;
  await page.route(/\/api\/deals\/\d+\/move$/, async (route) => {
    seen += 1;
    if (holding) held.push(route);
    else await route.continue();
  });
  return {
    count: () => seen,
    release: async () => {
      holding = false;
      while (held.length) await held.shift()!.continue();
    },
  };
}

const moveSaved = (page: Page) => page.waitForResponse((r) => /\/api\/deals\/\d+\/move$/.test(r.url()) && r.request().method() === "POST");

test.beforeEach(async ({ page }) => {
  await page.goto("/pipeline");
  await expect(cards(page, "new").first()).toBeVisible();
});

test("dragging a card to another column changes its stage, probability and the totals at once", async ({ page, api }) => {
  const deals = await board(api);
  const moving = deals.find((d) => d.stage === "new" && d.probability === 10)!;
  const firstQualified = deals.find((d) => d.stage === "qualified")!;
  const openExpected = deals.filter((d) => ["new", "qualified", "proposal", "negotiation"].includes(d.stage)).reduce((s, d) => s + d.expected_revenue, 0);
  const newCount = deals.filter((d) => d.stage === "new").length;
  const qualifiedCount = deals.filter((d) => d.stage === "qualified").length;

  const hold = await holdMoves(page);
  await drag(page, card(page, moving.name), card(page, firstQualified.name), "onto");

  // Before the server replies
  await expect.poll(hold.count).toBe(1);
  await expect(card(page, moving.name)).toHaveCount(1);
  await expect(cards(page, "qualified").first()).toContainText(moving.name);
  await expect(card(page, moving.name)).toContainText("25%");
  await expect(column(page, "new").getByTestId("column-count")).toContainText(String(newCount - 1));
  await expect(column(page, "qualified").getByTestId("column-count")).toContainText(String(qualifiedCount + 1));
  const newExpected = openExpected - expected(moving.value, 10) + expected(moving.value, 25);
  await expect(page.getByTestId("open-expected")).toHaveText(`$${newExpected.toLocaleString("en-US")} USD`);

  const saved = moveSaved(page);
  await hold.release();
  await saved;
  const after = (await board(api)).find((d) => d.id === moving.id)!;
  expect(after).toMatchObject({ stage: "qualified", probability: 25 });
  await expectOrder(page, api, "qualified", [moving.name, ...deals.filter((d) => d.stage === "qualified").map((d) => d.name)]);

  // The deals list shows the new stage and probability
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Deals" }).click();
  await page.getByLabel("Search deals").fill(moving.name);
  const row = page.getByRole("table", { name: "Deals" }).locator("tbody tr").first();
  await expect(row).toContainText("Qualified");
  await expect(row).toContainText("25%");
});

test("dropping higher and lower in a column, and into the middle of another, keeps the place after a reload", async ({ page, api }) => {
  let names = await namesOnScreen(page, "new");
  expect(names.length).toBeGreaterThanOrEqual(4);

  // Lower: the top card onto the bottom half of the third
  let saved = moveSaved(page);
  await drag(page, card(page, names[0]), card(page, names[2]), "onto");
  await saved;
  names = [names[1], names[2], names[0], ...names.slice(3)];
  await expectOrder(page, api, "new", names);

  // Higher: the fourth card onto the top half of the second
  saved = moveSaved(page);
  await drag(page, card(page, names[3]), card(page, names[1]), "onto");
  await saved;
  names = [names[0], names[3], names[1], names[2], ...names.slice(4)];
  await expectOrder(page, api, "new", names);

  // Into the middle of another column: onto Proposal's third card, which moves down one
  const proposal = await namesOnScreen(page, "proposal");
  const moving = names[0];
  saved = moveSaved(page);
  await drag(page, card(page, moving), card(page, proposal[2]), "onto");
  await saved;
  const proposalAfter = [proposal[0], proposal[1], moving, ...proposal.slice(2)];
  await expectOrder(page, api, "proposal", proposalAfter);
  await expectOrder(page, api, "new", names.slice(1));

  await page.reload();
  await expect.poll(() => namesOnScreen(page, "new")).toEqual(names.slice(1));
  await expect.poll(() => namesOnScreen(page, "proposal")).toEqual(proposalAfter);
});

test("dropping into an empty part of a column puts the card at the bottom", async ({ page, api }) => {
  const negotiation = await namesOnScreen(page, "negotiation");
  const moving = (await namesOnScreen(page, "new"))[1];
  const saved = moveSaved(page);
  await drag(page, card(page, moving), column(page, "negotiation"), "into");
  await saved;
  await expectOrder(page, api, "negotiation", [...negotiation, moving]);
});

test("Add deal in a column starts the deal at that stage, at the top", async ({ page, api }) => {
  await page.getByRole("button", { name: "Add deal in Proposal" }).click();
  const form = dialog(page);
  await expect(form.getByLabel(/^Stage/)).toHaveText(/Proposal/);
  await expect(form.getByLabel(/^Probability of close/)).toHaveValue("50");
  await form.getByLabel(/^Name/).fill("Board-made deal");
  await form.getByLabel(/^Value in USD/).fill("20000");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await expect(cards(page, "proposal").first()).toContainText("Board-made deal");
  expect((await namesFromApi(api, "proposal"))[0]).toBe("Board-made deal");
});

test("late cards show the badge, and only they do", async ({ page, api }) => {
  const deals = await board(api);
  const late = deals.filter((d) => d.late);
  expect(late.length).toBeGreaterThan(0);
  for (const d of late) await expect(card(page, d.name).getByText("Late", { exact: true })).toBeVisible();
  await expect(page.getByTestId("board").getByText("Late", { exact: true })).toHaveCount(late.length);
});

test("a move the server rejects goes back, with a message", async ({ page, api, consoleErrors }) => {
  consoleErrors.expectError(/404/);
  const deals = await board(api);
  const doomed = deals.find((d) => d.stage === "new")!;
  const negotiationCount = deals.filter((d) => d.stage === "negotiation").length;
  await api.delete(`/api/deals/${doomed.id}`);

  await drag(page, card(page, doomed.name), column(page, "negotiation"), "into");
  await expect(page.getByTestId("toast-error")).toContainText("The move wasn't saved");
  await expect(page.getByTestId("toast-error")).toContainText(doomed.name);
  await expect(column(page, "negotiation").getByTestId("column-count")).toContainText(String(negotiationCount));
  await expect(column(page, "negotiation").getByRole("heading", { name: doomed.name })).toHaveCount(0);
  // The board then reloads from the server, where the deal no longer exists.
  await expect(card(page, doomed.name)).toHaveCount(0);
});

test("two quick moves in a row, the first rejected, leave the second in place", async ({ page, api, consoleErrors }) => {
  consoleErrors.expectError(/404/);
  const deals = await board(api);
  const [first, second] = deals.filter((d) => d.stage === "new");
  const firstProposal = deals.find((d) => d.stage === "proposal")!;
  await api.delete(`/api/deals/${first.id}`);

  const hold = await holdMoves(page);
  await drag(page, card(page, first.name), card(page, firstProposal.name), "onto");
  await expect.poll(hold.count).toBe(1);
  // The second goes just below the first: onto the card that's now under it.
  await drag(page, card(page, second.name), card(page, firstProposal.name), "onto");
  await expect(cards(page, "proposal").nth(0)).toContainText(first.name);
  await expect(cards(page, "proposal").nth(1)).toContainText(second.name);

  await hold.release();
  await expect(page.getByTestId("toast-error")).toContainText(first.name);
  await expect.poll(async () => (await board(api)).find((d) => d.id === second.id)?.stage).toBe("proposal");
  await expect(cards(page, "proposal").first()).toContainText(second.name);
  await expectOrder(page, api, "proposal", [second.name, ...deals.filter((d) => d.stage === "proposal").map((d) => d.name)]);
});

test("moving a card with only the keyboard: the ⋯ menu and dnd-kit's keyboard mode", async ({ page, api }) => {
  const deals = await board(api);
  const [a, b] = deals.filter((d) => d.stage === "qualified");

  // The menu: Move to stage
  await page.getByRole("button", { name: `Move ${a.name}` }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  let saved = moveSaved(page);
  await page.getByRole("menuitem", { name: "Negotiation" }).focus();
  await page.keyboard.press("Enter");
  await saved;
  await expect(cards(page, "negotiation").first()).toContainText(a.name);
  expect((await board(api)).find((d) => d.id === a.id)).toMatchObject({ stage: "negotiation", probability: 75 });

  // The menu: Move down
  const negotiation = await namesOnScreen(page, "negotiation");
  await page.getByRole("button", { name: `Move ${a.name}` }).focus();
  await page.keyboard.press("Enter");
  saved = moveSaved(page);
  await page.getByRole("menuitem", { name: "Move down" }).focus();
  await page.keyboard.press("Enter");
  await saved;
  await expectOrder(page, api, "negotiation", [negotiation[1], a.name, ...negotiation.slice(2)]);

  // dnd-kit's keyboard mode: Space, arrow right, Space
  const target = card(page, b.name);
  await target.focus();
  await expect(target).toBeFocused();
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  saved = moveSaved(page);
  await page.keyboard.press("Space");
  await saved;
  expect((await board(api)).find((d) => d.id === b.id)!.stage).toBe("proposal");
  await expect(column(page, "proposal").getByRole("heading", { name: b.name })).toBeVisible();
  await expect(page.locator("[id^=DndLiveRegion]")).toContainText(`${b.name} dropped in Proposal`);
});
