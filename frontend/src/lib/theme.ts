import { useLayoutEffect, useState } from "react";

export type Mode = "light" | "dark";

// index.html reads the same key before the first paint, so the page never flashes light.
const KEY = "accountable-theme";

/**
 * The mode this browser last chose. Anything but "dark" means light, and so does storage
 * that can't be read: Chrome throws when the person blocks site data.
 */
export function storedMode(): Mode {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function storeMode(mode: Mode) {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Blocked storage: the choice lasts until the page reloads, which is all it can do.
  }
}

/** Dark mode replaces the color tokens under this attribute, in styles.css. */
function applyMode(mode: Mode) {
  if (mode === "dark") document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
}

export function useTheme() {
  const [mode, setMode] = useState(storedMode);

  // Before the browser paints, so the switch is instant.
  useLayoutEffect(() => applyMode(mode), [mode]);

  function toggle() {
    const next = mode === "dark" ? "light" : "dark";
    storeMode(next);
    setMode(next);
  }

  return { mode, toggle };
}
