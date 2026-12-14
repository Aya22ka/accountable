import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { APIRequestContext, Page } from "@playwright/test";

import { commandFor, stopTree } from "../scripts/setup.mjs";
import { stackFor } from "../scripts/test-plan.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** This Playwright worker's own servers and database. */
export const stack = stackFor(Number(process.env.TEST_PARALLEL_INDEX ?? 0), process.env.ACCOUNTABLE_DB!);
const stackEnv = { ...process.env, ACCOUNTABLE_DB: stack.database };

export const API = "/api";

function database(command: "seed" | "empty") {
  execFileSync("uv", ["run", "--no-sync", "python", "-m", "accountable.cli", command, "--yes"], {
    cwd: ROOT,
    env: stackEnv,
    stdio: "pipe",
  });
}

/** Puts the test database back to the sample data. */
export function resetToSampleData() {
  database("seed");
}

export function emptyDatabase() {
  database("empty");
}

export function isoDay(offsetDays = 0) {
  const day = new Date();
  day.setDate(day.getDate() + offsetDays);
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${date}`;
}

async function post<T>(request: APIRequestContext, route: string, data: unknown): Promise<T> {
  const reply = await request.post(`${API}${route}`, { data });
  if (!reply.ok()) throw new Error(`POST ${route} failed: ${reply.status()} ${await reply.text()}`);
  return reply.json();
}

export function addOrganization(request: APIRequestContext, name: string, values: object = {}) {
  return post<{ id: number; name: string }>(request, "/organizations", { name, ...values });
}

export function addContact(request: APIRequestContext, name: string, organization_id: number, values: object = {}) {
  return post<{ id: number; name: string }>(request, "/contacts", { name, organization_id, ...values });
}

type DealFields = {
  organization_id: number;
  main_contact_id: number;
  stage?: string;
  value?: number;
  close_date?: string;
};

export function addDeal(request: APIRequestContext, name: string, fields: DealFields) {
  return post<{ id: number; name: string }>(request, "/deals", {
    name,
    value: 10000,
    stage: "new",
    close_date: isoDay(30),
    ...fields,
  });
}

export function addActivity(request: APIRequestContext, values: object) {
  return post<{ id: number }>(request, "/activities", values);
}

/** An organization, a contact and a deal, for tests that need one of each. */
export async function addLinkedDeal(request: APIRequestContext, name: string, deal: Partial<DealFields> = {}) {
  const organization = await addOrganization(request, `${name} Ltd`);
  const contact = await addContact(request, `${name} Contact`, organization.id);
  const added = await addDeal(request, name, {
    organization_id: organization.id,
    main_contact_id: contact.id,
    ...deal,
  });
  return { organization, contact, deal: added };
}

export async function chooseInPicker(page: Page, label: string, name: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page
    .getByRole("dialog")
    .last()
    .getByPlaceholder(/^Search /)
    .fill(name);
  await page.getByRole("option", { name }).first().click();
}

export function column(page: Page, stage: string) {
  return page.getByTestId(`column-${stage}`);
}

export function card(page: Page, name: string) {
  return page.locator(`[data-deal="${name}"]`);
}

export async function cardOrder(page: Page, stage: string) {
  return column(page, stage)
    .locator("[data-deal]")
    .evaluateAll((cards) => cards.map((item) => item.getAttribute("data-deal")));
}

type Spot = { x: number; y: number };

/** Drags with several small moves, because dnd-kit needs to see the pointer travel. */
export async function dragTo(page: Page, name: string, spot: Spot) {
  const box = (await card(page, name).boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 3 });
  await page.mouse.move(spot.x, spot.y, { steps: 12 });
  await page.mouse.move(spot.x, spot.y + 1);
  await page.mouse.up();
}

/** Drops just above the named card. */
export async function dropAbove(page: Page, name: string, target: string) {
  const box = (await card(page, target).boundingBox())!;
  await dragTo(page, name, { x: box.x + box.width / 2, y: box.y + 4 });
}

/** Drops at the end of a column, scrolling it there first if it's long. */
export async function dropAtEnd(page: Page, name: string, stage: string) {
  await page.getByTestId(`cards-${stage}`).evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  const box = (await column(page, stage).boundingBox())!;
  await dragTo(page, name, { x: box.x + box.width / 2, y: box.y + box.height - 20 });
}

/** Presses keys at a person's pace, so the board has drawn each step before the next. */
export async function pressKeys(page: Page, ...keys: string[]) {
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(80);
  }
}

export const COPY_WEB_PORT = stack.copyWebPort;
export const COPY_API_PORT = stack.copyApiPort;
export const COPY_URL = `http://127.0.0.1:${COPY_WEB_PORT}`;
/** The address the app prints. Tests use the number, so a slow name lookup can't stall them. */
export const COPY_ADDRESS = `http://localhost:${COPY_WEB_PORT}`;

/** A separate copy of the app, for tests that stop and restart it. */
export type AppCopy = {
  output: () => string;
  stop: (signal?: NodeJS.Signals) => Promise<number | null>;
};

export function makeCopyFolder() {
  const folder = mkdtempSync(path.join(tmpdir(), "accountable-copy-"));
  return {
    folder,
    database: path.join(folder, "copy.db"),
    // On Windows a stopped server can hold its files for a moment after it exits, so the removal retries.
    remove: () => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }),
  };
}

