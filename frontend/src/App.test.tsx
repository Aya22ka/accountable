import { act, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { App, queryClient } from "./App";
import { formatDate, todayIso } from "./lib/dates";
import { META, mockApi, user } from "./test-utils";

const SECTIONS = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"];

/** The app keeps one router for the whole page, so each test starts by going to its address. */
function visit(path: string) {
  act(() => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

function start(path = "/") {
  queryClient.clear();
  const calls = mockApi({ "GET /meta": META });
  visit(path);
  render(<App />);
  return calls;
}

function topBar() {
  return within(screen.getByRole("navigation", { name: "Sections" }));
}

function section(name: string) {
  return topBar().getByRole("link", { name });
}

beforeEach(() => {
  visit("/");
});

describe("the app", () => {
  it("opens on the Dashboard", async () => {
    start();
    expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    expect(section("Dashboard").getAttribute("aria-current")).toBe("page");
  });

  it("fetches the stages and statuses straight away, because forms need them", async () => {
    const calls = start();
    await waitFor(() => expect(calls.some((call) => call.path === "/meta")).toBe(true));
  });

  it("links to the five sections from a top bar", () => {
    start();
    expect(
      topBar()
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(SECTIONS);
    expect(SECTIONS.map((name) => section(name).getAttribute("href"))).toEqual([
      "/",
      "/organizations",
      "/contacts",
      "/deals",
      "/pipeline",
    ]);
  });

  it("shows today's date in the top bar", () => {
    start();
    expect(screen.getByRole("banner").textContent).toContain(formatDate(todayIso()));
  });

  it("marks the section that's open", async () => {
    start();
    await user().click(section("Pipeline"));
    expect(await screen.findByRole("heading", { level: 1, name: "Pipeline" })).toBeTruthy();
    expect(section("Pipeline").getAttribute("aria-current")).toBe("page");
    expect(section("Dashboard").getAttribute("aria-current")).toBeNull();
  });

  it("marks a section while one of its records is open", async () => {
    start("/deals/abc");
    expect(await screen.findByRole("heading", { level: 1, name: "This deal no longer exists" })).toBeTruthy();
    expect(section("Deals").getAttribute("aria-current")).toBe("page");
  });

  it("says when a page doesn't exist, keeping the top bar", async () => {
    start("/nowhere");
    expect(await screen.findByRole("heading", { level: 1, name: "This page no longer exists" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Dashboard" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeTruthy();
  });

  it("names the page in the browser's tab", async () => {
    start("/nowhere");
    await waitFor(() => expect(document.title).toBe("This page no longer exists | Accountable"));
  });
});
