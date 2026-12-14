import { act, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";

import { mockApi, renderApp, user } from "../test-utils";
import { Icon } from "./Icon";
import { Shell } from "./Shell";

function drawn(name: "sun" | "moon") {
  const { container, unmount } = render(<Icon name={name} size={18} />);
  const markup = container.innerHTML;
  unmount();
  return markup;
}

function showShell() {
  mockApi({});
  return renderApp(<Shell />);
}

const toggle = () => screen.getByRole("button", { name: /^Switch to (dark|light) mode$/ });

/** The button's name for screen readers, which is also its tooltip. */
function expectLabel(label: string) {
  expect(screen.getByRole("button", { name: label })).toBe(toggle());
  expect(toggle().title).toBe(label);
}

const pageMode = () => document.documentElement.dataset.theme;
const themeOf = (message: Element) => message.closest("[data-sonner-toaster]")?.getAttribute("data-sonner-theme");

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("the mode toggle", () => {
  it("offers dark mode, with a moon, in light mode", () => {
    showShell();
    expectLabel("Switch to dark mode");
    expect(toggle().innerHTML).toBe(drawn("moon"));
  });

  it("offers light mode, with a sun, in dark mode", () => {
    localStorage.setItem("accountable-theme", "dark");
    showShell();
    expectLabel("Switch to light mode");
    expect(toggle().innerHTML).toBe(drawn("sun"));
  });

  it("switches the mode and the icon when pressed, and back again", async () => {
    showShell();

    await user().click(toggle());
    expect(pageMode()).toBe("dark");
    expectLabel("Switch to light mode");
    expect(toggle().innerHTML).toBe(drawn("sun"));

    await user().click(toggle());
    expect(pageMode()).toBeUndefined();
    expectLabel("Switch to dark mode");
    expect(toggle().innerHTML).toBe(drawn("moon"));
  });

  it("is reached with Tab and pressed with Enter or Space", async () => {
    showShell();
    const keyboard = user();
    for (let step = 0; step < 10 && document.activeElement !== toggle(); step++) await keyboard.tab();
    expect(document.activeElement).toBe(toggle());

    await keyboard.keyboard("{Enter}");
    expect(pageMode()).toBe("dark");
    await keyboard.keyboard(" ");
    expect(pageMode()).toBeUndefined();
  });

  it("gives messages the same mode", async () => {
    showShell();
    act(() => void toast("Deal saved."));
    const toaster = await screen.findByText("Deal saved.");
    expect(themeOf(toaster)).toBe("light");

    await user().click(toggle());
    expect(themeOf(toaster)).toBe("dark");
  });
});