export function copyEnv(database: string, extra: Record<string, string> = {}) {
  return {
    ...process.env,
    ACCOUNTABLE_DB: database,
    ACCOUNTABLE_WEB_PORT: String(COPY_WEB_PORT),
    ACCOUNTABLE_API_PORT: String(COPY_API_PORT),
    ACCOUNTABLE_VITE_CACHE: `${database}.vite`,
    ...extra,
  };
}

function trackedProcess(child: ChildProcess) {
  let output = "";
  child.stdout?.on("data", (chunk) => (output += chunk));
  child.stderr?.on("data", (chunk) => (output += chunk));
  const exited = new Promise<number | null>((resolve) => child.on("exit", (code) => resolve(code)));
  return { output: () => output, exited };
}

export function runDevScript(env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, ["scripts/dev.mjs"], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  return { child, ...trackedProcess(child) };
}

export async function startCopy(database: string, extra: Record<string, string> = {}): Promise<AppCopy> {
  const { child, output, exited } = runDevScript(copyEnv(database, extra));
  const deadline = Date.now() + 60_000;
  while (!output().includes("Accountable is running at")) {
    if (Date.now() > deadline || child.exitCode !== null) throw new Error(`The copy didn't start:\n${output()}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return {
    output,
    stop: async (signal = "SIGINT") => {
      stopTree(child, signal);
      const code = await exited;
      await untilCopyPortsClose();
      return code;
    },
  };
}

// The servers can hold their ports for a moment after the script has exited,
// and a copy started straight after would find them taken.
async function untilCopyPortsClose() {
  const deadline = Date.now() + 10_000;
  while ((await portIsOpen(COPY_WEB_PORT)) || (await portIsOpen(COPY_API_PORT))) {
    if (Date.now() > deadline)
      throw new Error("The copy's servers still held their ports 10 seconds after it stopped.");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export function portIsOpen(port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

export function dataCommand(database: string, command: "seed" | "empty", extra: string[] = [], input?: string) {
  // npm is npm.cmd on Windows, which only cmd.exe can start.
  const [program, args] = commandFor("npm", ["run", "--silent", command, "--", ...extra]);
  try {
    return execFileSync(program, args, {
      cwd: ROOT,
      env: copyEnv(database),
      input: input ?? "",
      stdio: ["pipe", "pipe", "pipe"],
      encoding: "utf8",
    });
  } catch (error) {
    return (error as { stdout?: string }).stdout ?? "";
  }
}

const HOLD_WRITES = `
import os, sqlite3, sys
connection = sqlite3.connect(os.environ["ACCOUNTABLE_DB"], isolation_level=None)
connection.execute("BEGIN IMMEDIATE")
print("locked", flush=True)
sys.stdin.read()
connection.execute("COMMIT")
`;

/**
 * Makes saves really slow, the way a running npm run seed does, with nothing faked
 * in the browser. Saves wait until the function this returns is called.
 */
export async function holdDatabaseWrites() {
  const child = spawn("uv", ["run", "--no-sync", "python", "-c", HOLD_WRITES], {
    cwd: ROOT,
    env: stackEnv,
    stdio: ["pipe", "pipe", "inherit"],
  });
  await new Promise<void>((resolve) => child.stdout!.once("data", () => resolve()));
  return () => child.stdin!.end();
}

export function fillToLimits() {
  execFileSync("uv", ["run", "--no-sync", "python", "backend/tests/limits_data.py"], {
    cwd: ROOT,
    env: stackEnv,
    stdio: "pipe",
  });
}

/** Picks up a card and holds it over a spot, leaving the mouse button down. */
export async function holdOver(page: Page, name: string, spot: Spot) {
  const box = (await card(page, name).boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 3 });
  await page.mouse.move(spot.x, spot.y, { steps: 12 });
  await page.mouse.move(spot.x, spot.y + 1);
}

export type LowContrast = { text: string; color: string; background: string; ratio: number };

/**
 * Every visible text inside `scope` that reads below 4.5:1 against what's painted under it,
 * including the chart fills under SVG labels. The spec's exceptions are left out: white on the
 * brand's Cerulean and Raspberry, and disabled controls. Text that's scrolled away or covered is skipped.
 */
export function lowContrastText(page: Page, scope = "body"): Promise<LowContrast[]> {
  return page.evaluate((selector) => {
    type Rgba = [number, number, number, number];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;

    // Chrome reports some colors as oklab() or color(), so the canvas turns any of them into bytes.
    function parse(color: string): Rgba {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
      return [red, green, blue, alpha / 255];
    }

    const over = (top: Rgba, under: Rgba): Rgba => {
      const mix = (index: number) => top[index] * top[3] + under[index] * (1 - top[3]);
      return [mix(0), mix(1), mix(2), 1];
    };

    const luminance = ([red, green, blue]: Rgba) => {
      const linear = (channel: number) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
    };

    const ratio = (one: Rgba, two: Rgba) => {
      const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    };

    const SHAPES = new Set(["path", "rect", "circle", "ellipse", "polygon"]);

    /** What an element paints under any text above it. */
    function paint(element: Element): Rgba | null {
      const style = getComputedStyle(element);
      if (element instanceof SVGElement && SHAPES.has(element.tagName)) {
        if (!/^(rgb|oklab|color|#)/.test(style.fill)) return null;
        const fill = parse(style.fill);
        fill[3] *= Number(style.fillOpacity) * Number(style.opacity);
        return fill[3] > 0 ? fill : null;
      }
      if (element instanceof SVGElement && element.tagName !== "svg") return null;
      const background = parse(style.backgroundColor);
      return background[3] > 0 ? background : null;
    }

    function isShown(element: Element, x: number, y: number) {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
      if (getComputedStyle(element).visibility !== "visible") return false;
      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (Number(style.opacity) === 0) return false;
        if (style.overflowX !== "visible" || style.overflowY !== "visible") {
          const box = node.getBoundingClientRect();
          if (x < box.left || x > box.right || y < box.top || y > box.bottom) return false;
        }
      }
      return true;
    }

    /** The layers under the text, top first, or null if something else covers it. */
    function layersUnder(element: Element, x: number, y: number): Rgba[] | null {
      const stack = document.elementsFromPoint(x, y);
      const at = stack.findIndex((item) => item === element || item.contains(element));
      if (at === -1) return null;
      const above = stack.slice(0, at).filter((item) => !element.contains(item));
      if (above.some((item) => paint(item))) return null;
      const own = element instanceof SVGElement ? [] : [element];
      const below = stack.slice(stack[at] === element ? at + 1 : at);
      return [...own, ...below].map(paint).filter((layer): layer is Rgba => layer !== null);
    }

    const WHITE: Rgba = [255, 255, 255, 1];
    const BRAND_EXCEPTIONS = ["#118ab2", "#ef476f"].map(parse);
    const same = (one: Rgba, two: Rgba) => one.slice(0, 3).every((value, index) => Math.abs(value - two[index]) < 1);
    const show = (color: Rgba) => `rgb(${color.slice(0, 3).map(Math.round).join(", ")})`;

    /** The problem with one text, or null if it reads well, is hidden or is an agreed exception. */
    function check(node: Node, element: Element): LowContrast | null {
      if (element.closest(':disabled, [aria-disabled="true"], script, style')) return null;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return null;
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      if (!isShown(element, x, y)) return null;

      const layers = layersUnder(element, x, y);
      if (!layers) return null;
      const background = layers.reverse().reduce((under, layer) => over(layer, under), WHITE);
      const style = getComputedStyle(element);
      const color = over(parse(element instanceof SVGElement ? style.fill : style.color), background);
      if (same(color, WHITE) && BRAND_EXCEPTIONS.some((brand) => same(background, brand))) return null;

      const reached = ratio(color, background);
      if (reached >= 4.5) return null;
      return {
        text: node.textContent!.trim().slice(0, 40),
        color: show(color),
        background: show(background),
        ratio: Math.round(reached * 100) / 100,
      };
    }

    const root = document.querySelector(selector);
    if (!root) throw new Error(`Nothing matches ${selector}`);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const checked = new Set<Element>();
    const problems: LowContrast[] = [];

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (!element || checked.has(element) || !node.textContent?.trim()) continue;
      checked.add(element);
      const problem = check(node, element);
      if (problem) problems.push(problem);
    }
    return problems;
  }, scope);
}
