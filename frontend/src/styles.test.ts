import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "styles.css"), "utf8");

/** The text inside the braces that follow a selector, nested blocks included. */
function blockAfter(selector: string) {
  const open = CSS.indexOf("{", CSS.indexOf(selector));
  let depth = 0;
  for (let index = open; index < CSS.length; index++) {
    if (CSS[index] === "{") depth++;
    if (CSS[index] === "}" && --depth === 0) return CSS.slice(open + 1, index);
  }
  throw new Error(`No block after ${selector}`);
}

function colorsIn(block: string) {
  const colors = new Map<string, string>();
  for (const [, name, hex] of block.matchAll(/--color-([a-z-]+):\s*#([0-9a-f]{6})\b/g)) colors.set(name, hex);
  return colors;
}

const LIGHT = colorsIn(blockAfter("@theme"));
const MODES = {
  light: LIGHT,
  dark: new Map([...LIGHT, ...colorsIn(blockAfter(':root[data-theme="dark"]'))]),
};

function luminance(token: string, colors: Map<string, string>) {
  // White is Tailwind's own token, so it isn't in styles.css.
  if (token === "white") return 1;
  const hex = colors.get(token);
  if (!hex) throw new Error(`No --color-${token} in styles.css`);
  const [red, green, blue] = [0, 2, 4].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(text: string, background: string, colors: Map<string, string>) {
  const [lighter, darker] = [luminance(text, colors), luminance(background, colors)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

// The spec's contrast pairs (Q5 and the color tokens): small text at 4.5:1, focus rings at 3:1.
const PAIRS: [text: string, background: string, least: number][] = [
  ["ink", "page", 4.5],
  ["ink", "panel", 4.5],
  ["ink", "late-tint", 4.5],
  ["muted", "page", 4.5],
  ["muted", "panel", 4.5],
  ["muted", "late-tint", 4.5],
  ["on-fill", "sea-green", 4.5],
  ["on-fill", "marigold", 4.5],
  ["on-fill", "coral", 4.5],
  ["won-ink", "won-fill", 4.5],
  ["sea-green-text", "page", 4.5],
  ["sea-green-text", "panel", 4.5],
  ["marigold-text", "page", 4.5],
  ["marigold-text", "panel", 4.5],
  ["white", "chip-info", 4.5],
  ["white", "chip-alert", 4.5],
  ["cerulean", "page", 3],
];

describe.each(Object.entries(MODES))("in %s mode", (_mode, colors) => {
  it.each(PAIRS)("%s on %s reaches %d:1", (text, background, least) => {
    expect(contrast(text, background, colors)).toBeGreaterThanOrEqual(least);
  });
});

describe("dark mode", () => {
  it("changes the tokens the spec gives a dark value, and keeps the rest", () => {
    const changed = [...MODES.dark].filter(([name, hex]) => LIGHT.get(name) !== hex).map(([name]) => name);
    expect(changed.sort()).toEqual(
      [
        "bar-soft",
        "grid",
        "ink",
        "late-tint",
        "marigold-text",
        "muted",
        "page",
        "panel",
        "rule",
        "sea-green-text",
        "won-fill",
        "won-ink",
      ].sort(),
    );
  });

  it("swaps Midnight and Sea Mist for Won", () => {
    expect(MODES.dark.get("won-fill")).toBe(LIGHT.get("won-ink"));
    expect(MODES.dark.get("won-ink")).toBe(LIGHT.get("won-fill"));
  });
});
