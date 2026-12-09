// Criterion 8: everything with only the keyboard, with focus visible at every step.
import { test, expect, type Page } from "./fixtures";
import type { Locator } from "@playwright/test";

/** The focused element shows a focus ring (an outline), or is a highlighted menu or list item. */
async function expectFocusVisible(page: Page) {
  const focus = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { ok: false, what: "nothing focused" };
    const style = getComputedStyle(el);
    const outlined = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
    const highlighted = el.hasAttribute("data-highlighted");
    const what = `${el.tagName.toLowerCase()} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? ""}`;
    return { ok: outlined || highlighted, what };
  });
  expect(focus.ok, `focus visible on ${focus.what}`).toBe(true);
}

/** Presses Tab (or Shift+Tab) until `target` has focus, checking focus is visible after every press. */
async function tabTo(page: Page, target: Locator, { back = false, max = 60 } = {}) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(back ? "Shift+Tab" : "Tab");
    await expectFocusVisible(page);
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error(`Couldn't reach ${target} with the Tab key`);
}

/** Moves through a menu with the arrow keys to the item, then presses Enter. */
async function chooseInMenu(page: Page, item: string) {
  for (let i = 0; i < 12; i++) {
    const current = await page.evaluate(() => document.activeElement?.textContent?.trim());
    await expectFocusVisible(page);
    if (current === item) {
      await page.keyboard.press("Enter");
      return;
    }
    await page.keyboard.press("ArrowDown");
  }
  throw new Error(`No menu item "${item}"`);
}

const sections = (page: Page) => page.getByRole("navigation", { name: "Sections" });

test("the sidebar, a new contact, an edit and an activity, with only the keyboard", async ({ page, api }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  // The skip link comes first
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await expectFocusVisible(page);

  // Through the sidebar to Contacts
  await tabTo(page, sections(page).getByRole("link", { name: "Contacts" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Contacts" })).toBeVisible();

  // Add a contact
  await tabTo(page, page.getByRole("button", { name: "Add contact" }));
  await page.keyboard.press("Enter");
  const form = page.getByRole("dialog");
  await expect(form.getByLabel(/^Name/)).toBeFocused();
  await expectFocusVisible(page);
  await page.keyboard.type("Keyboard Kim");
  await page.keyboard.press("Enter");
  await expect(form).toBeHidden();
  await expect(page.getByTestId("toast-success")).toHaveText(/Contact saved/);

  // Find it and edit it
  await tabTo(page, page.getByLabel("Search contacts"));
  await page.keyboard.type("keyboard kim");
  // Fast typing keeps every key while the URL catches up
  await expect(page.getByLabel("Search contacts")).toHaveValue("keyboard kim");
  await tabTo(page, page.getByRole("button", { name: "Edit Keyboard Kim" }));
  await page.keyboard.press("Enter");
  await tabTo(page, form.getByLabel("Job title"));
  await page.keyboard.type("Buyer");
  await page.keyboard.press("Enter");
  await expect(form).toBeHidden();
  await expect(page.getByRole("table", { name: "Contacts" }).locator("tbody tr").first()).toContainText("Buyer");

  // Open it and log an activity
  await tabTo(page, page.getByRole("link", { name: "Keyboard Kim" }), { back: true });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Keyboard Kim" })).toBeVisible();
  await tabTo(page, page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "Log activity" }));
  await page.keyboard.press("Enter");
  const activity = page.getByRole("dialog", { name: "Log activity" });
  await tabTo(page, activity.getByLabel(/^Description/));
  await page.keyboard.type("Called from the keyboard");
  await tabTo(page, activity.getByRole("button", { name: "Log activity" }));
  await page.keyboard.press("Enter");
  await expect(activity).toBeHidden();
  await expect(page.getByTestId("timeline-entry").first()).toContainText("Called from the keyboard");

  const contacts = await api.get<{ name: string; job_title: string | null }[]>("/api/contacts");
  expect(contacts.find((c) => c.name === "Keyboard Kim")?.job_title).toBe("Buyer");
});

test("moving deals on the pipeline, a follow-up done and the dashboard range, with only the keyboard", async ({ page, api }) => {
  const deals = (await api.get<{ deals: { id: number; name: string; stage: string }[] }>("/api/pipeline")).deals;
  const [first, second] = deals.filter((d) => d.stage === "new");

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await tabTo(page, sections(page).getByRole("link", { name: "Pipeline" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();

  // The "⋯" menu: Move to stage
  await tabTo(page, page.getByRole("button", { name: `Move ${first.name}` }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await chooseInMenu(page, "Proposal");
  await expect(page.getByTestId("column-proposal").getByTestId("deal-card").first()).toContainText(first.name);
  await expect.poll(async () => (await api.get(`/api/deals/${first.id}`)).stage).toBe("proposal");

  // dnd-kit's keyboard mode: pick up, one column right, drop
  await tabTo(page, page.getByTestId("deal-card").filter({ hasText: second.name }));
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await expect(page.getByTestId("column-qualified").getByRole("heading", { name: second.name })).toBeVisible();
  await expect.poll(async () => (await api.get(`/api/deals/${second.id}`)).stage).toBe("qualified");

  // Back to the dashboard: mark a follow-up done, then change the range
  await tabTo(page, sections(page).getByRole("link", { name: "Dashboard" }), { back: true, max: 200 });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  const overdue = page.getByTestId("overdue").getByTestId("follow-up");
  const before = await overdue.count();
  const text = (await overdue.first().locator("div").first().innerText()).split("\n")[0];
  await tabTo(page, overdue.first().getByRole("checkbox"), { max: 120 });
  await page.keyboard.press("Space");
  await expect(overdue).toHaveCount(before - 1);
  await expect(page.getByTestId("overdue").getByText(text, { exact: true })).toHaveCount(0);

  await tabTo(page, page.getByRole("group", { name: "Range" }).getByRole("button", { name: "3 months" }), { back: true, max: 120 });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/range=3m/);
  await expect(page.getByTestId("dashboard")).toHaveAttribute("data-range", "3m");
});
