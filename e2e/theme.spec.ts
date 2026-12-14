import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { lowContrastText, resetToSampleData } from "./helpers";

test.beforeEach(resetToSampleData);

// The spec's color tokens, as the browser reports them.
const LIGHT = { page: "rgb(240, 244, 245)", panel: "rgb(255, 255, 255)", ink: "rgb(7, 59, 76)" };
const DARK = { page: "rgb(4, 35, 46)", panel: "rgb(0, 0, 0)", ink: "rgb(205, 216, 219)" };
const DARK_EDGE = /rgb\(47, 78, 88\) 0px 0px 0px 1px/;

const toggle = (page: Page) => page.getByRole("button", { name: /^Switch to (dark|light) mode$/ });

async function expectSurfaces(page: Page, colors: typeof LIGHT) {
  await expect(page.locator("body")).toHaveCSS("background-color", colors.page);
  await expect(page.getByRole("banner")).toHaveCSS("background-color", colors.panel);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", colors.ink);
}

async function expectDark(page: Page) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(toggle(page)).toHaveAccessibleName("Switch to light mode");
  await expectSurfaces(page, DARK);
}

async function expectLight(page: Page) {
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  await expect(toggle(page)).toHaveAccessibleName("Switch to dark mode");
  await expectSurfaces(page, LIGHT);
}

async function openInDark(page: Page, address = "/") {
  await page.goto(address);
  await toggle(page).click();
  await expectDark(page);
}

test("a new browser opens in light mode, offering dark", async ({ page }) => {
  await page.goto("/");
  await expectLight(page);
});

test("the toggle turns the page, panels and top bar dark straight away, and back", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("pipeline-band")).toBeVisible();
  const followUps = page
    .getByRole("heading", { name: "Follow-ups" })
    .locator("xpath=ancestor::*[contains(@class, 'panel')][1]");

  await toggle(page).click();
  await expectDark(page);
  await expect(followUps).toHaveCSS("background-color", DARK.panel);

  await toggle(page).click();
  await expectLight(page);
  await expect(followUps).toHaveCSS("background-color", LIGHT.panel);
});

test("the choice is remembered after a reload and in a new tab, and so is going back to light", async ({
  page,
  context,
}) => {
  await openInDark(page, "/pipeline");

  await page.reload();
  await expectDark(page);

  const tab = await context.newPage();
  await tab.goto("/contacts");
  await expectDark(tab);
  await tab.close();

  await toggle(page).click();
  await expectLight(page);
  await page.reload();
  await expectLight(page);
});

test("every section, a record page, the dialogs, the picker and a message are dark", async ({ page }) => {
  await openInDark(page);

  for (const section of ["Organizations", "Contacts", "Deals", "Pipeline", "Dashboard"]) {
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: section }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(section);
    await expectSurfaces(page, DARK);
  }

  await page.goto("/organizations");
  const first = page.getByRole("row").nth(1).getByRole("link").first();
  const name = (await first.textContent())!;
  await first.click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expectSurfaces(page, DARK);

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const form = page.getByRole("dialog");
  await expect(form).toHaveCSS("background-color", DARK.panel);
  await expect(form).toHaveCSS("box-shadow", DARK_EDGE);
  await form.getByRole("button", { name: "Save organization" }).click();
  const message = page.locator("[data-sonner-toast]").filter({ hasText: "Organization saved." });
  await expect(message).toHaveCSS("background-color", DARK.panel);
  await expect(message).toHaveCSS("color", DARK.ink);
  await expect(message).toHaveCSS("border-color", "rgb(47, 78, 88)");

  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  await page.getByRole("combobox", { name: "Organization" }).click();
  const picker = page.getByRole("dialog").last();
  await expect(picker.getByRole("option").first()).toBeVisible();
  await expect(picker).toHaveCSS("background-color", DARK.panel);
  await expect(picker).toHaveCSS("box-shadow", DARK_EDGE);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page
    .getByRole("button", { name: /^Delete / })
    .first()
    .click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toHaveCSS("background-color", DARK.panel);
  await expect(confirm).toHaveCSS("box-shadow", DARK_EDGE);
});

test("a dark page is dark before any script runs, so it never flashes light", async ({ page }) => {
  await openInDark(page);

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/src/main.tsx", async (route) => {
    await held;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await page.waitForFunction(() => document.body !== null);

  const before = await page.evaluate(() => ({
    started: document.getElementById("root")!.childElementCount > 0,
    background: getComputedStyle(document.body).backgroundColor,
  }));
  expect(before).toEqual({ started: false, background: DARK.page });

  release();
  await expectDark(page);
});

test("the toggle is reached with Tab, shows the focus ring, and works with Enter and Space", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("pipeline-band")).toBeVisible();
  for (let step = 0; step < 12; step++) {
    if (await toggle(page).evaluate((button) => button === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(toggle(page)).toBeFocused();
  // Checked one part at a time, because browsers write the outline shorthand in different orders.
  await expect(toggle(page)).toHaveCSS("outline-style", "solid");
  await expect(toggle(page)).toHaveCSS("outline-width", "2px");
  await expect(toggle(page)).toHaveCSS("outline-color", "rgb(17, 138, 178)");

  await page.keyboard.press("Enter");
  await expectDark(page);
  await page.keyboard.press("Space");
  await expectLight(page);
});

const SCREENS = ["/", "/organizations", "/contacts", "/deals", "/pipeline"];
const RECORDS = ["/organizations", "/contacts", "/deals"];

async function readyToRead(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

for (const mode of ["light", "dark"]) {
  test(`every text in ${mode} mode reaches 4.5:1 on every screen and in a dialog`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (mode === "dark") await openInDark(page);

    for (const address of SCREENS) {
      await page.goto(address);
      await readyToRead(page);
      expect(await lowContrastText(page), address).toEqual([]);
    }

    for (const list of RECORDS) {
      await page.goto(list);
      await page.getByRole("row").nth(1).getByRole("link").first().click();
      await readyToRead(page);
      expect(await lowContrastText(page), `a record from ${list}`).toEqual([]);
    }

    await page.goto("/deals");
    await page.getByRole("button", { name: "Add deal" }).click();
    await page.getByRole("button", { name: "Save deal" }).click();
    await expect(page.getByText("Enter a name", { exact: true })).toBeVisible();
    expect(await lowContrastText(page, '[role="dialog"]'), "the deal form").toEqual([]);
  });
}
