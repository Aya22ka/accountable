import { describe, expect, it } from "vitest";

import { failureReport, shouldCheck } from "./check-on-stop.mjs";

describe("shouldCheck", () => {
  it("checks when the files changed since the last run that passed", () => {
    expect(shouldCheck({ stopHookActive: false, filesNow: "tree-b", filesLastPassed: "tree-a" })).toBe(true);
    expect(shouldCheck({ stopHookActive: false, filesNow: "tree-a", filesLastPassed: undefined })).toBe(true);
  });

  it("skips when the files are just as they were when it last passed", () => {
    expect(shouldCheck({ stopHookActive: false, filesNow: "tree-a", filesLastPassed: "tree-a" })).toBe(false);
  });

  it("checks when it can't tell what the files are", () => {
    expect(shouldCheck({ stopHookActive: false, filesNow: undefined, filesLastPassed: "tree-a" })).toBe(true);
  });

  it("lets the agent stop when it already blocked once, so it can't loop", () => {
    expect(shouldCheck({ stopHookActive: true, filesNow: "tree-b", filesLastPassed: "tree-a" })).toBe(false);
  });
});

describe("failureReport", () => {
  it("asks for a fix and passes on the output without its colors", () => {
    const report = failureReport("\x1b[31mESLint  FAILED\x1b[39m\n", "check.log");
    expect(report).toContain("npm run check:quick failed");
    expect(report).toContain("ESLint  FAILED");
    expect(report).not.toContain("\x1b");
  });

  it("keeps the end of a long output, where the summary is, and says where the rest is", () => {
    const report = failureReport(`${"x".repeat(500)}Failed: ty.`, "check.log", 100);
    expect(report).toContain("Failed: ty.");
    expect(report).toContain("the whole output is in check.log");
    expect(report.length).toBeLessThan(300);
  });
});
