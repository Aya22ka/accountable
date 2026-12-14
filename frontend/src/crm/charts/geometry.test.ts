import { describe, expect, it } from "vitest";

import { REVENUE_MARGIN, funnelWidths, moneyLabelOnFill, revenueEdges } from "./geometry";

// The mockup's funnel figures, and the funnel's width at each window size.
const VALUES = [1920500, 1573500, 1100500, 754500, 494500];
const AT_1440 = 572;
const AT_1280 = 472;

describe("funnelWidths", () => {
  it.each([AT_1440, AT_1280])("keeps every stage in proportion to its value at a width of %i", (width) => {
    const widths = funnelWidths(VALUES, width);
    const room = width - 196 - 6;
    VALUES.forEach((value, index) => {
      expect(widths[index]).toBeCloseTo((value / VALUES[0]) * room, 5);
    });
  });

  it("gives the funnel a spout narrower than its last stage", () => {
    const widths = funnelWidths(VALUES, AT_1280);
    expect(widths).toHaveLength(VALUES.length + 1);
    expect(widths[5]).toBeCloseTo(widths[4] * 0.68, 5);
  });

  it("keeps a small stage wide enough for its name", () => {
    const widths = funnelWidths([1000000, 1000, 1000, 1000, 0], AT_1280);
    expect(widths.slice(1, 4)).toEqual([100, 100, 100]);
    expect(widths[4]).toBe(60);
  });

  it("never gets wider on the way down", () => {
    for (const values of [VALUES, [5000, 5000, 5000, 5000, 5000], [1000000, 900, 800, 700, 0], [0, 0, 0, 0, 0]]) {
      const widths = funnelWidths(values, AT_1280);
      widths.slice(1).forEach((width, index) => {
        expect(width).toBeLessThanOrEqual(widths[index]);
      });
    }
  });
});

describe("revenueEdges", () => {
  const { top, right, bottom, left } = REVENUE_MARGIN;

  it.each([
    [992, 335],
    [832, 261],
  ])("puts the months and the zero line at the same margins at %i by %i", (width, height) => {
    const edges = revenueEdges(width, height, 12, 100000);
    const xAt = (month: number) => ((month - edges.left) / (edges.right - edges.left)) * width;
    const yAt = (value: number) => top + ((100000 - value) / (100000 - edges.bottom)) * (height - top);

    expect(xAt(0)).toBeCloseTo(left, 5);
    expect(xAt(11)).toBeCloseTo(width - right, 5);
    expect(yAt(0)).toBeCloseTo(height - bottom, 5);
  });
});

describe("moneyLabelOnFill", () => {
  const TICKS = [25000, 50000, 75000, 100000];
  const onFill = (height: number, lastRevenue: number) =>
    TICKS.filter((value) => moneyLabelOnFill(value, { height, top: 100000, lastRevenue }));

  it.each([335, 261])("puts the labels below the last month's revenue on the fill at a height of %i", (height) => {
    expect(onFill(height, 84500)).toEqual([25000, 50000, 75000]);
  });

  it("keeps every label off a fill that stays low", () => {
    expect(onFill(335, 10000)).toEqual([]);
  });

  it("keeps the top label above the fill when the last month is the highest", () => {
    expect(onFill(335, 100000)).toEqual([25000, 50000, 75000]);
  });

  it("goes by where the middle of a label falls, when the fill reaches only part of it", () => {
    const { top, bottom } = REVENUE_MARGIN;
    const height = 335;
    const pixelsPerDollar = (height - top - bottom) / 100000;
    const justBelow = 75000 + 12 / pixelsPerDollar; // The middle is 10px up, so 12px puts it on the fill.
    const justAbove = 75000 + 8 / pixelsPerDollar;
    expect(onFill(height, justBelow)).toContain(75000);
    expect(onFill(height, justAbove)).not.toContain(75000);
  });
});
