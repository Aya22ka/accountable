// npm run check: the formatters, linters, type checkers and secret scan, then npm test.
// It runs them all, even after a failure, and fails if any of them failed.
// npm run check:quick does the same without the end-to-end and speed tests.

import path from "node:path";

import { ROOT, setup, start } from "./setup.mjs";

const quick = process.argv.includes("--quick");

const node = process.execPath;
const bin = (...parts) => path.join(ROOT, "node_modules", ...parts);
const uv = (...args) => ({ command: "uv", args: ["run", "--no-sync", ...args] });

const GITLEAKS_HELP =
  "gitleaks isn't installed. Install it from https://github.com/gitleaks/gitleaks#installing " +
  "(winget install Gitleaks.Gitleaks, or brew install gitleaks) and try again.";
const gitleaks = (...args) => ({
  command: "gitleaks",
  args: [...args, "--redact", "--no-banner", "--config", ".gitleaks.toml"],
  missing: GITLEAKS_HELP,
});

// These read the code without changing it, so they run side by side.
const staticChecks = [
  { name: "Prettier", command: node, args: [bin("prettier", "bin", "prettier.cjs"), "--check", "."] },
  { name: "ESLint", command: node, args: [bin("eslint", "bin", "eslint.js"), ".", "--max-warnings=0"] },
  { name: "ruff format", ...uv("ruff", "format", "--check", "backend") },
  { name: "ruff check", ...uv("ruff", "check", "backend") },
  { name: "ty", ...uv("ty", "check", "backend") },
  { name: "gitleaks, history", ...gitleaks("git", ".") },
  { name: "gitleaks, files", ...gitleaks("dir", ".") },
];

const tests = {
  name: quick ? "npm test, without end-to-end" : "npm test",
  command: node,
  args: [path.join(ROOT, "scripts", "test.mjs"), ...(quick ? ["--unit"] : [])],
  live: true,
};

function run(check) {
  const began = performance.now();
  return new Promise((resolve) => {
    const child = start(check.command, check.args, { stdio: check.live ? "inherit" : ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout?.on("data", (chunk) => (output += chunk));
    child.stderr?.on("data", (chunk) => (output += chunk));
    child.once("error", (error) => {
      output += `${error.code === "ENOENT" && check.missing ? check.missing : error.message}\n`;
      resolve({ code: 1, output });
    });
    child.once("close", (code) => resolve({ code, output }));
  }).then(({ code, output }) => {
    if (!check.live) console.log(`\n${check.name}\n${output.trimEnd() || "(no output)"}`);
    return { name: check.name, passed: code === 0, ms: performance.now() - began };
  });
}

function summarize(results) {
  const width = Math.max(...results.map((result) => result.name.length));
  const rows = results.map(
    (result) =>
      `  ${result.name.padEnd(width)}  ${(result.passed ? "passed" : "FAILED").padEnd(6)}  ` +
      `${(result.ms / 1000).toFixed(1).padStart(6)}s`,
  );
  const failed = results.filter((result) => !result.passed).map((result) => result.name);
  const verdict = failed.length === 0 ? "Every check passed." : `Failed: ${failed.join(", ")}.`;
  return ["", "Checks", ...rows, "", verdict].join("\n");
}

setup();

const results = await Promise.all(staticChecks.map(run));
console.log(`\n${tests.name}\n`);
results.push(await run(tests));

console.log(summarize(results));
process.exit(results.every((result) => result.passed) ? 0 : 1);
