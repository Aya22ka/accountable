// Databases and backends for the end-to-end tests, so they never touch data/accountable.db.
//
// As a command (Playwright's webServer runs this):
//   node scripts/e2e-db.mjs serve --port 8100
// makes a fresh database file in the system temp folder, runs the backend on it in test mode,
// and deletes the file when the backend stops.
//
// As a module (the restart test imports it):
//   startBackend({ port: 8101, dbFile })  /  stopBackend(handle)  /  freshDbFile(name)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const E2E_DIR = path.join(os.tmpdir(), "accountable-e2e");

function removeDbFiles(file) {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    try {
      fs.rmSync(file + suffix, { force: true });
    } catch {
      // still open on Windows; the next run clears it
    }
  }
}

/** Removes leftovers from earlier runs that are no longer in use. */
export function clearOldFiles() {
  if (!fs.existsSync(E2E_DIR)) return;
  for (const name of fs.readdirSync(E2E_DIR)) {
    try {
      fs.rmSync(path.join(E2E_DIR, name), { force: true });
    } catch {
      // in use by a running backend
    }
  }
}

/** A path for a database file that doesn't exist yet. */
export function freshDbFile(name) {
  fs.mkdirSync(E2E_DIR, { recursive: true });
  const file = path.join(E2E_DIR, `${name}-${process.pid}-${Date.now()}.db`);
  removeDbFiles(file);
  return file;
}

async function waitForHealth(port, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const reply = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (reply.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Backend on port ${port} didn't start within ${timeoutMs} ms`);
}

/** Starts a backend on its own port and database file, and waits until it answers. */
export async function startBackend({ port, dbFile, testMode = true, timeoutMs = 60_000 }) {
  const child = spawn(
    "uv",
    ["run", "--directory", "backend", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(port)],
    {
      cwd: REPO_ROOT,
      env: { ...process.env, ACCOUNTABLE_DB: dbFile, ACCOUNTABLE_TEST_MODE: testMode ? "1" : "0" },
      stdio: "ignore",
      shell: false,
    },
  );
  await waitForHealth(port, timeoutMs);
  return { child, port, dbFile };
}

/** Stops a backend started by startBackend, and waits until its port is closed. */
export async function stopBackend(handle) {
  const { child, port } = handle;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/api/health`);
    } catch {
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Backend on port ${port} didn't stop`);
}

export { removeDbFiles };

// Command-line use: serve a backend on a fresh database until killed.
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && process.argv[2] === "serve") {
  const portIndex = process.argv.indexOf("--port");
  const port = Number(portIndex > 0 ? process.argv[portIndex + 1] : 8100);
  clearOldFiles();
  const dbFile = freshDbFile(`e2e-${port}`);
  const child = spawn(
    "uv",
    ["run", "--directory", "backend", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(port), "--log-level", "warning"],
    {
      cwd: REPO_ROOT,
      env: { ...process.env, ACCOUNTABLE_DB: dbFile, ACCOUNTABLE_TEST_MODE: "1" },
      stdio: "inherit",
    },
  );
  const cleanUp = () => {
    try {
      child.kill();
    } catch {
      // already gone
    }
    setTimeout(() => {
      removeDbFiles(dbFile);
      process.exit(0);
    }, 300);
  };
  process.on("SIGINT", cleanUp);
  process.on("SIGTERM", cleanUp);
  child.on("exit", (code) => {
    removeDbFiles(dbFile);
    process.exit(code ?? 0);
  });
}
