// Servers and databases for the end-to-end tests, so they never touch data/accountable.db.
//
// e2e/global-setup.ts uses these to start one backend per Playwright worker, each on its own database file in the
// system temp folder, and one Vite dev server in front of them. The restart test starts a backend of its own.
//
//   startBackend({ port, dbFile })  /  stopBackend(handle)  /  freshDbFile(name)  /  removeDbFiles(file)
//   startFrontend({ port, backendPorts })  /  stopFrontend(handle)
//
// Servers run straight from the project's Python and Node, not through `uv run` or `npm run`, so each is one process
// that stops at once with a plain kill. (On Windows, `taskkill` takes about 9 seconds per call.)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const E2E_DIR = path.join(os.tmpdir(), "accountable-e2e");

/** The request header that tells the e2e Vite server which worker's backend an /api request is for. */
export const BACKEND_HEADER = "x-accountable-backend";

const VENV_PYTHON = path.join(REPO_ROOT, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const VITE = path.join(REPO_ROOT, "node_modules", "vite", "bin", "vite.js");

export function removeDbFiles(file) {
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

async function waitFor(url, timeoutMs, what) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const reply = await fetch(url);
      if (reply.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${what} didn't start within ${timeoutMs} ms`);
}

async function waitUntilClosed(port, what) {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
    } catch {
      return;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${what} on port ${port} didn't stop`);
}

/** Starts a backend on its own port and database file, and waits until it answers. */
export async function startBackend({ port, dbFile, testMode = true, timeoutMs = 60_000 }) {
  // The project's own Python when it's there (`npm install` and `uv sync` make it); `uv run` otherwise.
  const direct = fs.existsSync(VENV_PYTHON);
  const uvicorn = ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(port), "--log-level", "warning"];
  const child = spawn(direct ? VENV_PYTHON : "uv", direct ? uvicorn : ["run", "python", ...uvicorn], {
    cwd: path.join(REPO_ROOT, "backend"),
    env: { ...process.env, ACCOUNTABLE_DB: dbFile, ACCOUNTABLE_TEST_MODE: testMode ? "1" : "0" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await waitFor(`http://127.0.0.1:${port}/api/health`, timeoutMs, `Backend on port ${port}`);
  return { child, port, dbFile, direct };
}

/** Stops a backend started by startBackend, and waits until its port is closed. */
export async function stopBackend(handle) {
  const { child, port, direct } = handle;
  if (!direct && process.platform === "win32") {
    // Under `uv run` the server is a child of uv, which a plain kill would leave running.
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill();
  }
  await waitUntilClosed(port, "Backend");
}

/**
 * Starts the Vite dev server for the tests. Requests to /api carrying BACKEND_HEADER go to that backend (each worker
 * has its own), which vite.config.ts allows only for the ports listed here.
 */
export async function startFrontend({ port, backendPorts, timeoutMs = 120_000 }) {
  const child = spawn(process.execPath, [VITE, "--bypass-lock"], {
    cwd: path.join(REPO_ROOT, "frontend"),
    env: {
      ...process.env,
      ACCOUNTABLE_FRONTEND_PORT: String(port),
      ACCOUNTABLE_BACKEND_PORT: String(backendPorts[0]),
      ACCOUNTABLE_E2E_BACKEND_PORTS: backendPorts.join(","),
      ACCOUNTABLE_NO_OPEN: "1",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await waitFor(`http://127.0.0.1:${port}/`, timeoutMs, `Frontend on port ${port}`);
  return { child, port };
}

export async function stopFrontend(handle) {
  handle.child.kill();
  await waitUntilClosed(handle.port, "Frontend");
}
