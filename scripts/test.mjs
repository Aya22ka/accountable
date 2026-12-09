// `npm test`: runs every test suite, all at once, prints each suite's output when it finishes, then a summary, and
// exits with an error if any suite failed: the frontend unit tests (Vitest), the backend tests (pytest) and the
// end-to-end tests (Playwright). `npm test -- --serial` runs them one after another with their output live.
import { spawn } from "node:child_process";

const SUITES = [
  { name: "Frontend unit tests (Vitest)", script: "test:frontend" },
  { name: "Backend tests (pytest)", script: "test:backend" },
  { name: "End-to-end tests (Playwright)", script: "test:e2e" },
];
const serial = process.argv.includes("--serial");

function run(suite) {
  return new Promise((resolve) => {
    const started = Date.now();
    const heading = `\n=== ${suite.name}: npm run ${suite.script} ===\n`;
    if (serial) console.log(heading);
    // One command string: npm is a script on Windows and needs the shell, which shouldn't be given separate arguments.
    const child = spawn(`npm run ${suite.script}`, {
      stdio: serial ? "inherit" : ["ignore", "pipe", "pipe"],
      shell: true,
      // Piped output isn't a terminal; keep the colors anyway.
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? "1", PY_COLORS: process.env.PY_COLORS ?? "1" },
    });
    const output = [];
    child.stdout?.on("data", (chunk) => output.push(chunk));
    child.stderr?.on("data", (chunk) => output.push(chunk));
    const finish = (ok, detail) => {
      if (!serial) {
        // One suite's output in one piece, so the suites running side by side don't interleave.
        console.log(heading);
        process.stdout.write(Buffer.concat(output));
      }
      resolve({ ...suite, ok, seconds: (Date.now() - started) / 1000, detail });
    };
    child.on("error", (error) => finish(false, error.message));
    child.on("close", (code) => finish(code === 0, `exit code ${code}`));
  });
}

const started = Date.now();
const results = [];
if (serial) {
  for (const suite of SUITES) results.push(await run(suite));
} else {
  console.log(`Running ${SUITES.length} test suites at once; each one's output appears when it finishes.`);
  results.push(...(await Promise.all(SUITES.map(run))));
}

console.log("\n=== Summary ===");
for (const r of results) {
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}  (${r.seconds.toFixed(0)} s${r.ok ? "" : `, ${r.detail}`})`);
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `\n${failed.length} of ${results.length} suites failed.` : `\nAll ${results.length} suites passed.`);
console.log(`Total time: ${((Date.now() - started) / 1000).toFixed(0)} s`);
process.exit(failed.length ? 1 : 0);
