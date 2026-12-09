import { test as base, expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { workerBackendPort } from "../playwright.config";
// @ts-expect-error plain JavaScript module
import { BACKEND_HEADER } from "../scripts/e2e-db.mjs";

/** Thin helpers over the API, through the same proxy the app uses. */
export class Api {
  constructor(private readonly request: APIRequestContext) {}

  async get<T = any>(path: string): Promise<T> {
    const response = await this.request.get(path);
    expect(response.ok(), `GET ${path}`).toBe(true);
    return response.json();
  }

  async post<T = any>(path: string, data?: unknown): Promise<T> {
    const response = await this.request.post(path, { data });
    expect(response.ok(), `POST ${path}`).toBe(true);
    return response.status() === 204 ? (undefined as T) : response.json();
  }

  async patch<T = any>(path: string, data: unknown): Promise<T> {
    const response = await this.request.patch(path, { data });
    expect(response.ok(), `PATCH ${path}`).toBe(true);
    return response.json();
  }

  async delete(path: string) {
    const response = await this.request.delete(path);
    expect(response.ok(), `DELETE ${path}`).toBe(true);
  }
}

/**
 * Every test starts from fresh sample data, and fails if the browser logs a console error or a page error.
 */
/** Console errors seen during a test. A test that causes one on purpose says so with `expectError`. */
export interface ConsoleErrors {
  /** Expects exactly `count` console errors matching `pattern`, such as the 404 of a move the server rejects. */
  expectError(pattern: RegExp, count?: number): void;
}

export const test = base.extend<{ consoleErrors: ConsoleErrors; api: Api; freshData: void }>({
  // Every request from the page and from `request` names this worker's own backend (e2e/global-setup.ts).
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use, testInfo) => {
    await use({ ...extraHTTPHeaders, [BACKEND_HEADER]: String(workerBackendPort(testInfo.parallelIndex)) });
  },
  freshData: [
    async ({ request }, use) => {
      const response = await request.post("/api/test/reset");
      expect(response.ok(), "reset the sample data").toBe(true);
      await use();
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      const expected: { pattern: RegExp; count: number }[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await use({ expectError: (pattern, count = 1) => expected.push({ pattern, count }) });
      let unexpected = errors;
      for (const { pattern, count } of expected) {
        expect(unexpected.filter((e) => pattern.test(e)), `console errors matching ${pattern}`).toHaveLength(count);
        unexpected = unexpected.filter((e) => !pattern.test(e));
      }
      expect(unexpected, "browser console errors").toEqual([]);
    },
    { auto: true },
  ],
  api: async ({ request }, use) => {
    await use(new Api(request));
  },
});

/** The open dialog (form or question). */
export const dialog = (page: Page) => page.getByRole("dialog").or(page.getByRole("alertdialog"));

/** Chooses an option in one of the app's Radix selects, found by its label. */
export async function choose(scope: Page | Locator, page: Page, label: string | RegExp, option: string) {
  await scope.getByRole("combobox", { name: label, exact: typeof label === "string" }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** Chooses an option in a searchable select (organization, contact), typing to filter first. */
export async function pick(scope: Page | Locator, page: Page, label: string | RegExp, option: string) {
  await scope.getByLabel(label, { exact: true }).click();
  await page.getByRole("combobox", { name: /^Search / }).fill(option);
  // An option's name may carry a detail after a dot, such as "Kestrel Labs · Software".
  const escaped = option.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await page.getByRole("option", { name: new RegExp(`^${escaped}( · .*)?$`) }).click();
}

/** The rows of a table, by its accessible name. */
export const rows = (page: Page, table: string) => page.getByRole("table", { name: table }).locator("tbody tr");

/** The text of one cell in each row, top to bottom. */
export async function columnTexts(page: Page, table: string, column: number) {
  return rows(page, table).evaluateAll((trs, i) => trs.map((tr) => (tr.children[i] as HTMLElement).innerText.trim()), column);
}

export { expect };
export type { Page };
