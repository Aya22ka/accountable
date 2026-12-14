import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SOURCE = path.dirname(fileURLToPath(import.meta.url));

function filesIn(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return statSync(file).isDirectory() ? filesIn(file) : [file];
  });
}

// Hex values and every CSS color function. Named colors aren't listed: "white" and the
// like are Tailwind's own tokens, used as classes such as text-white.
const COLOR_VALUES = [/#[0-9a-f]{3,8}\b/i, /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i];

describe("colors", () => {
  it("are named only in styles.css, as tokens that hold both modes", () => {
    const outside = filesIn(SOURCE).filter((file) => path.basename(file) !== "styles.css");
    expect(outside.length).toBeGreaterThan(50);
    const naming = outside
      .filter((file) => COLOR_VALUES.some((pattern) => pattern.test(readFileSync(file, "utf8"))))
      .map((file) => path.relative(SOURCE, file).split(path.sep).join("/"));
    expect(naming).toEqual([]);
  });
});
