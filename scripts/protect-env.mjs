// Claude Code's PreToolUse hook: it stops the coding agent from changing .env, which holds this computer's secrets.
// It blocks the file tools on any file named .env, and any shell command that names one,
// since a shell command can change a file in too many ways to tell a harmless one apart.

import path from "node:path";
import { pathToFileURL } from "node:url";

const FILE_TOOLS = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);

// .env on its own, as in .env, ./.env or backend\.env, but not .env.example, .envrc or process.env.
const NAMES_ENV_FILE = /(?<![\w.$-])\.env(?![\w.-])/;

export const BLOCKED_REASON =
  ".env holds this computer's secrets, and the project's hook doesn't let the coding agent change it. " +
  "Ask the project owner to make the change themselves.";

export function touchesEnvFile(toolName, toolInput = {}) {
  if (FILE_TOOLS.has(toolName)) {
    const file = toolInput.file_path ?? toolInput.notebook_path ?? "";
    return path.basename(file.replaceAll("\\", "/")) === ".env";
  }
  if (SHELL_TOOLS.has(toolName)) return NAMES_ENV_FILE.test(toolInput.command ?? "");
  return false;
}

async function readStdin() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return JSON.parse(text);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { tool_name: toolName, tool_input: toolInput } = await readStdin();
  if (touchesEnvFile(toolName, toolInput)) {
    // Exit code 2 tells Claude Code to block the call and show the agent this reason.
    process.stderr.write(`${BLOCKED_REASON}\n`);
    process.exit(2);
  }
}
