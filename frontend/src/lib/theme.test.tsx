import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { storedMode, useTheme } from "./theme";

const KEY = "accountable-theme";

function blockStorage() {
  const blocked = () => {
    throw new DOMException("Access is denied for this document.", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
}

const pageMode = () => document.documentElement.dataset.theme;

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("storedMode", () => {
  it("is light when nothing is stored", () => {
    expect(storedMode()).toBe("light");
  });

  it.each(["light", "Dark", "true", ""])("is light when %j is stored", (value) => {
    localStorage.setItem(KEY, value);
    expect(storedMode()).toBe("light");
  });

  it("is dark when dark is stored", () => {
    localStorage.setItem(KEY, "dark");
    expect(storedMode()).toBe("dark");
  });

  it("is light, without an error, when the browser blocks storage", () => {
    localStorage.setItem(KEY, "dark");
    blockStorage();
    expect(storedMode()).toBe("light");
  });
});

describe("useTheme", () => {
  it("opens in the stored mode", () => {
    localStorage.setItem(KEY, "dark");
    const { result } = renderHook(useTheme);
    expect(result.current.mode).toBe("dark");
    expect(pageMode()).toBe("dark");
  });

  it("opens in light mode, with no attribute, when nothing is stored", () => {
    const { result } = renderHook(useTheme);
    expect(result.current.mode).toBe("light");
    expect(pageMode()).toBeUndefined();
  });

  it("sets the attribute and stores dark, then clears it and stores light", () => {
    const { result } = renderHook(useTheme);

    act(() => result.current.toggle());
    expect(result.current.mode).toBe("dark");
    expect(pageMode()).toBe("dark");
    expect(localStorage.getItem(KEY)).toBe("dark");

    act(() => result.current.toggle());
    expect(result.current.mode).toBe("light");
    expect(pageMode()).toBeUndefined();
    expect(localStorage.getItem(KEY)).toBe("light");
  });

  it("still switches when the browser blocks storage", () => {
    blockStorage();
    const { result } = renderHook(useTheme);

    act(() => result.current.toggle());
    expect(result.current.mode).toBe("dark");
    expect(pageMode()).toBe("dark");
  });
});
