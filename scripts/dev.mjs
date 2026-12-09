// Started by `npm run dev` (after `predev` has run `npm install`).
// Checks the prerequisites and ports, then runs the backend and the frontend together.
// The frontend starts once the backend answers, so the browser never opens on a dead API.
import { spawnSync } from "node:child_process";
import net from "node:net";
import concurrently from "concurrently";

const BACKEND_PORT = 8000;
const FRONTEND_PORT = 5173;

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function checkUv() {
  const result = spawnSync("uv --version", { stdio: "ignore", shell: true });
  if (result.status !== 0) {
    fail(
      [
        "Accountable needs uv to run its backend, and uv isn't installed.",
        "Install it from https://docs.astral.sh/uv/getting-started/installation/",
        "  Mac or Linux:  curl -LsSf https://astral.sh/uv/install.sh | sh",
        '  Windows:       powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"',
        "Then open a new terminal and run `npm run dev` again.",
      ].join("\n"),
    );
  }
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(port, "127.0.0.1");
  });
}

async function waitForBackend(port, timeoutMs = 120_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const reply = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (reply.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  fail(`The backend didn't start within ${timeoutMs / 1000} seconds. See the [api] lines above.`);
}

// `node scripts/dev.mjs --frontend` is the frontend half: wait for the backend, then start Vite.
if (process.argv.includes("--frontend")) {
  await waitForBackend(BACKEND_PORT);
  const result = spawnSync("npm run dev --workspace frontend", { stdio: "inherit", shell: true });
  process.exit(result.status ?? 0);
}

checkUv();
for (const [port, what] of [
  [BACKEND_PORT, "backend"],
  [FRONTEND_PORT, "frontend"],
]) {
  if (!(await portIsFree(port))) {
    fail(
      `Port ${port}, which the ${what} uses, is already taken. ` +
        "Accountable may already be running in another terminal. Close it, or the other program using the port, and try again.",
    );
  }
}

console.log("Starting Accountable at http://127.0.0.1:5173 ...");
const { result } = concurrently(
  [
    {
      name: "api",
      prefixColor: "green",
      command: `uv run --directory backend uvicorn app.main:app --host 127.0.0.1 --port ${BACKEND_PORT}`,
    },
    { name: "web", prefixColor: "cyan", command: "node scripts/dev.mjs --frontend" },
  ],
  { killOthersOn: ["failure", "success"], restartTries: 0 },
);
result.then(
  () => process.exit(0),
  () => process.exit(1),
);
