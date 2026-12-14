// Claude Code's Stop hook: when the coding agent finishes a turn, it runs npm run check:quick,
// and if that fails it sends the output back to the agent to fix.
// It blocks only once in a row: when the agent stops again after fixing, it lets it stop, so it can't loop forever.
// It skips the run when the files are just as they were at the last run that passed, as after a turn that only answered.

import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

const ROOT = path.resolve(import.meta.dirname, "..");

// The agent reads every character it's sent, so a long failure is cut to its end, where the summary is.
export const MAX_REPORT_CHARS = 20_000;

export function shouldCheck({ stopHookActive, filesNow, filesLastPassed }) {
  if (stopHookActive) return false;
  return filesNow === undefined || filesNow !== filesLastPassed;
}

export function failureReport(output, logFile, maxChars = MAX_REPORT_CHARS) {
  const plain = stripVTControlCharacters(output).trimEnd();
  const shown =
    plain.length > maxChars
      ? `[...the start is cut; the whole output is in ${logFile}]\n${plain.slice(-maxChars)}`
      : plain;
  return `npm run check:quick failed. Fix what it found, then finish again.\n\n${shown}\n`;
}

const git = (args, env = {}) =>
  execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, ...env },
    // Its warnings, such as about line endings, aren't the agent's to fix.
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
const gitPath = (name) => path.resolve(ROOT, git(["rev-parse", "--git-path", name]));

// The tree git would commit if every change were staged: the same files give the same hash.
function filesFingerprint() {
  const folder = mkdtempSync(path.join(os.tmpdir(), "accountable-check-"));
  const index = path.join(folder, "index");
  try {
    if (existsSync(gitPath("index"))) copyFileSync(gitPath("index"), index);
    git(["add", "--all"], { GIT_INDEX_FILE: index });
    return git(["write-tree"], { GIT_INDEX_FILE: index });
  } catch {
    return undefined;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function runQuickCheck() {
  const result = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check.mjs"), "--quick"], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
    maxBuffer: 256 * 1024 * 1024,
  });
  return { passed: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ?? ""}` };
}

async function readStdin() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return JSON.parse(text);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = await readStdin();
  const passedFile = gitPath("accountable-check-quick-passed");
  const filesNow = input.stop_hook_active ? undefined : filesFingerprint();
  const filesLastPassed = existsSync(passedFile) ? readFileSync(passedFile, "utf8").trim() : undefined;

  if (shouldCheck({ stopHookActive: input.stop_hook_active, filesNow, filesLastPassed })) {
    const { passed, output } = runQuickCheck();
    if (passed) {
      if (filesNow) writeFileSync(passedFile, filesNow);
    } else {
      const logFile = gitPath("accountable-check-quick.log");
      writeFileSync(logFile, output);
      // Exit code 2 tells Claude Code to keep the agent working and show it this report.
      process.stderr.write(failureReport(output, logFile));
      process.exit(2);
    }
  }
}
